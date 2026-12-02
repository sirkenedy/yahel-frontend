import { Outlet, createFileRoute } from '@tanstack/react-router';
import { useConsoleBilling } from '../../../features/console/billing';
import { ConsoleFrame } from '../../../features/console/console-frame';
import { SubscribePage } from '../../../features/console/subscribe-page';

export const Route = createFileRoute('/u/$slot/_console')({ component: ConsoleLayout });

function ConsoleLayout() {
  const { session, accountsApp, config, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { trial, subscriptionRequired } = useConsoleBilling(session, workspace.tenantId, `/u/${slot}/billing`);
  return (
    <ConsoleFrame session={session} accountsApp={accountsApp} links={config} workspace={workspace} slot={slot} trial={trial}>
      {subscriptionRequired ? <SubscribePage slot={slot} organisation={workspace.name} /> : <Outlet />}
    </ConsoleFrame>
  );
}
