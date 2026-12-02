import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { MemberListQuery, Page, WorkspaceMember } from '@yahel/api-client';
import type { Session } from '@yahel/auth';

type Api = Pick<Session, 'api'>;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's people never answer for another's after a switch.
export const membersQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'members'], queryFn: () => api.tenants.members.list({ limit: 100 }) });

/** How many people one page of the Users list asks for. */
export const PEOPLE_PAGE = 50;

/** The people a search, units, status and sort leave, a page at a time, counted by the server. */
export const peopleQuery = ({ api }: Api, tenantId: string, query: MemberListQuery) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'people', query],
    queryFn: ({ pageParam }) => api.tenants.members.list({ ...query, page: pageParam, limit: PEOPLE_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** How many people a filter matches, without listing them. */
export const peopleCountQuery = ({ api }: Api, tenantId: string, query: MemberListQuery) =>
  queryOptions({ queryKey: ['users', tenantId, 'count', query], queryFn: async () => (await api.tenants.members.list({ ...query, limit: 1 })).meta.total });

/** Everyone a filter matches, every page of them: for a download of what is on screen. */
export async function everyoneMatching({ api }: Api, query: MemberListQuery) {
  const people: WorkspaceMember[] = [];
  for (let page: number | null = 1; page; ) {
    const answer: Page<WorkspaceMember> = await api.tenants.members.list({ ...query, page, limit: 100 });
    people.push(...answer.items);
    page = answer.meta.nextPage;
  }
  return people;
}

export const memberQuery = ({ api }: Api, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId], queryFn: () => api.tenants.members.get(memberId) });

export const unitsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'units'], queryFn: () => api.tenants.units.list() });

export const groupsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'groups'], queryFn: () => api.tenants.groups.list() });

export const removedQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'removed'], queryFn: () => api.tenants.members.listRemoved() });

export const domainsQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'domains'], queryFn: () => api.tenants.domains.list() });
