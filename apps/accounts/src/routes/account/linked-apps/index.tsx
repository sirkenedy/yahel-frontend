import { createFileRoute } from '@tanstack/react-router';
import { useStore } from 'zustand';
import { accountMessages } from '../../../features/account/messages';
import { linkedAppPath } from '../../../features/linked-apps/linked-apps';
import { LinkedAppsPage } from '../../../features/linked-apps/linked-apps-page';

export const Route = createFileRoute('/account/linked-apps/')({ component: LinkedAppsRoute });

function LinkedAppsRoute() {
  const { session } = Route.useRouteContext();
  const { handle, profile } = useStore(session.store);
  return <LinkedAppsPage api={session.api} handle={handle} locale={profile?.locale ?? null} appHref={linkedAppPath} pageTitle={accountMessages.pageTitle} />;
}
