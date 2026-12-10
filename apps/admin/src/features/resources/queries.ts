import { infiniteQueryOptions, queryOptions, useQueryClient } from '@tanstack/react-query';
import type { Building, BuildingListQuery, Page, Resource, ResourceFeature, ResourceGroup, ResourceListQuery } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;
type Api = Pick<AdminSession, 'api'>;

/** How many resources one page of a flat list asks for. */
export const RESOURCES_PAGE = 50;
/** The grouped list shows 6 buildings first, then 12 more at a time, asked for as two pages of 6. */
export const GROUPS_PAGE = 6;
/** Resources shown in each building of the grouped list, and while searching. */
export const PER_BUILDING = 3;
export const PER_BUILDING_SEARCHING = 5;
/** The most buildings one page of the Buildings tab asks for. */
export const BUILDINGS_PAGE = 100;
/** How many groups or rooms a picker on a resource's page or in Room settings lists. */
export const CHOICES_LIMIT = 100;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's data never answers for another's after a switch.
export const resourcesKey = (tenantId: string) => ['resources', tenantId] as const;

export const locationsQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'locations'], queryFn: () => admin.tenants.buildings.locations() });

/** The most features one page asks for. */
export const FEATURES_PAGE = 100;

/** Every feature, A to Z, page after page, with the server's total for the tab's count. */
export const featuresQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({
    queryKey: [...resourcesKey(tenantId), 'features'],
    queryFn: async () => {
      const items: ResourceFeature[] = [];
      for (let page = 1; ; page += 1) {
        const answer = await admin.tenants.resourceFeatures.list({ sort: 'name', order: 'ASC', page, limit: FEATURES_PAGE });
        items.push(...answer.items);
        if (!answer.meta.nextPage) return { items, total: answer.meta.total };
      }
    },
  });

export const roomSettingsQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'room-settings'], queryFn: () => admin.tenants.roomSettings.get() });

/** Every building, page after page, sorted by name: the Buildings tab's grouped view and the forms' floors. Sized for hundreds. */
export const allBuildingsQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({
    queryKey: [...resourcesKey(tenantId), 'buildings', 'all'],
    queryFn: async () => {
      const items: Building[] = [];
      for (let page = 1; ; page += 1) {
        const answer = await admin.tenants.buildings.list({ sort: 'name', order: 'ASC', page, limit: BUILDINGS_PAGE });
        items.push(...answer.items);
        if (!answer.meta.nextPage) return { items, missingAddressCount: answer.meta.missingAddressCount };
      }
    },
  });

/** Buildings matching a search on the Buildings tab, a page at a time. */
export const buildingSearchQuery = ({ admin }: Admin, tenantId: string, query: BuildingListQuery) =>
  infiniteQueryOptions({
    queryKey: [...resourcesKey(tenantId), 'buildings', 'search', query],
    queryFn: ({ pageParam }) => admin.tenants.buildings.list({ ...query, sort: 'name', order: 'ASC', page: pageParam, limit: BUILDINGS_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

export const buildingQuery = ({ admin }: Admin, tenantId: string, buildingId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'building', buildingId], queryFn: () => admin.tenants.buildings.get(buildingId) });

/** A flat list of resources, a page at a time. */
export const resourcesListQuery = ({ admin }: Admin, tenantId: string, query: ResourceListQuery) =>
  infiniteQueryOptions({
    queryKey: [...resourcesKey(tenantId), 'list', query],
    queryFn: ({ pageParam }) => admin.tenants.resources.list({ ...query, sort: 'name', order: 'ASC', page: pageParam, limit: RESOURCES_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/** The grouped list: the first 6 buildings, then 12 more at a time (two pages of 6, asked for together). */
export const resourceGroupsQuery = ({ admin }: Admin, tenantId: string, query: ResourceListQuery, perBuilding: number) =>
  infiniteQueryOptions({
    queryKey: [...resourcesKey(tenantId), 'groups', query, perBuilding],
    queryFn: async ({ pageParam }): Promise<Page<ResourceGroup>> => {
      const ask = (page: number) => admin.tenants.resources.byBuilding({ ...query, perBuilding, page, limit: GROUPS_PAGE });
      if (pageParam === 1) return ask(1);
      const first = await ask(pageParam);
      if (!first.meta.nextPage) return first;
      const second = await ask(first.meta.nextPage);
      return { items: [...first.items, ...second.items], meta: second.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

export const countsQuery = ({ admin }: Admin, tenantId: string, query: ResourceListQuery) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'counts', query], queryFn: () => admin.tenants.resources.counts(query) });

export const resourceQuery = ({ admin }: Admin, tenantId: string, resourceId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'resource', resourceId], queryFn: () => admin.tenants.resources.get(resourceId) });

/** Meeting spaces matching a search, for the rooms that never release. */
const ROOM_PAGES_MAX = 50;

/** Every meeting space A to Z, for the rooms that never release: pages of 100, one after another, so 230 rooms are three requests. */
export const allRoomsQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({
    queryKey: [...resourcesKey(tenantId), 'all-rooms'],
    queryFn: async () => {
      const items: Resource[] = [];
      for (let page = 1; ; page += 1) {
        const answer = await admin.tenants.resources.list({ category: 'meeting_space', sort: 'name', order: 'ASC', page, limit: CHOICES_LIMIT });
        items.push(...answer.items);
        // Never more than 50 pages (5,000 rooms), whatever the answers say.
        if (!answer.meta.nextPage || page >= ROOM_PAGES_MAX) return items;
      }
    },
  });

/** The workspace's domains: an outside booker can't be at one of them. */
export const domainsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: [...resourcesKey(tenantId), 'domains'], queryFn: () => admin.tenants.domains.list() });

/** The groups who can be given a resource. */
export const bookerGroupsQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'booker-groups'], queryFn: () => admin.tenants.groups.list({ limit: CHOICES_LIMIT }) });

/** The organisation's slug, the last part of every booking address. Kept with the reference lists, so a resource change doesn't fetch it again. */
export const workspaceSlugQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'reference', 'workspace'], queryFn: async () => (await admin.tenants.get()).slug, staleTime: Infinity });

/** Yahel's mail domains: booking addresses are at its resource domain. The same for every organisation. */
export const platformConfigQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'reference', 'platform'], queryFn: () => admin.reference.platformConfig(), staleTime: Infinity });

/** Every country, for a building's location. Reference data, the same for every organisation, so it is kept while the page is open. */
export const countriesQuery = ({ api }: Api, tenantId: string) => queryOptions({ queryKey: [...resourcesKey(tenantId), 'reference', 'countries'], queryFn: () => api.reference.countries(), staleTime: Infinity });

export const statesQuery = ({ api }: Api, tenantId: string, country: string) =>
  queryOptions({ queryKey: [...resourcesKey(tenantId), 'reference', 'states', country], queryFn: () => api.reference.states(country), staleTime: Infinity, enabled: Boolean(country) });

/** Fetches every Buildings and resources read again after a change; the reference lists don't change with them. */
export function useRefreshResources(tenantId: string) {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: resourcesKey(tenantId), predicate: (query) => query.queryKey[2] !== 'reference' });
}
