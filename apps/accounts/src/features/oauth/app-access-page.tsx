import { useQuery } from '@tanstack/react-query';
import { currentAccountOf } from '@yahel/api-client';
import type { AccountDirectory, OAuthDecision, OAuthRequest, Profile } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { FlowButton, FlowState, FlowWaiting } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { accountsQuery } from '../../flow/accounts';
import { hasCode } from '../../flow/feedback';
import { StateScreen } from '../../flow/state-screen';
import { AppDetails } from './app-details';
import { describeAppAccessFailure } from './feedback';
import { appAccessMessages as m } from './messages';
import { appDecisionQuery, appRequestQuery } from './queries';
import { appFactsOf, consentScreenFor, exampleOf, languageName, monthOf, scopesHeld, scopesToAsk, scopesToSend, screenFor, sharedBasics } from './screen';
import { webAddressOf } from '../../flow/web-address';
import type { AppAccessScreen } from './screen';
import { BlockedScreen } from './screens/blocked-screen';
import { ConsentScreen } from './screens/consent-screen';
import { LeavingScreen } from './screens/leaving-screen';
import type { AccountFacts } from './screens/parts';
import { SignInScreen } from './screens/sign-in-screen';
import { UnverifiedScreen } from './screens/unverified-screen';
import { useAppAccess } from './use-app-access';

export interface AppAccessPageProps {
  session: Session;
  directory: AccountDirectory;
  requestId: string;
  /** The account's own settings, for the account in `slot`. */
  accountSettings: (slot: number) => string;
  /** Back to the chooser, to sign in to the app as another account. */
  chooseAnotherAccount: () => void;
}

const initialsOf = (profile: Profile) => [profile.firstName, profile.lastName].map((part) => part?.trim().charAt(0) ?? '').join('') || null;

/** Where an outside app's sign-in goes once the person is signed in: the decision picks the screen. */
export function AppAccessPage({ session, directory, requestId, accountSettings, chooseAnotherAccount }: AppAccessPageProps) {
  const { profile, handle, slot } = useStore(session.store);
  const request = useQuery(appRequestQuery(session.api, requestId));
  const decision = useQuery(appDecisionQuery(session.api, requestId, handle));
  const accounts = useQuery(accountsQuery(directory));
  const access = useAppAccess(session.api, requestId);

  const failure = request.error ?? decision.error;
  if (failure) {
    return <Unavailable error={failure} onRetry={() => void (request.error ? request.refetch() : decision.refetch())} />;
  }
  if (!request.data || !decision.data || !profile) return <Loading />;

  const account: AccountFacts = {
    email: profile.email,
    initials: initialsOf(profile),
    kind: profile.accountType === 'personal' ? 'person' : 'organisation',
    organisation: currentAccountOf(accounts.data ?? [], handle, slot)?.organisation ?? null,
    settingsUrl: accountSettings(slot ?? 0),
    chooseAnother: chooseAnotherAccount,
  };
  return <AppAccessScreens request={request.data} decision={decision.data} account={account} language={languageName(profile.locale)} access={access} />;
}

interface AppAccessScreensProps {
  request: OAuthRequest;
  decision: OAuthDecision;
  account: AccountFacts;
  language: string | null;
  access: ReturnType<typeof useAppAccess>;
}

function AppAccessScreens({ request, decision, account, language, access }: AppAccessScreensProps) {
  const first = screenFor(request, decision);
  const [screen, setScreen] = useState<AppAccessScreen>(first);
  const [ticked, setTicked] = useState<string[]>([]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const app = appFactsOf(request);
  const asked = scopesToAsk(request, decision);
  const basics = sharedBasics(request);
  const isBusy = access.leaving !== null;
  const { approve } = access;

  // Nothing to ask: one of our own apps, or one that already has all it asks for, is let in at once.
  useEffect(() => {
    if (first === 'approve') approve([]);
    // Started once, for the decision the page opened with; the request itself ignores a second start.
  }, [first]); // eslint-disable-line react-hooks/exhaustive-deps -- `approve` is a new function every render

  useEffect(() => {
    document.title = m.pageTitle(request.app.name);
  }, [request.app.name]);

  // Let in at once, but the server refused or did not answer: the spinner stops, and the person can try again or pick another account.
  if (first === 'approve' && !access.leaving && access.feedback?.place === 'banner') {
    return (
      <FlowState
        tone={access.feedback.tone}
        title={m.notSignedIn(app.name)}
        lede={access.feedback.text}
        actions={
          <>
            <FlowButton variant="primary" onPress={() => approve([])}>
              {m.tryAgain}
            </FlowButton>
            <FlowButton variant="quiet" onPress={account.chooseAnother}>
              {m.useAnotherAccount}
            </FlowButton>
          </>
        }
      />
    );
  }
  if (access.leaving || first === 'approve') return <LeavingScreen app={app} denied={access.leaving === 'deny'} />;

  const openDetails = () => setDetailsOpen(true);
  const details = (
    <AppDetails
      app={app}
      developer={request.app.developerEmail ?? null}
      website={webAddressOf(request.app.website)}
      since={monthOf(request.app.since)}
      isOpen={detailsOpen}
      onOpenChange={setDetailsOpen}
    />
  );

  switch (screen) {
    case 'blocked':
      return <BlockedScreen app={app} account={account} />;
    case 'unverified':
      return (
        <UnverifiedScreen
          app={app}
          account={account}
          developer={request.app.developerEmail ?? null}
          example={exampleOf(asked)}
          onUnsafe={() => setScreen(consentScreenFor(decision))}
          onSafety={access.deny}
          feedback={access.feedback}
          isBusy={isBusy}
        />
      );
    case 'sign-in':
      return (
        <>
          <SignInScreen app={app} account={account} shares={{ ...basics, language }} openDetails={openDetails} onCancel={access.deny} onContinue={() => approve([])} feedback={access.feedback} isBusy={isBusy} />
          {details}
        </>
      );
    default:
      return (
        <>
          <ConsentScreen
            app={app}
            account={account}
            asked={asked}
            held={screen === 'more-access' ? scopesHeld(request, decision).map((scope) => scope.description) : null}
            sharesBasics={basics.profile || basics.email}
            ticked={ticked}
            onTick={setTicked}
            openDetails={openDetails}
            onCancel={access.deny}
            onContinue={() => approve(scopesToSend(asked, ticked))}
            feedback={access.feedback}
            isBusy={isBusy}
          />
          {details}
        </>
      );
  }
}

function Loading() {
  return <FlowWaiting title={m.loading}>{null}</FlowWaiting>;
}

/** The request could not be read: an expired link, a lost connection, a fault. A whole-screen answer is the flow's own. */
function Unavailable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const feedback = describeAppAccessFailure(error);
  if (feedback.place === 'screen') return <StateScreen kind={feedback.screen} retryAt={feedback.retryAt} onRetry={onRetry} exits={{ signIn: '/signin' }} />;
  const expired = hasCode(error, 'OAUTH_REQUEST_EXPIRED');
  return (
    <FlowState
      tone={feedback.place === 'banner' ? feedback.tone : 'danger'}
      title={expired ? m.expiredTitle : feedback.place === 'banner' && feedback.title ? feedback.title : m.unavailableTitle}
      lede={expired ? m.expiredLede : feedback.text}
      actions={
        expired ? null : (
          <FlowButton variant="primary" onPress={onRetry}>
            {m.tryAgain}
          </FlowButton>
        )
      }
    />
  );
}
