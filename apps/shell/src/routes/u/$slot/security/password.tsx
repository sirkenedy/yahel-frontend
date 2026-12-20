import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { PasswordPage } from '../../../../features/account/security/password-page';
import { securityPath } from '../../../../features/account/security/security';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

// `after=not-me`: arrived from "No, secure my account".
export const Route = createFileRoute('/u/$slot/security/password')({
  validateSearch: (search: Record<string, unknown>): { after?: 'not-me' } => (search.after === 'not-me' ? { after: 'not-me' } : {}),
  component: PasswordRoute,
});

function PasswordRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { after } = Route.useSearch();
  const navigate = useNavigate();
  const { api, account, locale, person, firstName } = useSecurityAccount(session, slot);
  return (
    <PasswordPage
      key={account}
      api={api}
      account={account}
      locale={locale}
      person={person}
      firstName={firstName}
      backHref={securityPath(slot)}
      twoStepHref={securityPath(slot, 'two-step')}
      passkeysHref={securityPath(slot, 'passkeys')}
      afterNotMe={after === 'not-me'}
      go={(href) => void navigate({ href, replace: true })}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
