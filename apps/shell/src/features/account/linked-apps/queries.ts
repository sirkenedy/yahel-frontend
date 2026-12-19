import { queryOptions } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { ApiClient } from '@yahel/api-client';

/** Everything this feature caches for one account (`accountKeyOf`); one account's apps are never shown as another's. */
export const linkedAppsKey = (account: string) => ['linked-apps', account] as const;

export const linkedAppsQuery = (api: ApiClient, account: string) => queryOptions({ queryKey: [...linkedAppsKey(account), 'list'], queryFn: () => api.linkedApps.list() });

export const isNotLinked = (error: unknown) => isApiError(error) && (error.code === 'OAUTH_GRANT_NOT_FOUND' || error.status === 404);

export const linkedAppQuery = (api: ApiClient, account: string, clientId: string) =>
  queryOptions({ queryKey: [...linkedAppsKey(account), 'app', clientId], queryFn: () => api.linkedApps.get(clientId), retry: (failures, error) => !isNotLinked(error) && failures < 1 });
