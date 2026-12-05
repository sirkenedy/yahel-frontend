import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { AudiencesPage } from '../../../../features/audiences/audiences-page';

export const Route = createFileRoute('/u/$slot/_console/audiences/')({
  component: AudiencesRoute,
});

function AudiencesRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <AudiencesPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'audiences')} crumbsLabel={consoleMessages.crumbs} />;
}
