import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { UnitsPage } from '../../../../features/units/units-page';

export const Route = createFileRoute('/u/$slot/_console/units')({
  component: UnitsRoute,
});

function UnitsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <UnitsPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'ous')} crumbsLabel={consoleMessages.crumbs} />;
}
