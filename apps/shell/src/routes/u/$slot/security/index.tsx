import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { SecurityPage } from '../../../../features/account/security/security-page';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/')({ component: SecurityRoute });

function SecurityRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return <SecurityPage key={account} api={api} account={account} slot={slot} locale={locale} pageTitle={accountAreaMessages.pageTitle} />;
}
