import { queryOptions } from '@tanstack/react-query';
import type { ApiClient } from '@yahel/api-client';

/** The app a sign-in request is for, and what it asks; public, so the key carries no account. */
export const appRequestQuery = (api: ApiClient, requestId: string) =>
  queryOptions({
    queryKey: ['oauth', 'request', requestId],
    queryFn: () => api.oauth.request(requestId),
    staleTime: Infinity,
    retry: false,
  });

/** What the account signed in as `handle` must see for that request; each account has its own answer. */
export const appDecisionQuery = (api: ApiClient, requestId: string, handle: string | null) =>
  queryOptions({
    queryKey: ['oauth', 'decision', requestId, handle],
    queryFn: () => api.oauth.decision(requestId),
    staleTime: Infinity,
    retry: false,
  });
