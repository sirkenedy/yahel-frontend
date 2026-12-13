import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { GuestListQuery, MemberListQuery, Page, PageMeta, PersonGroup, WorkspaceMember } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's people never answer for another's after a switch.
export const membersQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'members'], queryFn: () => admin.tenants.members.list({ limit: 100 }) });

/** How many people one page of the Users list asks for. */
export const PEOPLE_PAGE = 50;

/** The people a search, units, status and sort leave, a page at a time, counted by the server. */
export const peopleQuery = ({ admin }: Admin, tenantId: string, query: MemberListQuery) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'people', query],
    queryFn: ({ pageParam }) => admin.tenants.members.list({ ...query, page: pageParam, limit: PEOPLE_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** How many people a filter matches, without listing them. */
export const peopleCountQuery = ({ admin }: Admin, tenantId: string, query: MemberListQuery) =>
  queryOptions({ queryKey: ['users', tenantId, 'count', query], queryFn: async () => (await admin.tenants.members.list({ ...query, limit: 1 })).meta.total });

/** Everyone a filter matches, every page of them: for a download of what is on screen. */
export async function everyoneMatching({ admin }: Admin, query: MemberListQuery) {
  const people: WorkspaceMember[] = [];
  for (let page: number | null = 1; page; ) {
    const answer: Page<WorkspaceMember> = await admin.tenants.members.list({ ...query, page, limit: 100 });
    people.push(...answer.items);
    page = answer.meta.nextPage;
  }
  return people;
}

/** The guests a search, status and sort leave, a page at a time, counted by the server. Under the people's key, so any change to people refreshes them. */
export const guestsQuery = ({ admin }: Admin, tenantId: string, query: GuestListQuery) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'guests', query],
    queryFn: ({ pageParam }) => admin.tenants.members.guests.list({ ...query, page: pageParam, limit: PEOPLE_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** How many guests a filter matches, without listing them. */
export const guestsCountQuery = ({ admin }: Admin, tenantId: string, query: GuestListQuery) =>
  queryOptions({ queryKey: ['users', tenantId, 'guests-count', query], queryFn: async () => (await admin.tenants.members.guests.list({ ...query, limit: 1 })).meta.total });

export const memberQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId], queryFn: () => admin.tenants.members.get(memberId) });

export const unitsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'units'], queryFn: () => admin.tenants.units.list() });

/** The groups a bulk "Add to group" offers: the first 100 of the organisation's, the most one page holds; a person's Groups panel searches them all. */
export const groupChoicesQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'groups', 'choices'], queryFn: () => admin.tenants.groups.list({ limit: 100 }) });

/** How many groups one page of a person's Groups panel asks for. */
export const GROUPS_PAGE = 50;

/** The organisation's groups for a person's Groups panel, searched and paged on the server. */
export const groupsQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'groups', search],
    queryFn: ({ pageParam }) => admin.tenants.groups.list({ search: search || undefined, page: pageParam, limit: GROUPS_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/**
 * Every group a person is in, directly or through a nested group, every page of them. The Groups panel saves the whole
 * set of direct groups, so none may be missing. Under the person's key, so refreshing the people refreshes it.
 */
export const personGroupsQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  queryOptions({
    queryKey: ['users', tenantId, 'member', memberId, 'groups'],
    queryFn: async () => {
      const groups: PersonGroup[] = [];
      for (let page: number | null = 1; page; ) {
        const answer: Page<PersonGroup> = await admin.tenants.members.groups(memberId, { scope: 'all', page, limit: 100 });
        groups.push(...answer.items);
        page = answer.meta.nextPage;
      }
      return groups;
    },
  });

export const removedQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'removed'], queryFn: () => admin.tenants.members.listRemoved() });

export const domainsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['users', tenantId, 'domains'], queryFn: () => admin.tenants.domains.list() });

/** A person's aliases; 30 is the most anyone can have, so one page holds them all. */
export const aliasesQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId, 'aliases'], queryFn: () => admin.tenants.members.aliases.list(memberId, { limit: 30 }) });

/**
 * Whether addresses can be had, with free ones close to each. It doesn't take React Query's signal: an older
 * answer still on its way lands under its own key and is simply not shown, so nothing is ever cancelled.
 */
export const addressCheckQuery = ({ admin }: Admin, tenantId: string, addresses: readonly string[]) =>
  queryOptions({
    queryKey: ['users', tenantId, 'address-check', addresses],
    queryFn: () => admin.tenants.members.addressAvailability({ addresses: addresses.map((address) => ({ username: address.slice(0, address.lastIndexOf('@')), domain: address.slice(address.lastIndexOf('@') + 1) })) }),
    enabled: addresses.length > 0,
  });

/** A person's Security tab: password age, 2-step, recovery details and counts. Under the person's key, so refreshing the people refreshes it. */
export const securityQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  queryOptions({ queryKey: ['users', tenantId, 'member', memberId, 'security'], queryFn: () => admin.tenants.members.security(memberId) });

/** How many keys or devices one page of the Security tab shows. */
export const SECURITY_PAGE = 20;
const nextOf = (meta: PageMeta) => meta.nextPage ?? undefined;

export const passkeysQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'member', memberId, 'passkeys'],
    queryFn: ({ pageParam }) => admin.tenants.members.passkeys(memberId, { page: pageParam, limit: SECURITY_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => nextOf(last.meta),
  });

export const devicesQuery = ({ admin }: Admin, tenantId: string, memberId: string) =>
  infiniteQueryOptions({
    queryKey: ['users', tenantId, 'member', memberId, 'devices'],
    queryFn: ({ pageParam }) => admin.tenants.members.devices(memberId, { page: pageParam, limit: SECURITY_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => nextOf(last.meta),
  });
