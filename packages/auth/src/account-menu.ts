import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { currentAccountOf, standingOf } from '@yahel/api-client';
import type { AccountStanding, ClientAccount } from '@yahel/api-client';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { ACCOUNTS_KEY, forgetAccountData, refreshAccounts } from './account-cache';
import type { AccountsApp } from './accounts-app';
import type { Session } from './session';

/** The accounts this browser remembers. They belong to the browser, so the key carries no account. */
export const accountsQuery = (session: Pick<Session, 'accounts'>) => queryOptions({ queryKey: ACCOUNTS_KEY, queryFn: () => session.accounts(), staleTime: Infinity, retry: false });

const nameOf = (account: Pick<ClientAccount, 'displayName' | 'email'>) => account.displayName?.trim() || account.email;

/** The line under the account in use, in the app's own words. */
export interface AccountKindWords {
  personalAccount: string;
  workAccount: string;
  admin: (organisation: string) => string;
}

/** The line under the account in use, the same in every app (F-105): "Admin · {organisation}" for an administrator, the organisation, "Work account" or "Personal account". */
export const accountKindLabel = (standing: AccountStanding, words: AccountKindWords) => {
  if (standing.type === 'admin') return words.admin(standing.organisation);
  if (standing.type === 'member') return standing.organisation;
  return standing.type === 'work' ? words.workAccount : words.personalAccount;
};

/**
 * The browser's accounts, this tab's entry among them, and what kind of account it is: `null` until the
 * list has answered, so nothing is labelled wrongly. The list is read again when the tab's account changes.
 */
export function useCurrentAccount(session: Session) {
  const queryClient = useQueryClient();
  const { profile, slot, handle } = useStore(session.store);
  const signedIn = profile !== null && slot !== null;
  const list = useQuery({ ...accountsQuery(session), enabled: signedIn });
  const shownFor = useRef(handle);
  useEffect(() => {
    if (shownFor.current === handle) return;
    shownFor.current = handle;
    if (handle) void refreshAccounts(queryClient);
  }, [handle, queryClient]);
  const accounts = list.data ?? [];
  const current = currentAccountOf(accounts, handle, slot);
  const standing = profile && !list.isPending ? standingOf(current, profile) : null;
  return { accounts, current, standing };
}

export interface AccountMenuRoutes {
  /** The app as the account in `slot`. */
  home: (slot: number) => void;
  /** "Manage your account": Yahel Account, the shell's `/u/<slot>/`. */
  manage: (slot: number) => string;
  /** The accounts app's sign-in, when no account is left to use. */
  signIn: () => void;
  /** The accounts app's email step, empty. */
  addAccount: () => void;
  /** The accounts app's password step for a signed-out account of this browser, named by its handle. */
  signInTo: (handle: string) => void;
}

/** Where an app's account menu leads: the app as another account, Yahel Account, or the accounts app a full page away. */
export const accountMenuRoutes = (accountsApp: AccountsApp, home: (slot: number) => void, manage: (slot: number) => string): AccountMenuRoutes => ({
  home,
  manage,
  signIn: () => window.location.assign(accountsApp.signIn()),
  addAccount: () => window.location.assign(accountsApp.addAccount()),
  signInTo: (handle) => window.location.assign(accountsApp.signInTo(handle)),
});

interface MenuAccount {
  name: string;
  email: string;
  initials?: string | null;
  avatarUrl?: string | null;
}

/** What `@yahel/ui`'s `AccountMenu` shows and does, less its words and links. */
export interface AccountMenuState {
  current: MenuAccount & { badge: string | null };
  others: (MenuAccount & { id: string; signedIn: boolean })[];
  manageHref: string;
  isBusy: boolean;
  onSignOut: () => void;
  onPick: (id: string) => void;
  onSignOutOf: (id: string) => void;
  onAdd: () => void;
  onSignOutAll: () => void;
}

/** The account menu in an app's header, for the account in this tab; `null` when nobody is signed in. */
export function useAccountMenu(session: Session, go: AccountMenuRoutes, words: AccountKindWords): AccountMenuState | null {
  const queryClient = useQueryClient();
  const { profile, slot } = useStore(session.store);
  const { accounts, current, standing } = useCurrentAccount(session);
  const action = useMutation({ mutationFn: (run: () => Promise<void>) => run() });
  if (profile === null || slot === null) return null;

  const others = accounts.filter((account) => account !== current);
  const start = (run: () => Promise<void>) => {
    if (!action.isPending) action.mutate(run);
  };

  return {
    current: { name: current ? nameOf(current) : profile.displayName?.trim() || profile.email, email: profile.email, initials: current?.initials, avatarUrl: current?.avatarUrl ?? profile.photo?.urls?.thumbnail ?? profile.photo?.url, badge: standing && accountKindLabel(standing, words) },
    others: others.map((account) => ({ id: account.handle, name: nameOf(account), email: account.email, initials: account.initials, avatarUrl: account.avatarUrl, signedIn: account.signedIn })),
    manageHref: go.manage(slot),
    isBusy: action.isPending,
    onSignOut: () =>
      start(async () => {
        await session.signOut(slot).catch(() => undefined);
        forgetAccountData(queryClient);
        const next = others.find((account) => account.signedIn);
        if (next) go.home(next.slot);
        else go.signIn();
      }),
    onPick: (id) => {
      const account = others.find((known) => known.handle === id);
      if (!account) return;
      if (account.signedIn) go.home(account.slot);
      else go.signInTo(account.handle);
    },
    onSignOutOf: (id) =>
      start(async () => {
        const account = others.find((known) => known.handle === id);
        if (!account) return;
        await session.signOut(account.slot).catch(() => undefined);
        await refreshAccounts(queryClient);
      }),
    onAdd: go.addAccount,
    onSignOutAll: () =>
      start(async () => {
        await session.signOutAll().catch(() => undefined);
        forgetAccountData(queryClient);
        go.signIn();
      }),
  };
}
