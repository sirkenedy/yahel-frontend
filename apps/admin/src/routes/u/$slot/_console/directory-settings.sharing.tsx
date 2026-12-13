import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { directorySettingsMessages } from '../../../../features/directory-settings/messages';
import { SharingPage } from '../../../../features/directory-settings/sharing-page';

export const Route = createFileRoute('/u/$slot/_console/directory-settings/sharing')({
  component: SharingRoute,
});

function SharingRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <SharingPage session={session} tenantId={workspace.tenantId} organisation={workspace.name} slot={slot} crumbs={[...crumbsOf(slot, 'dirsettings'), { label: directorySettingsMessages.sharing.title }]} crumbsLabel={consoleMessages.crumbs} />;
}
