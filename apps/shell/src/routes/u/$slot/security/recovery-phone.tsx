import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { RecoveryPhonePage } from '../../../../features/account/security/recovery-pages';
import { securityPath } from '../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/recovery-phone')({ component: RecoveryPhoneRoute });

function RecoveryPhoneRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return <RecoveryPhonePage key={account} api={api} account={account} locale={locale} backHref={securityPath(slot)} pageTitle={accountAreaMessages.pageTitle} />;
}
