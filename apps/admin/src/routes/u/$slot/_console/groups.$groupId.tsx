import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { GroupPage } from '../../../../features/groups/group-page';
import type { GroupSearch } from '../../../../features/groups/group-page';

export const Route = createFileRoute('/u/$slot/_console/groups/$groupId')({
  validateSearch: (search: Record<string, unknown>): GroupSearch => ({
    tab: search.tab === 'members' || search.tab === 'access' ? search.tab : undefined,
    dialog: search.dialog === 'add' || search.dialog === 'upload' ? search.dialog : undefined,
    edit: search.edit === true || search.edit === 'true' ? true : undefined,
  }),
  component: GroupRoute,
});

function GroupRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, groupId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <GroupPage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      groupId={groupId}
      crumbs={crumbsOf(slot, 'groups')}
      crumbsLabel={consoleMessages.crumbs}
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
