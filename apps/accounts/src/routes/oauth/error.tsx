import { createFileRoute } from '@tanstack/react-router';
import { InvalidRequest } from '../../features/oauth/invalid-request';
import { validateInvalidRequestSearch } from '../../features/oauth/route-guard';

export const Route = createFileRoute('/oauth/error')({
  validateSearch: validateInvalidRequestSearch,
  component: InvalidRequestRoute,
});

function InvalidRequestRoute() {
  const search = Route.useSearch();
  return <InvalidRequest error={search.error ?? null} clientId={search.client_id ?? null} redirectUri={search.redirect_uri ?? null} />;
}
