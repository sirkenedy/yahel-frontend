import type { ConfirmPassed } from '@yahel/api-client';
import { say } from '../../flow/toasts';
import { useFlowRequest } from '../../flow/use-flow-request';
import { describeConfirmFailure, isSpentChallenge } from './feedback';
import type { ConfirmAttempt } from './feedback';
import type { ConfirmStep } from './machine';
import { confirmMessages as m } from './messages';
import type { ConfirmSession } from './challenge-entry';

export interface ConfirmRequestDeps {
  /** Counts the steps shown so far; see `useFlowRequest`. */
  visit: number;
  flow: ConfirmSession;
  navigate: (step: ConfirmStep, options?: { replace?: boolean }) => void;
}

/** One way of answering the challenge: a pass keeps only where the shell continues, a spent challenge ends the flow. */
function useAnswer<Input>({ visit, flow, navigate }: ConfirmRequestDeps, attempt: ConfirmAttempt, send: (input: Input) => Promise<ConfirmPassed | null>, scope: 'step' | 'flow' = 'step') {
  return useFlowRequest({
    visit,
    scope,
    describe: (error) => describeConfirmFailure(error, attempt),
    run: async (input: Input) => {
      const passed = await send(input);
      return passed ? passed.returnPath : ('cancelled' as const);
    },
    onDone: (outcome) => {
      if (outcome === 'cancelled') return;
      flow.store.dispatch({ type: 'verified', returnPath: outcome });
      navigate('verified', { replace: true });
    },
    onFailed: (error) => {
      if (isSpentChallenge(error)) flow.store.dispatch({ type: 'expired' });
    },
  });
}

/**
 * Every request "Confirm it's you" makes and where each outcome leads. An answer that passes keeps only the path the
 * shell continues at; one the server can no longer take (the challenge expired or was used) ends the flow.
 */
export function useConfirmRequests(deps: ConfirmRequestDeps) {
  const { visit, flow } = deps;
  const { id, security, store, checker } = flow;

  const password = useAnswer(deps, 'password', (value: string) => security.confirm.password(id, value));
  // From the press, so the device's prompt opens inside it; a closed prompt is not a failure.
  const passkey = useAnswer<void>(deps, 'passkey', () => checker.check(), 'flow');
  const authenticator = useAnswer(deps, 'code', (code: string) => security.confirm.totp(id, code));
  const textCode = useAnswer(deps, 'code', (code: string) => security.confirm.sms(id, code));
  const backupCode = useAnswer(deps, 'backup-code', (code: string) => security.confirm.backupCode(id, code));

  // The masked number is all that is kept of a send.
  const sendText = useFlowRequest({
    visit,
    describe: (error) => describeConfirmFailure(error, 'text'),
    run: async () => (await security.confirm.smsSend(id)).sentTo,
    onFailed: (error) => {
      if (isSpentChallenge(error)) store.dispatch({ type: 'expired' });
    },
  });
  const resendText = useFlowRequest({
    visit,
    describe: (error) => describeConfirmFailure(error, 'text'),
    run: async () => (await security.confirm.smsSend(id)).sentTo,
    onDone: () => say(m.newCodeSent),
  });

  return { password, passkey, authenticator, textCode, backupCode, sendText, resendText };
}

export type ConfirmRequests = ReturnType<typeof useConfirmRequests>;
