import { infiniteQueryOptions, partialMatchKey, queryOptions } from '@tanstack/react-query';
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';
import type { SecurityClient } from '@yahel/api-client/security';
import { linkedAppsKey } from '../linked-apps/queries';

// Every read of Security and sign-in, keyed by the account (`accountKeyOf`), so one account's settings are never shown as
// another's. Codes, secrets and new numbers are never read into this cache: they come back from changes, held by the page.
//
// No read here takes React Query's `signal`: StrictMode's test unmount in development would cancel it and the remount
// send it again (CLAUDE.md). A page that goes leaves its read to finish, and the next page to want it takes the answer.

/** Every key this feature caches under, from one place, so a page and a change always name a read the same way. */
export const securityKeys = {
  all: (account: string) => ['security', account] as const,
  summary: (account: string) => [...securityKeys.all(account), 'summary'] as const,
  checkup: (account: string) => [...securityKeys.all(account), 'checkup'] as const,
  devices: (account: string) => [...securityKeys.all(account), 'devices'] as const,
  passkeys: (account: string) => [...securityKeys.all(account), 'passkeys'] as const,
  promptPhones: (account: string) => [...securityKeys.all(account), 'prompt-phones'] as const,
  recovery: (account: string) => [...securityKeys.all(account), 'recovery'] as const,
  events: (account: string) => [...securityKeys.all(account), 'events'] as const,
  event: (account: string, id: string) => [...securityKeys.all(account), 'event', id] as const,
};

/** The Security page in one read: sign-in, recovery, recommendations, the newest events and the 2-Step phones. */
export const summaryQuery = (security: SecurityClient, account: string) =>
  queryOptions({ queryKey: securityKeys.summary(account), queryFn: () => security.summary(), refetchOnWindowFocus: (query) => refetchOnFocusAfter(query) });
export const checkupQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.checkup(account), queryFn: () => security.checkup() });
/** Devices by kind, as Your devices and the overview group them. */
export const deviceGroupsQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.devices(account), queryFn: () => security.devices.groups() });
export const passkeysQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.passkeys(account), queryFn: () => security.passkeys.list() });
export const promptPhonesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.promptPhones(account), queryFn: async () => (await security.twoStep.promptPhones()).items });
export const recoveryQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.recovery(account), queryFn: () => security.recovery.get() });
export const eventQuery = (security: SecurityClient, account: string, id: string) => queryOptions({ queryKey: securityKeys.event(account, id), queryFn: () => security.events.get(id) });

/** How many events one page of the activity list asks for. */
export const EVENTS_PAGE = 20;
/** The last 28 days of activity, newest first, a page at a time. */
export const eventsQuery = (security: SecurityClient, account: string) =>
  infiniteQueryOptions({
    queryKey: securityKeys.events(account),
    queryFn: ({ pageParam }) => security.events.list({ paginationMode: 'cursor', limit: EVENTS_PAGE, ...(pageParam ? { cursor: pageParam } : {}) } as const),
    initialPageParam: '',
    getNextPageParam: (page) => (page.meta.hasMore ? page.meta.nextCursor : null),
    refetchOnWindowFocus: (query) => refetchOnFocusAfter(query),
  });

/** Public and the same for everyone; kept for the page session. */
export const countriesQuery = (api: ApiClient) => queryOptions({ queryKey: ['countries'], queryFn: () => api.reference.countries(), staleTime: Infinity });

/**
 * A read only some changes touch. Every change touches the summary (which also carries the authenticator, the 2-Step
 * phones and the backup codes), the checkup and the activity list it is logged in.
 */
export type SecurityPart = 'devices' | 'passkeys' | 'recovery' | 'linked-apps' | { event: string };

const keysOfPart = (account: string, part: SecurityPart): QueryKey[] => {
  if (typeof part === 'object') return [securityKeys.event(account, part.event)];
  if (part === 'linked-apps') return [linkedAppsKey(account)];
  // An event's page and the Yahel prompt's phones say whether a device is still signed in, as Your devices does.
  if (part === 'devices') return [securityKeys.devices(account), [...securityKeys.all(account), 'event'], securityKeys.promptPhones(account)];
  return [securityKeys[part](account)];
};

/**
 * After a change to the account: marks out of date the summary, the checkup, the activity list and the `parts` the change
 * also touched, and nothing else. What is on the page is read again once, the rest when next shown. A read already under
 * way began before the change, so it is cancelled and its answer never reaches the cache; no read takes a signal, so the
 * request itself isn't aborted. `refetchType: 'none'` only marks them, as when opening an event marks it seen.
 */
export async function refreshSecurity(queryClient: QueryClient, account: string, parts: readonly SecurityPart[] = [], { refetchType }: { refetchType?: 'none' } = {}) {
  const keys = [securityKeys.summary(account), securityKeys.checkup(account), securityKeys.events(account), ...parts.flatMap((part) => keysOfPart(account, part))];
  const predicate = (query: Query) => keys.some((key) => partialMatchKey(query.queryKey, key));
  if (refetchType) return queryClient.invalidateQueries({ predicate, refetchType });
  await queryClient.cancelQueries({ predicate });
  return queryClient.invalidateQueries({ predicate });
}

/** How old the summary and the activity list may be before coming back to the tab reads them again. */
export const FRESH_ON_FOCUS = 30_000;

/**
 * Coming back to the tab reads the summary and the activity list again once they are over 30 seconds old, so a change
 * made on another device (a new sign-in, a passkey added) shows then rather than after the 5 minutes other reads keep.
 */
export const refetchOnFocusAfter = (query: { state: { dataUpdatedAt: number } }, now = Date.now()) => (now - query.state.dataUpdatedAt > FRESH_ON_FOCUS ? ('always' as const) : false);
