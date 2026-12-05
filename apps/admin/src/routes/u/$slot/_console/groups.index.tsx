import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { groupFilters, GroupsPage } from '../../../../features/groups/groups-page';
import type { GroupFilter } from '../../../../features/groups/groups-page';

interface GroupsSearch {
  q?: string;
  filter?: Exclude<GroupFilter, 'all'>;
  fresh?: string;
}

const isFilter = (value: unknown): value is Exclude<GroupFilter, 'all'> => typeof value === 'string' && value !== 'all' && (groupFilters as readonly string[]).includes(value);

export const Route = createFileRoute('/u/$slot/_console/groups/')({
  validateSearch: (search: Record<string, unknown>): GroupsSearch => ({
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    filter: isFilter(search.filter) ? search.filter : undefined,
    fresh: typeof search.fresh === 'string' && /^\w+$/.test(search.fresh) ? search.fresh : undefined,
  }),
  component: GroupsRoute,
});

function GroupsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { q, filter, fresh } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <GroupsPage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      crumbs={crumbsOf(slot, 'groups')}
      crumbsLabel={consoleMessages.crumbs}
      search={{ q: q ?? '', filter: filter ?? 'all', fresh }}
      onSearch={(next) => void navigate({ search: { q: next.q || undefined, filter: next.filter === 'all' ? undefined : next.filter, fresh: next.fresh }, replace: true })}
    />
  );
}
