import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { GroupPage } from '../../../../features/groups/group-page';
import type { GroupTab } from '../../../../features/groups/group-page';

export const Route = createFileRoute('/u/$slot/_console/groups/$groupId')({
  validateSearch: (search: Record<string, unknown>): { tab?: Exclude<GroupTab, 'overview'> } => ({
    tab: search.tab === 'members' || search.tab === 'access' ? search.tab : undefined,
  }),
  component: GroupRoute,
});

function GroupRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, groupId } = Route.useParams();
  const { tab } = Route.useSearch();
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
      tab={tab ?? 'overview'}
      onTab={(next) => void navigate({ search: { tab: next === 'overview' ? undefined : next }, replace: true })}
    />
  );
}
