import { useQuery } from '@tanstack/react-query';
import { Outlet, createFileRoute, retainSearchParams, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { isApiError } from '@yahel/api-client';
import type { Feedback } from '../../flow/feedback';
import { useFlowRequest } from '../../flow/use-flow-request';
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
import { accountPathOf } from '../../features/account/route-guard';
import { followAppAddress } from '../../features/oauth/redirect';
import { useAppIntro } from '../../features/oauth/use-app-intro';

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
  // Sent by the account area: once signed in, back to the page of it that was asked for.
  const accountPage = search.for === 'account' ? accountPathOf(search.return) : null;
  const oauthApp = useQuery(oauthRequestQuery(session.api, oauthRequest));
  const appIntro = useAppIntro(oauthApp.data);
  // One of our own apps is approved as the account now signed in, and the server names where to go: the app, with its code.
  // A second press while it runs is ignored. The address is followed only with a web scheme (rulebook 4.3; F-138).
  const approval = useFlowRequest({
    visit: 0,
    scope: 'flow',
    describe: (error) => (isOAuthExpired(error) ? oauthExpired : describeSignInFailure(error, 'other')),
    run: async (requestId: string) => followAppAddress((await session.api.oauth.approve(requestId)).redirectTo),
  });
  // Only an app known to be one of ours skips consent. Any other, or one whose request is still loading or could not be
  // read, goes to the consent screens, which read the request themselves and decide as the account now signed in.
  const leaveForApp = (requestId: string) =>
    oauthApp.data?.app.firstParty === true ? void approval.start(requestId) : void navigate({ to: '/oauth/consent', search: { request: requestId } });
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
    <AppFrame links={{ home: '/signin', signUp: entry && !oauthRequest ? config.signUpUrl : null, help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }} menu={step === 'done' ? menu : null}>
      <SignInFlowProvider
        step={step}
        session={session}
        capabilities={capabilities}
        passkeys={passkeys}
        store={signIn}
        navigate={toStep}
        isShown={(to) => stepOfPath(router.latestLocation.pathname) === to}
        // The app opens as the account just signed in to: its slot is in the address.
        leave={() => (oauthRequest ? leaveForApp(oauthRequest) : accountPage ? router.history.replace(accountPage) : window.location.assign(config.afterSignIn(search.return, session.store.getState().slot ?? 0)))}
        // Sent here by the app (or another allowed address): it goes straight back once signed in, with no Done to press.
        returning={search.return !== undefined || oauthRequest !== undefined || accountPage !== null}
        // Sent by Admin: only an administrator account goes back to it; anyone else stays on the chooser.
        adminOnly={search.for === 'admin'}
        continueTo={oauthApp.data?.app.name ?? null}
        forApp={appIntro}
        leaveFeedback={isOAuthExpired(oauthApp.error) ? oauthExpired : approval.feedback}
        // An administrator whose phone is still unverified is signed in by the phone check, in Admin's first steps.
        checkPhone={(email, challengeToken) => {
          takePhoneChallenge(admin, email, challengeToken);
          void navigate({ to: '/admin/phone' });
        }}
        links={{ signUp: config.signUpUrl, help: config.helpUrl }}
      >
        <Outlet />
      </SignInFlowProvider>
      {appIntro?.details}
    </AppFrame>
  );
}
