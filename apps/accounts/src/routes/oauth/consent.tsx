import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { AppAccessPage } from '../../features/oauth/app-access-page';
import { validateAppAccessSearch } from '../../features/oauth/route-guard';

export const Route = createFileRoute('/oauth/consent')({
  validateSearch: validateAppAccessSearch,
  // The decision is the signed-in account's: anyone else signs in first, for the same request.
  beforeLoad: ({ context, search }) => {
    if (!search.request) throw redirect({ to: '/signin', replace: true });
    if (context.session.store.getState().status !== 'signed-in') throw redirect({ to: '/signin', search: { for: 'oauth', request: search.request }, replace: true });
    return { requestId: search.request };
  },
  component: AppAccessRoute,
});

function AppAccessRoute() {
  const { session, capabilities, config, requestId, signIn } = Route.useRouteContext();
  const navigate = useNavigate();
  return (
    <AppAccessPage
      key={requestId}
      session={session}
      directory={capabilities.directory}
      requestId={requestId}
      accountSettings={config.accountSettings}
      chooseAnotherAccount={() => {
        signIn.dispatch({ type: 'another-account-wanted' });
        void navigate({ to: '/signin/choose', search: { for: 'oauth', request: requestId } });
      }}
    />
  );
}
