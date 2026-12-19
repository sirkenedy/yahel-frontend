import { createFileRoute } from '@tanstack/react-router';
import { useStore } from 'zustand';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { accountKeyOf, linkedAppPath } from '../../../../features/account/linked-apps/linked-apps';
import { LinkedAppsPage } from '../../../../features/account/linked-apps/linked-apps-page';

export const Route = createFileRoute('/u/$slot/linked-apps/')({ component: LinkedAppsRoute });

function LinkedAppsRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { handle, profile } = useStore(session.store);
  return <LinkedAppsPage api={session.api} account={accountKeyOf(slot, handle)} locale={profile?.locale ?? null} appHref={(clientId) => linkedAppPath(slot, clientId)} pageTitle={accountAreaMessages.pageTitle} />;
}
