import { createFileRoute, retainSearchParams, useNavigate } from '@tanstack/react-router';
import { isConfirmChange } from '@yahel/auth';
import { useStore } from 'zustand';
import { AppFrame } from '../../features/chrome/app-frame';
import { ChallengeScreens } from '../../features/confirm/challenge-screens';
import { ConfirmStepScreen } from '../../features/confirm/confirm-step';
import { validateConfirmSearch } from '../../features/confirm/search';
import { PageRouteError } from '../../route-error';

// "Confirm it's you" for a change Yahel Account is about to make. One route with the step in its address (`?step=`):
// the app's first load carries the route and its search check, and nothing else of the flow.
export const Route = createFileRoute('/challenge')({
  validateSearch: validateConfirmSearch,
  search: { middlewares: [retainSearchParams(['c', 'account', 'do'])] },
  component: ChallengeLayout,
  errorComponent: PageRouteError,
});

const goTo = (address: string) => window.location.assign(address);

function ChallengeLayout() {
  const { session, queryClient, capabilities, passkeys, signIn, config } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const profile = useStore(session.store, (snapshot) => snapshot.profile);
  const slot = useStore(session.store, (snapshot) => snapshot.slot) ?? 0;

  return (
    <AppFrame links={{ home: '/signin', help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }}>
      <ChallengeScreens
        context={{ session, queryClient, capabilities, passkeys }}
        search={search}
        change={isConfirmChange(search.do) ? search.do : null}
        profile={profile}
        accountHome={config.accountSettings(slot)}
        cancelTo={config.afterSignIn(search.return, slot)}
        helpHref={capabilities.helpDesk ? '/signin/help' : config.helpUrl}
        forgotPassword={(email) => {
          signIn.dispatch({ type: 'account-chosen', email });
          void navigate({ to: '/signin/recover' });
        }}
        navigate={(step, options) => void navigate({ to: '/challenge', search: (previous) => ({ ...previous, step }), replace: options?.replace })}
        go={goTo}
        screens={{ account: profile?.email ?? null, exits: { signIn: '/signin', support: config.helpUrl }, serviceStatus: capabilities.serviceStatus }}
      >
        <ConfirmStepScreen />
      </ChallengeScreens>
    </AppFrame>
  );
}
