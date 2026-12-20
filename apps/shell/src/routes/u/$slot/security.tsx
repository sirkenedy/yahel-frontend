import { Outlet, createFileRoute, useLocation } from '@tanstack/react-router';
import { ConfirmProvider } from '../../../features/account/security/confirm';
import { useSecurityAccount } from '../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security')({ component: SecurityArea });

/** Every Security and sign-in page shares one "Confirm it's you", one per account. */
function SecurityArea() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const place = useLocation({ select: (location) => location.href });
  const { api, account, person } = useSecurityAccount(session, slot);
  return (
    <ConfirmProvider key={account} api={api} account={account} person={person} place={place}>
      <Outlet />
    </ConfirmProvider>
  );
}
