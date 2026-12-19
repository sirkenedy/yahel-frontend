import { createFileRoute } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { securityPath } from '../../../../features/account/security/security';
import { TwoStepPage } from '../../../../features/account/security/two-step-page';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/two-step')({ component: TwoStepRoute });

function TwoStepRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { api, account, person } = useSecurityAccount(session, slot);
  return <TwoStepPage key={account} api={api} account={account} person={person} backHref={securityPath(slot)} passkeysHref={securityPath(slot, 'passkeys')} pageTitle={accountAreaMessages.pageTitle} />;
}
