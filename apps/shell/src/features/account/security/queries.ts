import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';
import type { SecurityClient } from '@yahel/api-client/security';

// Every read of Security and sign-in, keyed by the account (`accountKeyOf`), so one account's settings are never shown as
// another's. Codes, secrets and new numbers are never read into this cache: they come back from changes, held by the page.

export const securityKey = (account: string) => ['security', account] as const;

/**
 * The Security page in one read: sign-in, recovery, recommendations, the newest events and the 2-Step phones. Every page
 * of the account reads it for the menu's count, so it is never aborted: an account switch mid-read lets it finish unseen.
 */
export const summaryQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'summary'], queryFn: () => security.summary() });
export const checkupQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'checkup'], queryFn: ({ signal }) => security.checkup(signal) });
/**
 * Devices by kind, as Your devices and the overview group them. Several pages read it, one after another as the person
 * moves between them, so it is never aborted when one page goes: the next takes the same read.
 */
export const deviceGroupsQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'devices'], queryFn: () => security.devices.groups() });
export const passkeysQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'passkeys'], queryFn: ({ signal }) => security.passkeys.list(signal) });
export const phonesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'phones'], queryFn: async ({ signal }) => (await security.twoStep.phones.list(signal)).items });
export const promptPhonesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'prompt-phones'], queryFn: async ({ signal }) => (await security.twoStep.promptPhones(signal)).items });
export const backupCodesQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'backup-codes'], queryFn: ({ signal }) => security.backupCodes.get(signal) });
export const recoveryQuery = (security: SecurityClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'recovery'], queryFn: ({ signal }) => security.recovery.get(signal) });
export const eventQuery = (security: SecurityClient, account: string, id: string) => queryOptions({ queryKey: [...securityKey(account), 'event', id], queryFn: ({ signal }) => security.events.get(id, signal) });

/** How many events one page of the activity list asks for. */
export const EVENTS_PAGE = 20;
/** The last 28 days of activity, newest first, a page at a time. */
export const eventsQuery = (security: SecurityClient, account: string) =>
  infiniteQueryOptions({
    queryKey: [...securityKey(account), 'events'],
    queryFn: ({ pageParam, signal }) => security.events.list({ paginationMode: 'cursor', limit: EVENTS_PAGE, ...(pageParam ? { cursor: pageParam } : {}) } as const, signal),
    initialPageParam: '',
    getNextPageParam: (page) => (page.meta.hasMore ? page.meta.nextCursor : null),
  });

/** Public and the same for everyone; kept for the page session. */
export const countriesQuery = (api: ApiClient) => queryOptions({ queryKey: ['countries'], queryFn: ({ signal }) => api.reference.countries(signal), staleTime: Infinity });
