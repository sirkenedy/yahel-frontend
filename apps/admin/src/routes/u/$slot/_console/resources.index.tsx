import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { validateRoomsSearch } from '../../../../features/resources/filters';
import { openables, ResourcesPage, sectionIds } from '../../../../features/resources/resources-page';
import type { Openable, ResourcesSearch } from '../../../../features/resources/resources-page';

const isTab = (value: unknown): value is NonNullable<ResourcesSearch['tab']> => typeof value === 'string' && value !== 'rooms' && (sectionIds as readonly string[]).includes(value);
const isOpenable = (value: unknown): value is Openable => typeof value === 'string' && (openables as readonly string[]).includes(value);

export const Route = createFileRoute('/u/$slot/_console/resources/')({
  validateSearch: (search: Record<string, unknown>): ResourcesSearch => ({
    ...validateRoomsSearch(search),
    tab: isTab(search.tab) ? search.tab : undefined,
    open: isOpenable(search.open) ? search.open : undefined,
  }),
  component: ResourcesRoute,
});

function ResourcesRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <ResourcesPage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      crumbs={crumbsOf(slot, 'resources')}
      crumbsLabel={consoleMessages.crumbs}
      search={search}
      onSearch={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
