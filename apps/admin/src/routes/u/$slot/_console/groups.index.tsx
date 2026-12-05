import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { GroupsPage } from '../../../../features/groups/groups-page';

export const Route = createFileRoute('/u/$slot/_console/groups/')({
  component: GroupsRoute,
});

function GroupsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <GroupsPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'groups')} crumbsLabel={consoleMessages.crumbs} />;
}
