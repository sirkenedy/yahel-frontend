import type { QueryClient } from '@tanstack/react-query';
import type { AccountCapabilities } from '@yahel/api-client';
import { keepAccountDataFor } from '@yahel/auth';
import type { Session } from '@yahel/auth';
import { accountsQuery } from '../../flow/accounts';

/** A handle names an account in this browser only, so only its shape is checked; anything else is ignored, never shown. */
const HANDLE = /^[A-Za-z0-9_-]{8,64}$/;
/** An address inside the account area, the only place sign-in may come back to for it (rulebook 4.5). */
const ACCOUNT_PATH = /^\/account(?:\/[A-Za-z0-9._~%-]+)*\/?$/;

export interface AccountSearch {
  /** The account to show, by its handle, as another app names it (F-93). Dropped from the address once used. */
  account?: string;
}

export const validateAccountSearch = (search: Record<string, unknown>): AccountSearch =>
  typeof search.account === 'string' && HANDLE.test(search.account) ? { account: search.account } : {};

/** `value` when it is an address in the account area, else `null`. */
export const accountPathOf = (value: unknown) => (typeof value === 'string' && ACCOUNT_PATH.test(value) && !value.includes('..') ? value : null);

export interface AccountGuardContext {
  session: Session;
  queryClient: QueryClient;
  capabilities: AccountCapabilities;
}

/**
 * Whose account the area shows. A handle in the address picks one of this browser's accounts: signed in, the tab
 * switches to it; signed out, it signs in first. Without one it is the tab's own account. Resolves `null` when the
 * area can be shown, or what sign-in needs: the handle of the account to sign in to, if one was named.
 */
export async function enterAccountArea({ session, queryClient, capabilities }: AccountGuardContext, handle: string | undefined): Promise<{ signIn: string | undefined } | null> {
  if (handle) {
    const named = (await queryClient.ensureQueryData(accountsQuery(capabilities.directory)).catch(() => [])).find((account) => account.handle === handle);
    const state = session.store.getState();
    const inUse = state.status === 'signed-in' && state.handle === handle;
    if (named && !inUse && !(named.signedIn && (await session.switchTo(named.slot, handle)))) return { signIn: handle };
  }
  const { status, handle: current } = session.store.getState();
  if (status !== 'signed-in') return { signIn: undefined };
  keepAccountDataFor(queryClient, current);
  return null;
}
