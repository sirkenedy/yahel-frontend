import { queryOptions } from '@tanstack/react-query';
import type { AudienceMember, Page, TargetAudience } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

/** The most the backend sends in one page. */
const PAGE = 100;
/** How many people, and how many groups, the add-members picker shows for what is typed. */
export const PICKER_PAGE = 8;

/** Every item of a paged list, following `meta.nextPage` until there is none. */
export async function everyPage<T>(load: (page: number) => Promise<Page<T>>) {
  const items: T[] = [];
  for (let page: number | null = 1; page; ) {
    const answer: Page<T> = await load(page);
    items.push(...answer.items);
    page = answer.meta.nextPage;
  }
  return items;
}

// The backend takes the workspace from the access token; the keys still name it, so one workspace's audiences never answer for another's after a switch.
export const audiencesQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: ['audiences', tenantId, 'list'], queryFn: () => everyPage<TargetAudience>((page) => admin.tenants.audiences.list({ page, limit: PAGE })) });

export const audienceQuery = ({ admin }: Admin, tenantId: string, audienceId: string) =>
  queryOptions({ queryKey: ['audiences', tenantId, 'audience', audienceId], queryFn: () => admin.tenants.audiences.get(audienceId) });

/** Every member of an audience: people and groups together, so the page can count each kind and filter without asking again. */
export const audienceMembersQuery = ({ admin }: Admin, tenantId: string, audienceId: string) =>
  queryOptions({
    queryKey: ['audiences', tenantId, 'audience', audienceId, 'members'],
    queryFn: () => everyPage<AudienceMember>((page) => admin.tenants.audiences.members.list(audienceId, { page, limit: PAGE })),
  });

/** Whether a name is free. Keyed by the name, so an older answer still on its way is simply not shown. */
export const nameCheckQuery = ({ admin }: Admin, tenantId: string, name: string) =>
  queryOptions({ queryKey: ['audiences', tenantId, 'name-check', name], queryFn: () => admin.tenants.audiences.nameAvailability(name), enabled: name.length > 0, staleTime: 10_000 });

/** People who can join an audience, for what is typed: active members of the organisation, never guests. */
export const pickerPeopleQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({
    queryKey: ['audiences', tenantId, 'picker', 'people', search],
    queryFn: () => admin.tenants.members.list({ search: search || undefined, type: 'internal', status: 'active', sort: 'name', order: 'ASC', limit: PICKER_PAGE + 1 }),
  });

export const pickerGroupsQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({ queryKey: ['audiences', tenantId, 'picker', 'groups', search], queryFn: () => admin.tenants.groups.list({ search: search || undefined, limit: PICKER_PAGE + 1 }) });
