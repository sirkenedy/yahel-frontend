import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../../features/account/area-messages';
import { DevicePage } from '../../../../../features/account/security/devices-pages';
import { devicePath, securityPath } from '../../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/devices/$clientId')({ component: DeviceRoute });

function DeviceRoute() {
  const { session } = Route.useRouteContext();
  const { slot, clientId } = Route.useParams();
  const navigate = useNavigate();
  const router = useRouter();
  const { api, account, locale } = useSecurityAccount(session, slot);
  // A sign-out that ends later moves only someone still on this device's page.
  const stillHere = () => router.state.location.pathname.replace(/\/$/, '') === devicePath(slot, clientId);
  return (
    <DevicePage
      key={clientId}
      api={api}
      account={account}
      locale={locale}
      clientId={clientId}
      listHref={securityPath(slot, 'devices')}
      toList={() => stillHere() && void navigate({ href: securityPath(slot, 'devices'), replace: true })}
      toPassword={() => void navigate({ href: `${securityPath(slot, 'password')}?after=not-me` })}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
