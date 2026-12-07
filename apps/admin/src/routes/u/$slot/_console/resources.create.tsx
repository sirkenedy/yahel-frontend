import { createFileRoute } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { CreateResourcePage } from '../../../../features/resources/create-resource-page';

export const Route = createFileRoute('/u/$slot/_console/resources/create')({
  validateSearch: (search: Record<string, unknown>): { b?: string } => ({ b: typeof search.b === 'string' && /^[\w-]+$/.test(search.b) ? search.b : undefined }),
  component: CreateResourceRoute,
});

function CreateResourceRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { b } = Route.useSearch();
  return <CreateResourcePage session={session} tenantId={workspace.tenantId} slot={slot} crumbs={crumbsOf(slot, 'resources')} crumbsLabel={consoleMessages.crumbs} building={b} />;
}
