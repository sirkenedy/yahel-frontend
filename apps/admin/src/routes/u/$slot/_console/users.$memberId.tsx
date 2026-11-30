import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { UserPage } from '../../../../features/users/user-page';
import type { UserTab } from '../../../../features/users/user-page';

export const Route = createFileRoute('/u/$slot/_console/users/$memberId')({
  validateSearch: (search: Record<string, unknown>): { tab?: Exclude<UserTab, 'overview'> } => ({
    tab: search.tab === 'security' || search.tab === 'activity' ? search.tab : undefined,
  }),
  component: User,
});

function User() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, memberId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <UserPage
      session={session}
      tenantId={workspace.tenantId}
      memberId={memberId}
      slot={slot}
      crumbs={crumbsOf(slot, 'users')}
      crumbsLabel={consoleMessages.crumbs}
      organisation={workspace.name}
      tab={tab ?? 'overview'}
      onTab={(next) => void navigate({ search: { tab: next === 'overview' ? undefined : next }, replace: true })}
    />
  );
}
