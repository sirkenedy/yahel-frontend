import { Outlet, createFileRoute } from '@tanstack/react-router';
import { ConfirmProvider } from '../../../features/account/security/confirm';
import { useSecurityAccount } from '../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security')({ component: SecurityArea });

/** Every Security and sign-in page shares one "Confirm it's you". */
function SecurityArea() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, person } = useSecurityAccount(session, slot);
  return (
    <ConfirmProvider api={api} account={account} person={person}>
      <Outlet />
    </ConfirmProvider>
  );
}
