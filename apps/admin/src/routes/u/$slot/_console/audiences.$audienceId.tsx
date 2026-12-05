import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { consoleMessages } from '../../../../features/console/messages';
import { crumbsOf } from '../../../../features/console/nav-tree';
import { AudiencePage } from '../../../../features/audiences/audience-page';

export const Route = createFileRoute('/u/$slot/_console/audiences/$audienceId')({
  validateSearch: (search: Record<string, unknown>): { add?: true } => ({ add: search.add === true || search.add === 'true' ? true : undefined }),
  component: AudienceRoute,
});

function AudienceRoute() {
  const { session, workspace } = Route.useRouteContext();
  const { slot, audienceId } = Route.useParams();
  const { add } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <AudiencePage
      key={audienceId}
      session={session}
      tenantId={workspace.tenantId}
      organisation={workspace.name}
      slot={slot}
      audienceId={audienceId}
      adding={add}
      onAdded={() => void navigate({ search: {}, replace: true })}
      crumbs={crumbsOf(slot, 'audiences')}
      crumbsLabel={consoleMessages.crumbs}
    />
  );
}
