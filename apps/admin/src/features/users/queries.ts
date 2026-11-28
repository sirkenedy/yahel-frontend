import { queryOptions } from '@tanstack/react-query';
import type { Session } from '@yahel/auth';

type Api = Pick<Session, 'api'>;

// Keys start with the feature and name the workspace, so one workspace's people never answer for another's.
export const membersQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'members'], queryFn: () => api.tenants.members.list(tenantId) });

export const memberQuery = ({ api }: Api, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId], queryFn: () => api.tenants.members.get(tenantId, memberId) });

export const unitsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'units'], queryFn: () => api.tenants.units.list(tenantId) });

export const groupsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'groups'], queryFn: () => api.tenants.groups.list(tenantId) });

export const removedQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'removed'], queryFn: () => api.tenants.members.listRemoved(tenantId) });

export const domainsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'domains'], queryFn: () => api.tenants.domains.list(tenantId) });
