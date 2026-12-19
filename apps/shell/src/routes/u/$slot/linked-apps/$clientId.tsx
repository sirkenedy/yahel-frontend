import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { useStore } from 'zustand';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { accountKeyOf, isAppPage, linkedAppsPath } from '../../../../features/account/linked-apps/linked-apps';
import { LinkedAppPage } from '../../../../features/account/linked-apps/linked-app-page';

export const Route = createFileRoute('/u/$slot/linked-apps/$clientId')({ component: LinkedAppRoute });

function LinkedAppRoute() {
  const { session } = Route.useRouteContext();
  const { slot, clientId } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const { handle, profile } = useStore(session.store);
  return (
    <LinkedAppPage
      key={clientId}
      api={session.api}
      account={accountKeyOf(slot, handle)}
      locale={profile?.locale ?? null}
      clientId={clientId}
      listHref={linkedAppsPath(slot)}
      toList={() => isAppPage(router.state.location.pathname, slot, clientId) && void navigate({ href: linkedAppsPath(slot), replace: true })}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
