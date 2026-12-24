import { useMutation, useQuery } from '@tanstack/react-query';
import type { Profile } from '@yahel/api-client';
import type { ConfirmChange } from '@yahel/auth';
import { FlowWaiting } from '@yahel/ui';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import type { ScreenFacts } from '../../flow/step-frame';
import { confirmSessionFor, enterAccount } from './challenge-entry';
import type { ConfirmEntry, ConfirmEntryContext } from './challenge-entry';
import { ConfirmFlowProvider } from './confirm-flow';
import { ConfirmStates } from './confirm-states';
import { resumeStep, stepNamed } from './machine';
import type { ConfirmStep } from './machine';
import { confirmMessages as m } from './messages';
import { challengeEntryQuery } from './queries';
import type { ConfirmSearch } from './search';

type ReadyEntry = Extract<ConfirmEntry, { status: 'ready' }>;

export interface ChallengeScreensProps {
  context: ConfirmEntryContext;
  search: ConfirmSearch;
  change: ConfirmChange | null;
  profile: Profile | null;
  accountHome: string;
  cancelTo: string;
  helpHref: string | null;
  forgotPassword: (email: string) => void;
  navigate: (step: ConfirmStep, options?: { replace?: boolean }) => void;
  go: (address: string) => void;
  screens: ScreenFacts;
  children: ReactNode;
}

/**
 * Enters the challenge as the account it is for, then shows its step, or the whole-screen state that takes the steps'
 * place when it can't be answered here.
 */
export function ChallengeScreens(props: ChallengeScreensProps) {
  const entry = useQuery(challengeEntryQuery(props.context, props.search));
  if (entry.isPending) return <FlowWaiting title={m.loading}>{null}</FlowWaiting>;
  const known: ConfirmEntry = entry.data ?? { status: 'unavailable' };
  const account = known.status === 'ready' || known.status === 'signed-out' ? known.account : null;
  const signInHref = account ? `/signin?account=${account.handle}` : '/signin';
  if (known.status !== 'ready') return <ConfirmStates kind={known.status} accountHref={props.cancelTo} signInHref={signInHref} onRetry={() => void entry.refetch()} />;
  return <AsAccount {...props} entry={known} signInHref={signInHref} />;
}

/** A challenge known to be real: only now does this tab become the account it is for, as choosing it in sign-in does. */
function AsAccount(props: ChallengeScreensProps & { entry: ReadyEntry; signInHref: string }) {
  const { session } = props.context;
  const handle = props.search.account ?? '';
  const isAccount = useStore(session.store, (snapshot) => snapshot.handle === handle);
  const entering = useMutation({ mutationFn: () => enterAccount(session, handle, props.entry.account) });
  const { isIdle, mutate } = entering;
  // Entered once: StrictMode runs the effect twice in development before `isIdle` turns false, and each run would switch.
  const started = useRef(false);
  useEffect(() => {
    if (isAccount || !isIdle || started.current) return;
    started.current = true;
    mutate();
  }, [isAccount, isIdle, mutate]);

  if (isAccount) return <ReadyChallenge {...props} />;
  if (isIdle || entering.isPending) return <FlowWaiting title={m.loading}>{null}</FlowWaiting>;
  return <ConfirmStates kind="signed-out" accountHref={props.cancelTo} signInHref={props.signInHref} onRetry={() => undefined} />;
}

function ReadyChallenge({ context, entry, search, change, profile, accountHome, cancelTo, helpHref, forgotPassword, navigate, go, screens, children }: ChallengeScreensProps & { entry: ReadyEntry }) {
  const flow = confirmSessionFor(search.c ?? '', search.account ?? '', context.session);
  const state = useStore(flow.store);
  const asked = stepNamed(search.step);
  // A reload, a pasted address or Forward may name a step that can't be shown yet: the nearest one that can is.
  const step = resumeStep(asked, state, entry.facts);
  useEffect(() => {
    if (!state.expired && step !== asked) navigate(step, { replace: true });
  }, [state.expired, step, asked, navigate]);

  if (state.expired) return <ConfirmStates kind="expired" accountHref={cancelTo} signInHref="/signin" onRetry={() => undefined} />;
  if (step !== asked) return null;
  const email = entry.account?.email ?? null;
  return (
    <ConfirmFlowProvider
      step={step}
      flow={flow}
      facts={entry.facts}
      challenge={entry.challenge}
      account={entry.account}
      profile={profile}
      change={change}
      navigate={navigate}
      accountHome={accountHome}
      cancelTo={cancelTo}
      go={go}
      helpHref={helpHref}
      forgotPassword={email ? () => forgotPassword(email) : null}
      screens={screens}
    >
      {children}
    </ConfirmFlowProvider>
  );
}
