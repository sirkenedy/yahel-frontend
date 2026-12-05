import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { InspectGroupsPage } from '../../../../features/groups/inspect-groups-page';

export const Route = createFileRoute('/u/$slot/_console/groups/inspect')({
  validateSearch: (search: Record<string, unknown>): { group?: string } => ({
    group: typeof search.group === 'string' && /^\w+$/.test(search.group) ? search.group : undefined,
  }),
  component: InspectGroupsRoute,
});

function InspectGroupsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { group } = Route.useSearch();
  return <InspectGroupsPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'groups')} crumbsLabel={consoleMessages.crumbs} groupId={group} />;
}
