import { useEffect, useState } from 'react';
import { Badge, Button, Callout, EmptyState, I, PageHeader, SkeletonPanel, Tabs, TwoFactorBadge } from '../../components/ui';
import { goSites, sitesHref, type SiteTab } from '../../lib/sites/route';
import { useSiteEditor } from './useSiteEditor';
import { QueryError, StatusBadge } from './parts';
import { timeAgo } from '../../lib/sites/format';
import { useSitePerms } from './usePerms';
import { OverviewTab } from './tabs/OverviewTab';
import { RoutesTab } from './tabs/RoutesTab';
import { GatesTab } from './tabs/GatesTab';
import { AccessTab } from './tabs/AccessTab';
import { UsersTab } from './tabs/UsersTab';
import { LoginTab } from './tabs/LoginTab';
import { StatusTab } from './tabs/StatusTab';
import { HistoryTab } from './tabs/HistoryTab';
import { SettingsTab } from './tabs/SettingsTab';
import { ReviewTab } from './tabs/ReviewTab';
import { VerifyTab } from './tabs/VerifyTab';
import { PendingRequests } from './PendingRequests';
import { useInvalidateSite } from '../../api/sites';
import { EditAddressDialog } from './EditAddress';
import { AliasHosts } from './AliasHosts';
import { bypassSentence, resolveBypass } from '../../lib/sites/twoFactorGates';
import { EphemeralBadge, ExtendButton } from './Lifecycle';
import { SiteDeletionPending } from './Deletions';

/**
 * One site (site-ux.md §5.2): who it is, whether there is a draft, and its tabs. The draft banner is
 * on every tab — "visitors still see version 7" — so nobody mistakes an edit for a live change.
 */
export function SiteDetailPage({ name, tab, query }: { name: string; tab: SiteTab; query: Record<string, string> }) {
  const ed = useSiteEditor(name);
  const perms = useSitePerms();
  const readOnly = ed.system || !perms.canDraft;
  const invalidate = useInvalidateSite();
  const [editAddress, setEditAddress] = useState(false);
  const go = (t: SiteTab, q?: Record<string, string | undefined>) => goSites(sitesHref({ view: 'site', name, tab: t, query: q }));

  // ⌘↵ / Ctrl↵ opens Review (§10.8); ⌘S saves the draft now.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === 'Enter' && ed.hasDraft && !readOnly) { e.preventDefault(); go('review'); }
      if (e.key === 's' && !readOnly) { e.preventDefault(); void ed.saveNow(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  if (ed.loading) return <div className="page-enter"><SkeletonPanel lines={6} /></div>;
  if (ed.missing) {
    return (
      <EmptyState icon={I.globe} title={`No site called ${name}`} action={<Button onClick={() => goSites(sitesHref({ view: 'list' }))}>Back to sites</Button>}>
        It may have been deleted, or the link has a typo.
      </EmptyState>
    );
  }
  if (!ed.current) return <QueryError error={ed.detail.error ?? ed.draftQuery.error} what="this site" />;

  const s = ed.current;
  const d = ed.detail.data;
  const status = ed.system ? 'platform' : d?.status ?? 'draft';
  const liveVersion = d?.applied?.version;
  const tabs: Array<{ value: SiteTab; label: string }> = [
    { value: 'overview', label: 'Overview' },
    { value: 'routes', label: 'Routes' },
    { value: 'gates', label: 'Gates' },
    { value: 'access', label: 'Access' },
    ...(ed.system ? [] : [{ value: 'users' as const, label: 'Users' }, { value: 'login' as const, label: 'Login' }]),
    { value: 'status', label: 'Status' },
    { value: 'history', label: 'History' },
    { value: 'verify', label: 'Verify' },
    ...(ed.system ? [] : [{ value: 'settings' as const, label: 'Settings' }]),
    ...((ed.hasDraft || tab === 'review') && !readOnly ? [{ value: 'review' as const, label: 'Review & apply' }] : []),
  ];
  // The saved version is what the badge describes; a draft that fixes the gate is said on Review.
  const bypass = resolveBypass(ed.saved ?? s, d?.secondFactor);
  const notEnforced = bypassSentence(bypass) || null;
  const upstream = s.upstream ? `${s.upstream.scheme ?? 'http'}://${s.upstream.service}.${s.upstream.namespace}:${s.upstream.port}` : '—';

  return (
    <div className="page-enter">
      <PageHeader
        eyebrow={<Button variant="ghost" size="sm" icon={I.caretLeft} onClick={() => goSites(sitesHref({ view: 'list' }))}>Sites</Button>}
        title={s.displayName ?? name}
        status={<span className="row gap-8"><StatusBadge status={status} />{liveVersion && <Badge tone="plain">v{liveVersion}</Badge>}{d?.ephemeral && <EphemeralBadge e={d.ephemeral} />}<TwoFactorBadge kind="site" notEnforced={notEnforced} site={d?.secondFactor ?? (s.login?.twoFactor ? { scope: s.login.twoFactor.scope, routes: s.login.twoFactor.routes ?? [] } : undefined)} /></span>}
        sub={<span className="row gap-4 items-center wrap">
          <span className="mono">{s.address?.host}{s.address?.pathPrefix ?? ''} → {upstream}</span>
          {s.address && <AliasHosts address={s.address} />}
          {!readOnly && ed.site && <Button variant="ghost" size="sm" iconOnly icon={I.edit} aria-label="Edit address" title="Edit address" onClick={() => setEditAddress(true)} />}
        </span>}
        actions={<>
          <Button size="md" icon={I.route} kbd="t" onClick={() => go('routes', { test: 'GET /' })}>Test a URL</Button>
          {d?.ephemeral && perms.canRequest && <ExtendButton name={name} e={d.ephemeral} size="md" onDone={() => invalidate(name)} />}
          {d?.applied && <Button size="md" icon={I.shield} onClick={() => go('verify')}>Verify</Button>}
          {s.address?.host && <Button size="md" trailing={I.arrowOut} onClick={() => window.open(`https://${s.address!.host}${s.address!.pathPrefix ?? ''}/`, '_blank', 'noopener')}>Open site</Button>}
        </>}
      />

      {ed.system && (
        <Callout tone="info" icon={I.lock} className="mb-12" title="System site">
          Managed by the platform chart. You can look, test and link here; changes happen in the chart (values: kratos-login-ui / oathkeeper rules). Your sites can't use these paths on this host.
        </Callout>
      )}
      {notEnforced && (
        <Callout tone="danger" icon={I.shield} className="mb-12" title={notEnforced}
          actions={<Button size="sm" variant="primary" onClick={() => go('gates', { gate: bypass[0].gate })}>Open gate {bypass[0].label}</Button>}>
          This site asks for two-step sign-in, but {bypass.length === 1 ? 'that gate does' : 'those gates do'} not ask the policy engine, so neither 2FA nor permissions are checked on {bypass.length === 1 ? 'its' : 'their'} routes. Set “Who may pass” to “Check permissions per route”.
        </Callout>
      )}
      {!ed.system && !perms.canDraft && (
        <Callout tone="info" icon={I.info} className="mb-12">You can look around. Changing sites needs sites:write.</Callout>
      )}
      {perms.canApply && !ed.system && <PendingRequests name={name} onApplied={() => invalidate(name)} />}
      {!ed.system && <SiteDeletionPending name={name} onDeleted={() => { invalidate(); goSites(sitesHref({ view: 'list' })); }} />}
      {ed.conflict && !readOnly && (
        <Callout
          tone="danger"
          icon={I.alert}
          title="Someone else saved this draft"
          className="mb-12"
          actions={<>
            <Button size="sm" onClick={() => void ed.reloadDraft()}>Reload</Button>
            <Button size="sm" variant="danger" onClick={() => void ed.overwriteDraft()} loading={ed.saving === 'saving'}>Overwrite</Button>
          </>}
        >
          {ed.conflict.updatedBy} saved it{ed.conflict.updatedAt ? ` ${timeAgo(ed.conflict.updatedAt)}` : ''}, after you opened it. Your latest edits are not saved. Reload to see theirs (yours are dropped), or overwrite theirs with yours.
        </Callout>
      )}
      {ed.hasDraft && !readOnly && tab !== 'review' && (
        <Callout
          tone="warning"
          icon={I.edit}
          className="mb-12 site-draft-banner"
          actions={<>
            <Button size="sm" variant="ghost" onClick={() => void ed.discard()}>Discard</Button>
            <Button size="sm" variant="primary" kbd="⌘↵" onClick={() => go('review')}>Review &amp; apply</Button>
          </>}
        >
          {ed.neverSaved ? 'Draft — this site has never been applied.' : `${ed.changes.length || 'Some'} unapplied change${ed.changes.length === 1 ? '' : 's'}${ed.changes.length ? ` (${ed.changes.join(', ')})` : ''} — visitors still see version ${liveVersion ?? d?.version ?? '—'}.`}
          {ed.draftQuery.data?.updatedBy && <span className="muted"> By {ed.draftQuery.data.updatedBy}{ed.draftQuery.data.updatedAt ? `, ${timeAgo(ed.draftQuery.data.updatedAt)}` : ''}.</span>}
          <span className="muted small"> {ed.saving === 'pending' || ed.saving === 'saving' ? 'Saving…' : ed.saving === 'failed' ? `Not saved: ${ed.saveError}` : ed.saving === 'conflict' ? 'Not saved: someone else saved this draft.' : ed.saving === 'saved' ? 'Saved.' : ''}</span>
        </Callout>
      )}

      <Tabs label={`${s.displayName ?? name} sections`} idBase="site" items={tabs} value={tabs.some((t) => t.value === tab) ? tab : 'overview'} onChange={(t) => go(t)} className="site-tabs" />
      <div id={`site-panel-${tab}`} role="tabpanel" aria-labelledby={`site-tab-${tab}`} className="site-panel">
        {tab === 'overview' && <OverviewTab ed={ed} go={go} />}
        {tab === 'routes' && <RoutesTab ed={ed} readOnly={readOnly} query={query} go={go} />}
        {tab === 'gates' && <GatesTab ed={ed} readOnly={readOnly} query={query} go={go} />}
        {tab === 'access' && <AccessTab ed={ed} readOnly={readOnly} query={query} go={go} />}
        {tab === 'users' && !ed.system && <UsersTab ed={ed} readOnly={readOnly} />}
        {tab === 'login' && !ed.system && <LoginTab ed={ed} readOnly={readOnly} />}
        {tab === 'status' && <StatusTab ed={ed} />}
        {tab === 'verify' && <VerifyTab ed={ed} go={go} />}
        {tab === 'history' && <HistoryTab ed={ed} readOnly={readOnly || !perms.canApply} query={query} go={go} />}
        {tab === 'settings' && !ed.system && <SettingsTab ed={ed} readOnly={readOnly} canApply={perms.canApply} onEditAddress={() => setEditAddress(true)} />}
        {tab === 'review' && !readOnly && <ReviewTab ed={ed} canApply={perms.canApply} go={go} query={query} />}
      </div>
      {!readOnly && <EditAddressDialog ed={ed} open={editAddress} onClose={() => setEditAddress(false)} canApply={perms.canApply} onApplied={() => go('status')} />}
    </div>
  );
}

export type Go = (tab: SiteTab, query?: Record<string, string | undefined>) => void;
