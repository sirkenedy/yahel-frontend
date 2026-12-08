import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { ResourcePage } from '../../../../features/resources/resource-page';
import type { ResourceSearch } from '../../../../features/resources/resource-page';

const flag = (value: unknown) => (value === true || value === 'true' ? true : undefined);

export const Route = createFileRoute('/u/$slot/_console/resources/$resourceId')({
  validateSearch: (search: Record<string, unknown>): ResourceSearch => ({ fresh: flag(search.fresh), edit: flag(search.edit) }),
  component: ResourceRoute,
});

function ResourceRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, resourceId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ResourcePage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      resourceId={resourceId}
      crumbs={crumbsOf(slot, 'resources')}
      crumbsLabel={consoleMessages.crumbs}
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
