import type { Address } from '../../lib/sites/address';

/** The other hosts a site answers on (jinbe address.aliases), at its prefix; read-only, set through the API. */
export function AliasHosts({ address }: { address: Address }) {
  const aliases = address.aliases ?? [];
  if (aliases.length === 0) return null;
  return (
    <span className="small muted" title="Aliases: the same site on more hosts, set through the API">
      also on <span className="mono">{aliases.map((h) => `${h}${address.pathPrefix ?? ''}`).join(', ')}</span>
    </span>
  );
}
