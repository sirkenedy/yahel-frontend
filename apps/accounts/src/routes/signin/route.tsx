import { useQuery } from '@tanstack/react-query';
import { Outlet, createFileRoute, retainSearchParams, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { isApiError } from '@yahel/api-client';
import { useState } from 'react';
import type { Feedback } from '../../flow/feedback';
import { AppFrame } from '../../features/chrome/app-frame';
import { useAccountMenu } from '../../features/chrome/use-account-menu';
import { PageRouteError } from '../../route-error';
import { stepOfPath, stepPath } from '../../features/sign-in/machine';
import { dropProof, loadSignInFacts, validateSignInSearch } from '../../features/sign-in/route-guard';
import { takePhoneChallenge } from '../../features/admin/route-guard';
import { SignInFlowProvider } from '../../features/sign-in/sign-in-flow';
import { describeSignInFailure } from '../../features/sign-in/feedback';
import { signInMessages as m } from '../../features/sign-in/messages';
import { oauthRequestQuery } from '../../features/sign-in/queries';

const isOAuthExpired = (error: unknown) => isApiError(error) && error.code === 'OAUTH_REQUEST_EXPIRED';
const oauthExpired: Feedback = { place: 'banner', tone: 'danger', text: m.oauthExpired };

export const Route = createFileRoute('/signin')({
  validateSearch: validateSignInSearch,
  // Asked for an administrator account, or by an app, every step of this sign-in is.
  search: { middlewares: [retainSearchParams(['for', 'request'])] },
  beforeLoad: async ({ context }) => ({ facts: await loadSignInFacts(context) }),
  // A proof stored as sign-in was left must not outlive it.
  onLeave: ({ context }) => dropProof(context.signIn),
  component: SignInLayout,
  errorComponent: PageRouteError,
});

function SignInLayout() {
  const { session, capabilities, passkeys, signIn, admin, config } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const step = stepOfPath(useLocation({ select: (location) => location.pathname })) ?? 'email';
  const entry = step === 'choose' || step === 'email';
  const oauthRequest = search.for === 'oauth' ? search.request : undefined;
  const oauthApp = useQuery(oauthRequestQuery(session.api, oauthRequest));
  const [leaveFailure, setLeaveFailure] = useState<Feedback | null>(null);
  // The app's sign-in is approved as the account now signed in, and the server names where to go: the app, with its code.
  const approveAndLeave = (requestId: string) => {
    setLeaveFailure(null);
    session.api.oauth.approve(requestId).then(
      ({ redirectTo }) => window.location.assign(redirectTo),
      (error: unknown) => setLeaveFailure(isOAuthExpired(error) ? oauthExpired : describeSignInFailure(error, 'other')),
    );
  };
  const toStep = (to: Parameters<typeof stepPath>[0], options?: { replace?: boolean }) => void navigate({ to: stepPath(to), replace: options?.replace });
  const menu = useAccountMenu({
    session,
    directory: capabilities.directory,
    manageUrl: config.accountSettings,
    privacyUrl: config.privacyUrl,
    termsUrl: config.termsUrl,
    go: {
      signIn: (email) => {
        signIn.dispatch(email ? { type: 'account-chosen', email } : { type: 'another-account-wanted' });
        toStep(email ? 'password' : 'email');
      },
      done: () => toStep('done'),
      chooser: () => {
        signIn.dispatch({ type: 'signed-out' });
        toStep('choose', { replace: true });
      },
    },
  });

  return (
    <AppFrame links={{ home: '/signin', signUp: entry ? config.signUpUrl : null, help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }} menu={step === 'done' ? menu : null}>
      <SignInFlowProvider
        step={step}
        session={session}
        capabilities={capabilities}
        passkeys={passkeys}
        store={signIn}
        navigate={toStep}
        isShown={(to) => stepOfPath(router.latestLocation.pathname) === to}
        // The app opens as the account just signed in to: its slot is in the address.
        leave={() => (oauthRequest ? approveAndLeave(oauthRequest) : window.location.assign(config.afterSignIn(search.return, session.store.getState().slot ?? 0)))}
        // Sent here by the app (or another allowed address): it goes straight back once signed in, with no Done to press.
        returning={search.return !== undefined || oauthRequest !== undefined}
        // Sent by Admin: only an administrator account goes back to it; anyone else stays on the chooser.
        adminOnly={search.for === 'admin'}
        continueTo={oauthApp.data?.app.name ?? null}
        leaveFeedback={isOAuthExpired(oauthApp.error) ? oauthExpired : leaveFailure}
        // An administrator whose phone is still unverified is signed in by the phone check, in Admin's first steps.
        checkPhone={(email, challengeToken) => {
          takePhoneChallenge(admin, email, challengeToken);
          void navigate({ to: '/admin/phone' });
        }}
        links={{ signUp: config.signUpUrl, help: config.helpUrl }}
      >
        <Outlet />
      </SignInFlowProvider>
    </AppFrame>
  );
}
