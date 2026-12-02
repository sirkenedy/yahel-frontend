import { queryOptions } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';

type Api = Pick<Session, 'api'>;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's people never answer for another's after a switch.
export const membersQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'members'], queryFn: () => api.tenants.members.list({ limit: 100 }) });

export const memberQuery = ({ api }: Api, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId], queryFn: () => api.tenants.members.get(memberId) });

export const unitsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'units'], queryFn: () => api.tenants.units.list() });

export const groupsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'groups'], queryFn: () => api.tenants.groups.list() });

export const removedQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'removed'], queryFn: () => api.tenants.members.listRemoved() });

export const domainsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'domains'], queryFn: () => api.tenants.domains.list() });

/** A person's aliases; 30 is the most anyone can have, so one page holds them all. */
export const aliasesQuery = ({ api }: Api, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId, 'aliases'], queryFn: () => api.tenants.members.aliases.list(memberId, { limit: 30 }) });

/**
 * Whether addresses can be had, with free ones close to each. It doesn't take React Query's signal: an older
 * answer still on its way lands under its own key and is simply not shown, so nothing is ever cancelled.
 */
export const addressCheckQuery = ({ api }: Api, tenantId: string, addresses: readonly string[]) =>
  queryOptions({
    queryKey: ['users', tenantId, 'address-check', addresses],
    queryFn: () => api.tenants.members.addressAvailability({ addresses: addresses.map((address) => ({ username: address.slice(0, address.lastIndexOf('@')), domain: address.slice(address.lastIndexOf('@') + 1) })) }),
    enabled: addresses.length > 0,
  });
