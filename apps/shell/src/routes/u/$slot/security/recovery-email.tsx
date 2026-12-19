import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { RecoveryEmailPage } from '../../../../features/account/security/recovery-pages';
import { securityPath } from '../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/recovery-email')({ component: RecoveryEmailRoute });

function RecoveryEmailRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return <RecoveryEmailPage key={account} api={api} account={account} locale={locale} backHref={securityPath(slot)} pageTitle={accountAreaMessages.pageTitle} />;
}
