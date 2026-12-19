import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { useStore } from 'zustand';
import { accountMessages } from '../../../features/account/messages';
import { isAppPage, linkedAppsPath } from '../../../features/linked-apps/linked-apps';
import { LinkedAppPage } from '../../../features/linked-apps/linked-app-page';

export const Route = createFileRoute('/account/linked-apps/$clientId')({ component: LinkedAppRoute });

function LinkedAppRoute() {
  const { session } = Route.useRouteContext();
  const { clientId } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const { handle, profile } = useStore(session.store);
  return (
    <LinkedAppPage
      key={clientId}
      api={session.api}
      handle={handle}
      locale={profile?.locale ?? null}
      clientId={clientId}
      listHref={linkedAppsPath}
      toList={() => isAppPage(router.state.location.pathname, clientId) && void navigate({ href: linkedAppsPath, replace: true })}
      pageTitle={accountMessages.pageTitle}
    />
  );
}
