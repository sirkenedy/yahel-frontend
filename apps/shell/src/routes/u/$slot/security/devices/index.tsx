import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../../features/account/area-messages';
import { DevicesPage } from '../../../../../features/account/security/devices-pages';
import { devicePath, securityPath } from '../../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/devices/')({ component: DevicesRoute });

function DevicesRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return <DevicesPage key={account} api={api} account={account} locale={locale} backHref={securityPath(slot)} deviceHref={(clientId) => devicePath(slot, clientId)} pageTitle={accountAreaMessages.pageTitle} />;
}
