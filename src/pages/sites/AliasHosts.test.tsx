import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '../../components/ui/testing';
import { AliasHosts } from './AliasHosts';

const text = () => document.body.textContent ?? '';

afterEach(cleanup);

describe('AliasHosts', () => {
  it('lists the other hosts the site answers on, at its prefix', () => {
    render(<AliasHosts address={{ host: 'echo.dev.example.com', pathPrefix: '/echo', aliases: ['echo.authdev.dev.example.com', 'e.dev.example.com'] }} />);
    expect(text()).toBe('also on echo.authdev.dev.example.com/echo, e.dev.example.com/echo');
  });

  it('shows nothing without aliases', () => {
    render(<AliasHosts address={{ host: 'echo.dev.example.com' }} />);
    expect(text()).toBe('');
    cleanup();
    render(<AliasHosts address={{ host: 'echo.dev.example.com', aliases: [] }} />);
    expect(text()).toBe('');
  });
});
