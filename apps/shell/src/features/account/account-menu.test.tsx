import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ClientAccount, Profile } from '@yahel/api-client';
import { accountKindLabel, useAccountMenu } from '@yahel/auth';
import type { Session } from '@yahel/auth';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { accountWords } from './messages';

describe('accountKindLabel', () => {
  it('says admin, the organisation or work account, and personal only for a personal account', () => {
    expect(accountKindLabel({ type: 'admin', organisation: 'Northwind Studio' }, { ...accountWords, personalAccount: 'Personal' })).toBe('Admin · Northwind Studio');
    expect(accountKindLabel({ type: 'member', organisation: 'Northwind Studio' }, { ...accountWords, personalAccount: 'Personal' })).toBe('Northwind Studio');
    expect(accountKindLabel({ type: 'work' }, { ...accountWords, personalAccount: 'Personal' })).toBe('Work account');
    expect(accountKindLabel({ type: 'personal' }, { ...accountWords, personalAccount: 'Personal' })).toBe('Personal');
  });
});

describe('useAccountMenu', () => {
  const profile = { id: 'p-1', email: 'kayode@northwind.example', displayName: 'Kayode Balogun', accountType: 'business' } as Profile;
  const entry = (role: ClientAccount['role']): ClientAccount => ({ handle: 'h-0', slot: 0, displayName: 'Kayode Balogun', initials: 'KB', avatarUrl: null, email: profile.email, kind: 'business', organisation: 'Northwind Studio', role, signedIn: true });
  const menuFor = (role: ClientAccount['role']) => {
    const session = { store: createStore(() => ({ status: 'signed-in', profile, slot: 0, handle: 'h-0' })), accounts: vi.fn(async () => [entry(role)]) } as unknown as Session;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    return renderHook(() => useAccountMenu(session, { home: vi.fn(), manage: (slot) => `/u/${slot}/`, signIn: vi.fn(), addAccount: vi.fn(), signInTo: vi.fn() }, accountWords), { wrapper });
  };

  it('names the kind of account under it, leads "Manage your account" to Yahel Account, and offers no way into Admin', async () => {
    const owner = menuFor('OWNER');
    await waitFor(() => expect(owner.result.current?.current.badge).toBe('Admin · Northwind Studio'));
    expect(owner.result.current?.manageHref).toBe('/u/0/');
    expect(owner.result.current).not.toHaveProperty('adminHref');

    const member = menuFor('MEMBER');
    await waitFor(() => expect(member.result.current?.current.badge).toBe('Northwind Studio'));
  });
});
