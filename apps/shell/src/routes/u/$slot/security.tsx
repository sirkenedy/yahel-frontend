import { Outlet, createFileRoute, useLocation, useNavigate } from '@tanstack/react-router';
import '@yahel/ui/account-security.css';
import { useCallback } from 'react';
import { ConfirmProvider } from '../../../features/account/security/confirm';
import { confirmReturnOf } from '../../../features/account/security/confirm-return';
import { SecurityProvider, useSecurity } from '../../../features/account/security/context';

export const Route = createFileRoute('/u/$slot/security')({
  // The way back from "Confirm it's you" in the accounts app: read once, then taken out of the address.
  validateSearch: confirmReturnOf,
  component: SecurityArea,
});

/** Every Security and sign-in page shares the account of the slot and one "Confirm it's you". */
function SecurityArea() {
  const { session, accountsApp } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return (
    <SecurityProvider session={session} accountsApp={accountsApp} slot={slot}>
      <Confirm />
    </SecurityProvider>
  );
}

function Confirm() {
  const { account } = useSecurity();
  const returned = Route.useSearch();
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const clearReturn = useCallback(() => void navigate({ href: pathname, replace: true }), [navigate, pathname]);
  return (
    <ConfirmProvider key={account} pathname={pathname} returned={returned} clearReturn={clearReturn} leave={(href) => window.location.assign(href)}>
      <Outlet />
    </ConfirmProvider>
  );
}
