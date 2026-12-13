import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { GuestsPage } from '../../../../features/users/guests-page';
import { statusFilters } from '../../../../features/users/people';
import type { StatusFilter } from '../../../../features/users/people';

interface GuestsSearch {
  q?: string;
  status?: StatusFilter;
  sort?: 'desc';
}

const isFilter = (value: unknown): value is StatusFilter => typeof value === 'string' && (statusFilters as readonly string[]).includes(value);

export const Route = createFileRoute('/u/$slot/_console/guests/')({
  validateSearch: (search: Record<string, unknown>): GuestsSearch => ({
    q: typeof search.q === 'string' && search.q ? search.q : undefined,
    status: isFilter(search.status) && search.status !== 'all' ? search.status : undefined,
    sort: search.sort === 'desc' ? 'desc' : undefined,
  }),
  component: Guests,
});

function Guests() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { q, status, sort } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <GuestsPage
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      crumbs={crumbsOf(slot, 'guests')}
      crumbsLabel={consoleMessages.crumbs}
      search={{ q: q ?? '', status: status ?? 'all', sort: sort === 'desc' ? 'descending' : 'ascending' }}
      onSearch={(next) => void navigate({ search: { q: next.q || undefined, status: next.status === 'all' ? undefined : next.status, sort: next.sort === 'descending' ? 'desc' : undefined }, replace: true })}
    />
  );
}
