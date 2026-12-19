import { queryOptions } from '@tanstack/react-query';
import type { AccountDirectory, ClientAccount, Profile } from '@yahel/api-client';
import { ACCOUNTS_KEY } from '@yahel/auth';
import type { SessionState } from '@yahel/auth';

export const accountsQuery = (directory: AccountDirectory) =>
  queryOptions({
    queryKey: ACCOUNTS_KEY,
    queryFn: () => directory.list(),
    staleTime: Infinity,
    retry: false,
    // A list that could not be read stays unread until the person asks again: the chooser says so and offers to.
    retryOnMount: false,
  });

/**
 * Whether this tab is signed in as `email`: a flow setting up one account counts nobody else's session as its own
 * (F-109). With no address to set up, any session counts.
 */
export const isSignedInAs = ({ status, profile }: Pick<SessionState, 'status' | 'profile'>, email: string | null) =>
  status === 'signed-in' && profile !== null && (email === null || profile.email.toLowerCase() === email.toLowerCase());

export const nameOf = (account: Pick<ClientAccount, 'displayName' | 'email'>) => account.displayName?.trim() || account.email;

/** The signed-in person's name from their profile: the display name, else first and last, else the address. */
export const profileNameOf = (profile: Profile) => profile.displayName?.trim() || [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.email;

/**
 * What an account's face is drawn from, wherever it shows (the header, the menu, the chooser, a step's chip), so the
 * same account always has the same face: this browser's entry for the address, else the signed-in profile, else the
 * address alone.
 */
export const faceOf = (email: string, accounts: readonly ClientAccount[], profile?: Profile | null) => {
  const same = (other: string) => other.toLowerCase() === email.toLowerCase();
  const known = accounts.find((account) => same(account.email));
  const own = profile && same(profile.email) ? profile : null;
  return {
    name: known ? nameOf(known) : own ? profileNameOf(own) : '',
    email,
    initials: known?.initials ?? null,
    avatarUrl: known?.avatarUrl ?? own?.photo?.urls?.thumbnail ?? own?.photo?.url ?? null,
  };
};

/** Under an account's address: its organisation, else "Work account" or "Personal" by kind, while signed in; "Signed out" when not. */
export const statusOf = (account: Pick<ClientAccount, 'signedIn' | 'organisation' | 'kind'>, words: { personal: string; work: string; signedOut: string }) => {
  if (!account.signedIn) return words.signedOut;
  return account.organisation ?? (account.kind === 'business' ? words.work : words.personal);
};

/** The first account other than `handle` that is still signed in. */
export const nextSignedIn = (accounts: readonly ClientAccount[], handle: string | null) => accounts.find((account) => account.signedIn && account.handle !== handle) ?? null;
