import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { accountAreaMessages } from '../../../../features/account/area-messages';
import { securityMessages } from '../../../../features/account/security/messages';
import { PasswordPage } from '../../../../features/account/security/password-page';
import { securityPath } from '../../../../features/account/security/security';
import { say } from '../../../../features/account/toasts';
import { useSecurityAccount } from '../../../../features/account/security/use-security-account';

// `after=not-me`: arrived from "No, secure my account", so 2-Step Verification is suggested next.
export const Route = createFileRoute('/u/$slot/security/password')({
  validateSearch: (search: Record<string, unknown>): { after?: 'not-me' } => (search.after === 'not-me' ? { after: 'not-me' } : {}),
  component: PasswordRoute,
});

function PasswordRoute() {
  const { session } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const { after } = Route.useSearch();
  const navigate = useNavigate();
  const { api, account, locale } = useSecurityAccount(session, slot);
  return (
    <PasswordPage
      api={api}
      account={account}
      locale={locale}
      backHref={securityPath(slot)}
      onChanged={(twoStepOn) => {
        const suggest = after === 'not-me' && !twoStepOn;
        if (suggest) say(securityMessages.device.turnOnNext);
        void navigate({ href: securityPath(slot, suggest ? 'two-step' : ''), replace: true });
      }}
      pageTitle={accountAreaMessages.pageTitle}
    />
  );
}
