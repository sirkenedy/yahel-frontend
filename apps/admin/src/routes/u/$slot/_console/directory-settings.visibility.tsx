import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { directorySettingsMessages } from '../../../../features/directory-settings/messages';
import { validateUnitSearch } from '../../../../features/directory-settings/scope-search';
import { VisibilityPage } from '../../../../features/directory-settings/visibility-page';

export const Route = createFileRoute('/u/$slot/_console/directory-settings/visibility')({
  validateSearch: validateUnitSearch,
  component: VisibilityRoute,
});

function VisibilityRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <VisibilityPage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      crumbs={[...crumbsOf(slot, 'dirsettings'), { label: directorySettingsMessages.scoped.visibility.title }]}
      crumbsLabel={consoleMessages.crumbs}
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
