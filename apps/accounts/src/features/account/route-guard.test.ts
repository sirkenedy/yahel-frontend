import { QueryClient } from '@tanstack/react-query';
import type { AccountCapabilities, ClientAccount } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { describe, expect, it, vi } from 'vitest';
import { accountPathOf, enterAccountArea, validateAccountSearch } from './route-guard';

describe('accountPathOf', () => {
  it.each(['/account', '/account/', '/account/linked-apps', '/account/linked-apps/kanban-cloud', '/account/linked-apps/acme.crm_v2~beta'])('accepts %s', (path) => {
    expect(accountPathOf(path)).toBe(path);
  });

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/account/\\evil.example',
    '/account//evil.example',
    '/account/%2F%2Fevil.example',
    '/account/%2e%2e/signin',
    '/account/%2E%2E/signin',
    '/account/../signin',
    '/account/./linked-apps',
    '/accounts',
    '/accountx/linked-apps',
    'https://evil.example/account',
    'javascript:alert(1)',
    '/signin',
    '',
    undefined,
    42,
  ])('refuses %s', (path) => {
    expect(accountPathOf(path)).toBeNull();
  });
});

describe('validateAccountSearch', () => {
  it('keeps a handle of the right shape and drops anything else', () => {
    expect(validateAccountSearch({ account: 'handle-0-amara' })).toEqual({ account: 'handle-0-amara' });
    expect(validateAccountSearch({ account: 'amara@northwind.example' })).toEqual({});
    expect(validateAccountSearch({ account: 'short' })).toEqual({});
  });
});

describe('enterAccountArea', () => {
  const amara: ClientAccount = { handle: 'handle-0-amara', slot: 0, displayName: 'Amara Okafor', initials: 'AO', avatarUrl: null, email: 'amara@northwind.example', kind: 'business', organisation: 'Northwind Studio', role: 'MEMBER', signedIn: true };
  const kemi: ClientAccount = { ...amara, handle: 'handle-1-kemi', slot: 1, email: 'kemi@mail.example', signedIn: false };
  const setUp = ({ status = 'signed-in', handle = amara.handle, accounts = [amara, kemi] as ClientAccount[] | Error, switches = true } = {}) => {
    let state = { status, handle };
    const session = {
      store: { getState: () => state },
      switchTo: vi.fn(async (_slot: number, to: string) => {
        if (switches) state = { status: 'signed-in', handle: to };
        return switches;
      }),
    } as unknown as Session;
    const capabilities = { directory: { list: vi.fn(async () => (accounts instanceof Error ? Promise.reject(accounts) : accounts)) } } as unknown as AccountCapabilities;
    return { session, queryClient: new QueryClient(), capabilities };
  };
  const path = '/account/linked-apps';

  it('shows the tab’s own account when no handle is given, and sends anyone signed out to sign-in', async () => {
    expect(await enterAccountArea(setUp(), undefined, path)).toBeNull();
    expect(await enterAccountArea(setUp({ status: 'signed-out', handle: null as unknown as string }), undefined, path)).toEqual({ signIn: { path } });
  });

  it('switches to a named account that is signed in, then drops the handle from the address', async () => {
    const context = setUp({ handle: 'handle-2-other' });
    expect(await enterAccountArea(context, amara.handle, path)).toEqual({ path });
    expect(context.session.switchTo).toHaveBeenCalledWith(0, amara.handle);
  });

  it('asks a named account that is signed out, or that could not be switched to, for its password', async () => {
    expect(await enterAccountArea(setUp(), kemi.handle, path)).toEqual({ signIn: { account: kemi.handle, path } });
    expect(await enterAccountArea(setUp({ handle: 'handle-2-other', switches: false }), amara.handle, path)).toEqual({ signIn: { account: amara.handle, path } });
  });

  it('never falls back to the tab’s own account for a handle it does not know, or when the list can’t be read', async () => {
    expect(await enterAccountArea(setUp(), 'handle-9-unknown', path)).toEqual({ signIn: { path } });
    expect(await enterAccountArea(setUp({ accounts: new Error('unreachable') }), amara.handle, path)).toEqual({ signIn: { path } });
  });
});
