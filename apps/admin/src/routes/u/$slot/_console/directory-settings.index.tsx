import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { DirectorySettingsPage } from '../../../../features/directory-settings/overview-page';

export const Route = createFileRoute('/u/$slot/_console/directory-settings/')({
  component: DirectorySettingsRoute,
});

function DirectorySettingsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <DirectorySettingsPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={crumbsOf(slot, 'dirsettings')} crumbsLabel={consoleMessages.crumbs} />;
}
