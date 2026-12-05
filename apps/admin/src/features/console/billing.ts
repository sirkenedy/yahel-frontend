import type { Query, QueryClient } from '@tanstack/react-query';
import { hashKey, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { isSubscriptionRequired } from '@yahel/api-client';
import type { BillingSummary } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { useCallback, useRef, useSyncExternalStore } from 'react';

// Home reads the workspace under this same key, so one request answers both.
export const consoleWorkspaceQuery = ({ admin }: Pick<AdminSession, 'admin'>, tenantId: string) => queryOptions({ queryKey: ['workspace', tenantId, 'details'], queryFn: () => admin.tenants.get() });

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

/**
 * When this workspace's data was last refused for want of a trial or subscription (402), or 0. Changes carry no
 * workspace in their key, so only those sent since `changesSince` (when this workspace's console opened) count.
 */
export const lastRefusedAt = (client: QueryClient, tenantId: string, changesSince: number) => {
  const queries = client
    .getQueryCache()
    .findAll({ predicate: ofTenant(tenantId) })
    .filter((query) => isSubscriptionRequired(query.state.error))
    .map((query) => query.state.errorUpdatedAt);
  const mutations = client
    .getMutationCache()
    .getAll()
    .filter((mutation) => mutation.state.submittedAt >= changesSince && isSubscriptionRequired(mutation.state.error))
    .map((mutation) => mutation.state.submittedAt);
  return Math.max(0, ...queries, ...mutations);
};

/**
 * Whether the console must ask for the trial first: the workspace says it has no subscription, or an admin call was
 * refused with 402 and the workspace has not been asked again since. A read of the workspace that started after the
 * refusal settles it, so a trial started elsewhere shows on that read. It only watches the caches; it never refetches.
 */
export function useConsoleBilling(session: Pick<AdminSession, 'admin'>, tenantId: string, billingHref: string) {
  const client = useQueryClient();
  const workspace = useQuery(consoleWorkspaceQuery(session, tenantId));
  const workspaceHash = hashKey(consoleWorkspaceQuery(session, tenantId).queryKey);
  // When this workspace's console started watching, and when the workspace was last asked for: a read already in flight when a 402 arrives does not answer it.
  const openedAt = useRef(Number.POSITIVE_INFINITY);
  const askedAt = useRef(0);
  const subscribe = useCallback(
    (onChange: () => void) => {
      openedAt.current = Date.now();
      // A read started before this listener existed: one in flight began as the console opened; a finished one, no later than its answer.
      const state = client.getQueryCache().get(workspaceHash)?.state;
      askedAt.current = state ? (state.fetchStatus === 'fetching' ? openedAt.current : state.dataUpdatedAt) : 0;
      const stopQueries = client.getQueryCache().subscribe((event) => {
        if (event.type === 'updated' && event.action.type === 'fetch' && event.query.queryHash === workspaceHash) askedAt.current = Date.now();
        onChange();
      });
      const stopMutations = client.getMutationCache().subscribe(onChange);
      return () => {
        stopQueries();
        stopMutations();
      };
    },
    [client, workspaceHash],
  );
  const refused = useSyncExternalStore(subscribe, () => {
    const refusedAt = lastRefusedAt(client, tenantId, openedAt.current);
    return refusedAt > 0 && refusedAt >= askedAt.current;
  });
  const billing = workspace.data?.billing;
  return {
    trial: trialOf(billing, billingHref),
    subscriptionRequired: billing?.status === 'none' || refused,
  };
}
