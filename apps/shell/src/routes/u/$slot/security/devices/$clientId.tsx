import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../../features/account/area-messages';
import { DevicePage } from '../../../../../features/account/security/devices-pages';
import { securityPath } from '../../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/devices/$clientId')({ component: DeviceRoute });

function DeviceRoute() {
  const { session } = Route.useRouteContext();
  const { slot, clientId } = Route.useParams();
  const navigate = useNavigate();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return (
    <DevicePage
      key={`${account} ${clientId}`}
      api={api}
      account={account}
      locale={locale}
      clientId={clientId}
      listHref={securityPath(slot, 'devices')}
      passwordHref={securityPath(slot, 'password')}
      passkeysHref={securityPath(slot, 'passkeys')}
      go={(href, replace) => navigate({ href, replace })}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
