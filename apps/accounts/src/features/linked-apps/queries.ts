import { queryOptions } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { ApiClient } from '@yahel/api-client';

/** Everything this feature caches for the account `handle`; one account's apps are never shown as another's. */
export const linkedAppsKey = (handle: string | null) => ['linked-apps', handle] as const;

export const linkedAppsQuery = (api: ApiClient, handle: string | null) => queryOptions({ queryKey: [...linkedAppsKey(handle), 'list'], queryFn: () => api.linkedApps.list() });

export const isNotLinked = (error: unknown) => isApiError(error) && (error.code === 'OAUTH_GRANT_NOT_FOUND' || error.status === 404);

export const linkedAppQuery = (api: ApiClient, handle: string | null, clientId: string) =>
  queryOptions({ queryKey: [...linkedAppsKey(handle), 'app', clientId], queryFn: () => api.linkedApps.get(clientId), retry: (failures, error) => !isNotLinked(error) && failures < 1 });
