import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { PasskeysPage } from '../../../../features/account/security/passkeys-page';
import { securityPath } from '../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/passkeys')({ component: PasskeysRoute });

function PasskeysRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, locale, person } = useSecurityAccount(session, slot);
  return <PasskeysPage key={account} api={api} account={account} locale={locale} person={person} backHref={securityPath(slot)} pageTitle={accountAreaMessages.pageTitle} />;
}
