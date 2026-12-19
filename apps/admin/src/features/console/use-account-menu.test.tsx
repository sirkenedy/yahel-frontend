import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ClientAccount, Profile } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { useAccountMenu } from './use-account-menu';

describe('useAccountMenu in Admin', () => {
  const profile = { id: 'p-1', email: 'kayode@northwind.example', displayName: 'Kayode Balogun', accountType: 'business' } as Profile;
  const listed: ClientAccount = { handle: 'h-0', slot: 0, displayName: 'Kayode Balogun', initials: 'KB', avatarUrl: null, email: profile.email, kind: 'business', organisation: 'Northwind Studio', role: 'OWNER', signedIn: true };
  const manage = (handle: string | null) => `https://accounts.yahel.example/account${handle ? `?account=${handle}` : ''}`;
  const menuWith = (handle: string | null, accounts: ClientAccount[]) => {
    const session = { store: createStore(() => ({ status: 'signed-in', profile, slot: 0, handle })), accounts: vi.fn(async () => accounts) } as unknown as Session;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => useAccountMenu(session, { home: vi.fn(), manage, signIn: vi.fn(), addAccount: vi.fn(), signInTo: vi.fn() }), { wrapper }).result;
  };

  it('links "Manage your Yahel Account" to the accounts app: by the tab’s handle, else the list’s for the slot, else bare', async () => {
    const known = menuWith('h-0', [listed]);
    await waitFor(() => expect(known.current?.manageHref).toBe('https://accounts.yahel.example/account?account=h-0'));
    const fromList = menuWith(null, [listed]);
    await waitFor(() => expect(fromList.current?.manageHref).toBe('https://accounts.yahel.example/account?account=h-0'));
    const unknown = menuWith(null, []);
    await waitFor(() => expect(unknown.current?.current.badge).toBeTruthy());
    expect(unknown.current?.manageHref).toBe('https://accounts.yahel.example/account');
  });
});
