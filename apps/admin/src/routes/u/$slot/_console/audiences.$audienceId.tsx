import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { AudiencePage } from '../../../../features/audiences/audience-page';

export const Route = createFileRoute('/u/$slot/_console/audiences/$audienceId')({
  component: AudienceRoute,
});

function AudienceRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, audienceId } = Route.useParams();
  return <AudiencePage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} audienceId={audienceId} crumbs={crumbsOf(slot, 'audiences')} crumbsLabel={consoleMessages.crumbs} />;
}
