import { queryOptions } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';

/** Everything this feature caches for one account (`accountKeyOf`), so one account's settings are never shown as another's. */
export const securityKey = (account: string) => ['security', account] as const;

export const summaryQuery = (api: ApiClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'summary'], queryFn: () => api.me.security() });
export const devicesQuery = (api: ApiClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'devices'], queryFn: () => api.auth.devices.list() });
export const passkeysQuery = (api: ApiClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'passkeys'], queryFn: () => api.auth.passkeys.list() });
export const recoveryQuery = (api: ApiClient, account: string) => queryOptions({ queryKey: [...securityKey(account), 'recovery'], queryFn: () => api.me.recovery.get() });
/** Public and the same for everyone; kept for the page session. */
export const countriesQuery = (api: ApiClient) => queryOptions({ queryKey: ['countries'], queryFn: () => api.reference.countries(), staleTime: Infinity });
