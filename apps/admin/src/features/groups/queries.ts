import { infiniteQueryOptions, queryOptions, useQueryClient } from '@tanstack/react-query';
import type { GroupListQuery, GroupMemberListQuery, GroupMembershipScope, MemberListQuery } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

/** How many groups one page of the list asks for. */
export const GROUPS_PAGE = 50;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's groups never answer for another's after a switch.
export const groupsKey = (tenantId: string) => ['groups', tenantId] as const;

export const groupsListQuery = ({ admin }: Admin, tenantId: string, query: GroupListQuery) =>
  infiniteQueryOptions({
    queryKey: [...groupsKey(tenantId), 'list', query],
    queryFn: ({ pageParam }) => admin.tenants.groups.list({ ...query, page: pageParam, limit: GROUPS_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** How many groups a filter matches, without listing them. */
export const groupsCountQuery = ({ admin }: Admin, tenantId: string, query: GroupListQuery) =>
  queryOptions({ queryKey: [...groupsKey(tenantId), 'count', query], queryFn: async () => (await admin.tenants.groups.list({ ...query, limit: 1 })).meta.total });

export const groupQuery = ({ admin }: Admin, tenantId: string, groupId: string) => queryOptions({ queryKey: [...groupsKey(tenantId), 'group', groupId], queryFn: () => admin.tenants.groups.get(groupId) });

export const domainsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: [...groupsKey(tenantId), 'domains'], queryFn: () => admin.tenants.domains.list() });

/**
 * People matching what was typed in a picker. Type-ahead: a newer search replaces the older one, so this one takes
 * React Query's signal.
 */
export const peopleSearchQuery = ({ admin }: Admin, tenantId: string, search: string, query: MemberListQuery = {}) =>
  queryOptions({
    queryKey: [...groupsKey(tenantId), 'people-search', search, query],
    queryFn: ({ signal }) => admin.tenants.members.list({ ...query, search: search || undefined, sort: 'name', order: 'ASC', limit: 8 }, signal),
    enabled: search.length > 0,
  });

/** Groups matching what was typed in a picker. */
export const groupSearchQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({ queryKey: [...groupsKey(tenantId), 'group-search', search], queryFn: () => admin.tenants.groups.list({ search, limit: 8 }), enabled: search.length > 0 });

/** Fetches every Groups read again after a change. */
export function useRefreshGroups(tenantId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: groupsKey(tenantId) });
}

/** How many members one page of the Members tab asks for. */
export const MEMBERS_PAGE = 50;

export const groupMembersQuery = ({ admin }: Admin, tenantId: string, groupId: string, query: GroupMemberListQuery) =>
  infiniteQueryOptions({
    queryKey: [...groupsKey(tenantId), 'group', groupId, 'members', query],
    queryFn: ({ pageParam }) => admin.tenants.groups.members.list(groupId, { ...query, page: pageParam, limit: MEMBERS_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** The first members of a group, with the counts by role: the Overview's Members card. */
export const groupMembersSummaryQuery = ({ admin }: Admin, tenantId: string, groupId: string) =>
  queryOptions({ queryKey: [...groupsKey(tenantId), 'group', groupId, 'summary'], queryFn: () => admin.tenants.groups.members.list(groupId, { limit: 5 }) });

/** How many rows one page of an Inspect result asks for. */
export const INSPECT_PAGE = 50;

/** Inspect: a group's people, directly or through other groups. */
export const inspectMembersQuery = ({ admin }: Admin, tenantId: string, groupId: string, scope: GroupMembershipScope) =>
  infiniteQueryOptions({
    queryKey: [...groupsKey(tenantId), 'inspect', 'members', groupId, scope],
    queryFn: ({ pageParam }) => admin.tenants.groups.members.list(groupId, { scope, page: pageParam, limit: INSPECT_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** Inspect: the groups a person is in. */
export const inspectGroupsQuery = ({ admin }: Admin, tenantId: string, memberId: string, scope: GroupMembershipScope) =>
  infiniteQueryOptions({
    queryKey: [...groupsKey(tenantId), 'inspect', 'groups', memberId, scope],
    queryFn: ({ pageParam }) => admin.tenants.members.groups(memberId, { scope, page: pageParam, limit: INSPECT_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** Inspect: whether a person is in a group, and how. */
export const inspectCheckQuery = ({ admin }: Admin, tenantId: string, groupId: string, memberId: string, scope: GroupMembershipScope) =>
  queryOptions({ queryKey: [...groupsKey(tenantId), 'inspect', 'check', groupId, memberId, scope], queryFn: () => admin.tenants.groups.members.membership(groupId, memberId, scope) });
