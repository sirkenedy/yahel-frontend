import type { Query, QueryClient } from '@tanstack/react-query';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { isSubscriptionRequired } from '@yahel/api-client';
import type { BillingSummary } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { useCallback, useSyncExternalStore } from 'react';

// Home reads the workspace under this same key, so one request answers both.
export const consoleWorkspaceQuery = ({ api }: Pick<Session, 'api'>, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'details'], queryFn: () => api.tenants.get() });

/** The free trial as the menu's Upgrade shows it. */
export interface ConsoleTrial {
  daysLeft: number | null;
  ended: boolean;
  href: string;
}

/** The trial while it runs or once it has run out; nothing for a paid workspace or one that never started. */
export const trialOf = (billing: BillingSummary | undefined, href: string): ConsoleTrial | null => {
  if (!billing) return null;
  if (billing.status === 'trialing') return { daysLeft: billing.trial.daysLeft, ended: false, href };
  if (billing.status === 'trial_ended') return { daysLeft: 0, ended: true, href };
  return null;
};

const ofTenant = (tenantId: string) => (query: Query) => query.queryKey[1] === tenantId;

/** When this workspace's data was last refused for want of a trial or subscription (402), or 0. */
export const lastRefusedAt = (client: QueryClient, tenantId: string) => {
  const queries = client
    .getQueryCache()
    .findAll({ predicate: ofTenant(tenantId) })
    .filter((query) => isSubscriptionRequired(query.state.error))
    .map((query) => query.state.errorUpdatedAt);
  const mutations = client
    .getMutationCache()
    .getAll()
    .filter((mutation) => isSubscriptionRequired(mutation.state.error))
    .map((mutation) => mutation.state.submittedAt);
  return Math.max(0, ...queries, ...mutations);
};

/**
 * Whether the console must ask for the trial first: the workspace says it has no subscription, or an admin call was
 * refused with 402 since the workspace was last read. A refusal older than the latest read is taken as past, so a trial
 * started elsewhere shows as soon as the workspace is read again. It only watches the caches; it never refetches.
 */
export function useConsoleBilling(session: Pick<Session, 'api'>, tenantId: string, billingHref: string) {
  const client = useQueryClient();
  const workspace = useQuery(consoleWorkspaceQuery(session, tenantId));
  const subscribe = useCallback(
    (onChange: () => void) => {
      const stopQueries = client.getQueryCache().subscribe(onChange);
      const stopMutations = client.getMutationCache().subscribe(onChange);
      return () => {
        stopQueries();
        stopMutations();
      };
    },
    [client],
  );
  const refusedAt = useSyncExternalStore(subscribe, () => lastRefusedAt(client, tenantId));
  const billing = workspace.data?.billing;
  return {
    trial: trialOf(billing, billingHref),
    subscriptionRequired: billing?.status === 'none' || refusedAt > workspace.dataUpdatedAt,
  };
}
