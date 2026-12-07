import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

/** How many of a unit's people one page of its panel asks for. */
export const UNIT_PEOPLE_PAGE = 50;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's units never answer for another's.
export const unitsQuery = ({ admin }: Admin, tenantId: string) => queryOptions({ queryKey: ['units', tenantId, 'list'], queryFn: () => admin.tenants.units.list() });

/** The people directly in a unit, not those in the units inside it, by name. */
export const unitPeopleQuery = ({ admin }: Admin, tenantId: string, unitId: string) =>
  infiniteQueryOptions({
    queryKey: ['units', tenantId, 'people', unitId],
    queryFn: ({ pageParam }) => admin.tenants.members.list({ ouIds: [unitId], includeSubUnits: false, sort: 'name', order: 'ASC', page: pageParam, limit: UNIT_PEOPLE_PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.nextPage ?? undefined,
  });

/**
 * After any change to units or the people in them: this page's data, and the Users pages', which show units and
 * counts too. Users' queries are refetched when next shown, not now.
 */
export const refreshUnits = (queryClient: QueryClient, tenantId: string) =>
  Promise.all([queryClient.invalidateQueries({ queryKey: ['units', tenantId] }, { cancelRefetch: false }), queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false })]);
