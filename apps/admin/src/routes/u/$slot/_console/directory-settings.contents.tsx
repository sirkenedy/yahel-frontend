import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { directorySettingsMessages } from '../../../../features/directory-settings/messages';
import { validateScopeSearch } from '../../../../features/directory-settings/scope-search';
import { SwitchSettingPage } from '../../../../features/directory-settings/switch-setting-page';

export const Route = createFileRoute('/u/$slot/_console/directory-settings/contents')({
  validateSearch: validateScopeSearch,
  component: ContentsRoute,
});

function ContentsRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <SwitchSettingPage
      settingKey="contents"
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      crumbs={[...crumbsOf(slot, 'dirsettings'), { label: directorySettingsMessages.scoped.contents.title }]}
      crumbsLabel={consoleMessages.crumbs}
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
