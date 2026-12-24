import { infiniteQueryOptions, partialMatchKey, queryOptions } from '@tanstack/react-query';
import type { QueryClient, QueryKey } from '@tanstack/react-query';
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
  phones: (account: string) => [...securityKeys.all(account), 'phones'] as const,
  promptPhones: (account: string) => [...securityKeys.all(account), 'prompt-phones'] as const,
  backupCodes: (account: string) => [...securityKeys.all(account), 'backup-codes'] as const,
  recovery: (account: string) => [...securityKeys.all(account), 'recovery'] as const,
  events: (account: string) => [...securityKeys.all(account), 'events'] as const,
  event: (account: string, id: string) => [...securityKeys.all(account), 'event', id] as const,
};

/** The Security page in one read: sign-in, recovery, recommendations, the newest events and the 2-Step phones. */
export const summaryQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.summary(account), queryFn: () => security.summary() });
export const checkupQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.checkup(account), queryFn: () => security.checkup() });
/** Devices by kind, as Your devices and the overview group them. */
export const deviceGroupsQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.devices(account), queryFn: () => security.devices.groups() });
export const passkeysQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.passkeys(account), queryFn: () => security.passkeys.list() });
export const phonesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.phones(account), queryFn: async () => (await security.twoStep.phones.list()).items });
export const promptPhonesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.promptPhones(account), queryFn: async () => (await security.twoStep.promptPhones()).items });
export const backupCodesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: securityKeys.backupCodes(account), queryFn: () => security.backupCodes.get() });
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
  });

/** Public and the same for everyone; kept for the page session. */
export const countriesQuery = (api: ApiClient) => queryOptions({ queryKey: ['countries'], queryFn: () => api.reference.countries(), staleTime: Infinity });

/** A read only some changes touch. Every change touches the summary, the checkup and the activity list it is logged in. */
export type SecurityPart = 'devices' | 'passkeys' | 'recovery' | 'linked-apps' | { event: string };

const keyOfPart = (account: string, part: SecurityPart): QueryKey => {
  if (typeof part === 'object') return securityKeys.event(account, part.event);
  if (part === 'linked-apps') return linkedAppsKey(account);
  return securityKeys[part](account);
};

/**
 * After a change to the account: marks out of date the summary, the checkup, the activity list and the `parts` the change
 * also touched, in one call, and nothing else. What is on the page is read again once, the rest when next shown, and a
 * read already under way is left to finish rather than sent again. `refetchType: 'none'` only marks them.
 */
export function refreshSecurity(queryClient: QueryClient, account: string, parts: readonly SecurityPart[] = [], { refetchType }: { refetchType?: 'none' } = {}) {
  const keys = [securityKeys.summary(account), securityKeys.checkup(account), securityKeys.events(account), ...parts.map((part) => keyOfPart(account, part))];
  return queryClient.invalidateQueries({ predicate: (query) => keys.some((key) => partialMatchKey(query.queryKey, key)), ...(refetchType ? { refetchType } : {}) }, { cancelRefetch: false });
}
