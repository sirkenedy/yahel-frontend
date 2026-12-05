import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { CreateAudiencePage } from '../../../../features/audiences/create-audience-page';

export const Route = createFileRoute('/u/$slot/_console/audiences/create')({
  component: CreateAudienceRoute,
});

function CreateAudienceRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <CreateAudiencePage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'audiences')} crumbsLabel={consoleMessages.crumbs} />;
}
