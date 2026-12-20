import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { securityPath } from '../../../../features/account/security/security';
import { TwoStepPage } from '../../../../features/account/security/two-step-page';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

export const Route = createFileRoute('/u/$slot/security/two-step')({
  // The page reads the set-up's step; the route only carries it, so the feature stays out of the first load.
  validateSearch: (search: Record<string, unknown>): { step?: string } => (typeof search.step === 'string' ? { step: search.step } : {}),
  component: TwoStepRoute,
});

function TwoStepRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { step } = Route.useSearch();
  const navigate = useNavigate();
  const { api, account, person } = useSecurityAccount(session, slot);
  return (
    <TwoStepPage
      key={account}
      api={api}
      account={account}
      person={person}
      backHref={securityPath(slot)}
      passkeysHref={securityPath(slot, 'passkeys')}
      step={step}
      onStep={(next, replace) => void navigate({ href: `${securityPath(slot, 'two-step')}${next ? `?step=${next}` : ''}`, replace })}
      onLeave={() => void navigate({ href: securityPath(slot), replace: true })}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
