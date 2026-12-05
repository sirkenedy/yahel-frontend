import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { CreateGroupPage } from '../../../../features/groups/create-group-page';

export const Route = createFileRoute('/u/$slot/_console/groups/create')({
  component: CreateGroupRoute,
});

function CreateGroupRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <CreateGroupPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'groups')} crumbsLabel={consoleMessages.crumbs} />;
}
