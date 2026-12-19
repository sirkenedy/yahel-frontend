import type { QueryClient } from '@tanstack/react-query';
import type { AccountCapabilities } from '@yahel/api-client';
import { keepAccountDataFor } from '@yahel/auth';
import type { Session } from '@yahel/auth';
import { accountsQuery } from '../../flow/accounts';

/** A handle names an account in this browser only, so only its shape is checked; anything else is ignored, never shown. */
const HANDLE = /^[A-Za-z0-9_-]{8,64}$/;
/** Plain path segments only: letters, digits and `-_~`, and a dot only inside a segment. */
const SEGMENT = /^(?!\.{1,2}$)[A-Za-z0-9_~.-]+$/;

export interface AccountSearch {
  /** The account to show, by its handle, as another app names it (F-93). Dropped from the address once used. */
  account?: string;
}

export const validateAccountSearch = (search: Record<string, unknown>): AccountSearch =>
  typeof search.account === 'string' && HANDLE.test(search.account) ? { account: search.account } : {};

/**
 * `value` when it is a path inside the account area, the only place sign-in may come back to for it (rulebook 4.5),
 * else `null`. No scheme, host, backslash, percent-escape or `.`/`..` segment gets through, so nothing a browser
 * would read differently can lead elsewhere.
 */
export function accountPathOf(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/account')) return null;
  const [first, ...rest] = value.slice(1).replace(/\/$/, '').split('/');
  return first === 'account' && rest.every((segment) => SEGMENT.test(segment)) ? value : null;
}

export interface AccountGuardContext {
  session: Session;
  queryClient: QueryClient;
  capabilities: AccountCapabilities;
}

/** Where the area sends someone instead of showing a page: sign-in, coming back to `path`; or the same page, without the handle. */
export type AccountDetour = { signIn: { account?: string; path: string } } | { path: string } | null;

/**
 * Whose account the area shows. A handle in the address must name one of this browser's accounts: signed in, the tab
 * switches to it; signed out, it signs in first; unknown, or the list can't be read, the chooser decides. The area never
 * falls back to the tab's own account when another one was asked for. Without a handle it is the tab's own account.
 */
export async function enterAccountArea({ session, queryClient, capabilities }: AccountGuardContext, handle: string | undefined, path: string): Promise<AccountDetour> {
  if (handle) {
    const accounts = await queryClient.ensureQueryData(accountsQuery(capabilities.directory)).catch(() => null);
    const named = accounts?.find((account) => account.handle === handle);
    if (!named) return { signIn: { path } };
    const state = session.store.getState();
    const inUse = state.status === 'signed-in' && state.handle === handle;
    if (!inUse && !(named.signedIn && (await session.switchTo(named.slot, handle)))) return { signIn: { account: handle, path } };
  }
  const { status, handle: current } = session.store.getState();
  if (status !== 'signed-in') return { signIn: { path } };
  keepAccountDataFor(queryClient, current);
  return handle ? { path } : null;
}
