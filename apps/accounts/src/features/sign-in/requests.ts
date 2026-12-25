import type { QueryClient } from '@tanstack/react-query';
import { currentAccountOf, isApiError, isWorkspaceAdmin, passkeyCheckOf } from '@yahel/api-client';
import type { AccountCapabilities, RecoveryMethod, RecoveryOption } from '@yahel/api-client';
import { createPasskeyChecker, forgetAccountData, passkeyOfferSnoozed, snoozePasskeyOffer } from '@yahel/auth';
import type { PasskeyClient, PasskeyEnvironment, PasskeyRegistrar, Session, SignInResult } from '@yahel/auth';
import { useState } from 'react';
import { accountsQuery } from '../../flow/accounts';
import { confirmAndSignIn, resendConfirmation, signInOrConfirm } from '../../flow/email-confirmation';
import { hasCode } from '../../flow/feedback';
import { useFlowRequest } from '../../flow/use-flow-request';
import { say } from '../../flow/toasts';
import { describeSignInFailure, passwordChangeTokenOf, refusedPasswordChange, rejectedResetCode } from './feedback';
import type { FailureContext } from './feedback';
import { signInMessages as m } from './messages';
import { hasPasskeyHere, isFamiliarDevice } from './passkey-offer';
import type { SignInStep } from './machine';
import type { SignInStore } from './store';

export interface SignInRequestDeps {
  /** Counts the steps shown so far; see `useFlowRequest`. */
  visit: number;
  session: Session;
  capabilities: AccountCapabilities;
  passkeys: PasskeyClient | null;
  store: SignInStore;
  queryClient: QueryClient;
  navigate: (step: SignInStep, options?: { replace?: boolean }) => void;
  /** The address bar shows this step, even while a navigation away from it is still loading. */
  isShown: (step: SignInStep) => boolean;
  /** Where to go at once when signed in, for someone sent here to sign in; `null` shows Done. */
  leave?: (() => void) | null;
  /** Sent by Admin: an account that is not an administrator goes back to the chooser instead of leaving. */
  adminOnly?: boolean;
  /** Hands a phone challenge sign-in answered with to the phone step, which signs in once it is met. */
  checkPhone: (email: string, challengeToken: string) => void;
  /** The destinations currently offered on the recover step, to record where a code went. */
  recoveryOptions: () => RecoveryOption[];
  /** The browser's passkey prompt, for a passkey as the second step. */
  passkeyEnvironment: PasskeyEnvironment;
  /** Makes a passkey for the account now signed in, for "Simplify your sign-in"; `null` where this browser can't. */
  registrar: PasskeyRegistrar | null;
}

type SignInOutcome = 'signed-in' | 'offer' | 'second-step' | 'phone-check' | 'change-password';

const isExpiredChallenge = (error: unknown) => isApiError(error) && error.code === 'INVALID_TOKEN';

const loadSecurityClient = () => import('@yahel/api-client/security');
// The steps whose sign-in can end on "Simplify your sign-in".
const offerFollows: ReadonlySet<SignInStep> = new Set(['password', 'confirm-email', 'code', 'new-password', 'change-password']);

/**
 * Fetches the offer check's code as a step that can lead to it opens, where this browser can make a passkey, so after
 * the sign-in only the check's two reads are waited for.
 */
export function preloadPasskeyOfferCheck(step: SignInStep, registrar: PasskeyRegistrar | null) {
  if (offerFollows.has(step) && registrar?.isSupported()) void loadSecurityClient().catch(() => undefined);
}

/**
 * Every request the sign-in flow makes and where each outcome leads. Nothing here renders; the provider
 * turns these into `actions` and `meta.requests`. A new flow gets its own file of this shape.
 */
export function useSignInRequests({ visit, session, capabilities, passkeys, store, queryClient, navigate, isShown, leave = null, adminOnly = false, checkPhone, recoveryOptions, passkeyEnvironment, registrar }: SignInRequestDeps) {
  const email = () => store.getState().email ?? '';
  const describe = (context: FailureContext) => (error: unknown) => describeSignInFailure(error, context);

  const accountsNow = () => queryClient.fetchQuery({ ...accountsQuery(capabilities.directory), staleTime: 0 });

  /**
   * For Admin, only an administrator leaves: anyone else, now signed in here too, is back on the chooser with
   * the reason beside their row. The list's entry decides; without one, Admin's own check does.
   */
  const leaveAsAdmin = async (go: () => void) => {
    const { handle, slot } = session.store.getState();
    const account = currentAccountOf(await accountsNow().catch(() => []), handle, slot);
    if (!account || isWorkspaceAdmin(account)) {
      go();
      return;
    }
    forgetAccountData(queryClient);
    store.dispatch({ type: 'not-admin', email: account.email });
    navigate('choose', { replace: true });
  };

  // A new account in this tab: nothing the last one's requests cached may be seen, and the chooser reads its list again.
  // Leaving loads another page, which takes the cache with it; clearing it first only starts requests that page abandons.
  const finish = () => {
    store.dispatch({ type: 'signed-in' });
    if (!leave) forgetAccountData(queryClient);
    if (leave && adminOnly) void leaveAsAdmin(leave);
    else if (leave) leave();
    else navigate('done', { replace: true });
  };

  // The challenge goes straight into the flow state; only the plain outcome is returned and kept.
  const settle = (result: SignInResult): SignInOutcome => {
    if (result.ok) return 'signed-in';
    // No session until the phone is checked: the challenge goes straight to the phone step, never into this flow's state.
    if (result.reason === 'phone-required') {
      checkPhone(email(), result.challengeToken);
      return 'phone-check';
    }
    store.dispatch({ type: 'second-step-required', challengeToken: result.challengeToken, methods: result.methods ?? ['totp'], backupCodes: result.backupCodes ?? true });
    return 'second-step';
  };
  /**
   * After a password, "Simplify your sign-in" first, where this browser can make a passkey, this device holds none of
   * the account's, "Not now" wasn't pressed here in the last 30 days, and 2-Step is on or the device is a familiar one
   * (owner's rule: a new device on an account without 2-Step is what a stolen password looks like). 2-Step on means this
   * sign-in was asked for a second step, or skipped it on a trusted device, which is familiar. Anything that can't be
   * read skips the offer.
   */
  const offersPasskey = async () => {
    const { handle } = session.store.getState();
    if (!registrar?.isSupported() || !handle || passkeyOfferSnoozed(handle)) return false;
    const { twoStepAsked } = store.getState();
    try {
      const { createSecurityClient } = await loadSecurityClient();
      const security = createSecurityClient(session.api);
      const [devices, passkeysOfAccount] = await Promise.all([security.devices.list(), security.passkeys.list()]);
      return (twoStepAsked || isFamiliarDevice(devices)) && !hasPasskeyHere(devices, passkeysOfAccount);
    } catch {
      return false;
    }
  };
  const orOffer = async (outcome: SignInOutcome): Promise<SignInOutcome> => (outcome === 'signed-in' && (await offersPasskey()) ? 'offer' : outcome);

  const afterSignIn = (outcome: SignInOutcome) => {
    if (outcome === 'offer') {
      store.dispatch({ type: 'signed-in' });
      store.dispatch({ type: 'passkey-offered' });
      navigate('passkey-offer', { replace: true });
    } else if (outcome === 'signed-in') finish();
    else if (outcome === 'second-step') navigate('code');
    else if (outcome === 'change-password') navigate('change-password');
  };

  /**
   * A sign-in that every other step has passed may still be refused until the account chooses a new password (an
   * administrator asked for one). The refusal carries a one-time token, which goes into the flow state and on to
   * the change-password step. Any other failure is the request's own.
   */
  const orChangePassword = (error: unknown, isCurrent: () => boolean): 'change-password' | 'left' => {
    const token = passwordChangeTokenOf(error);
    if (!token) throw error;
    if (!isCurrent()) return 'left';
    store.dispatch({ type: 'password-change-required', token });
    return 'change-password';
  };

  const password = useFlowRequest({
    visit,
    describe: describe('password'),
    run: async (value: string, { isCurrent }) => {
      let result;
      try {
        result = await signInOrConfirm(session, email(), value);
      } catch (error) {
        return orChangePassword(error, () => isCurrent() && isShown('password'));
      }
      if (result.ok || result.reason !== 'unconfirmed') return orOffer(settle(result));
      // The proof is held only for the confirm step, and only if the person is still where they asked for it:
      // not left, and not on the way somewhere else while that page loads.
      if (!isCurrent() || !isShown('password')) return 'left' as const;
      store.dispatch({ type: 'email-unconfirmed', password: value });
      return 'confirm-email' as const;
    },
    onDone: (outcome) => {
      if (outcome === 'confirm-email') navigate('confirm-email');
      else if (outcome !== 'left') afterSignIn(outcome);
    },
  });

  const confirmEmail = useFlowRequest({
    visit,
    describe: describe('email-code'),
    run: async (value: string) => {
      const result = await confirmAndSignIn(session, email(), value, store.getState().provenPassword, () => store.dispatch({ type: 'email-confirmed' }));
      return result.ok || result.reason !== 'sign-in-failed' ? orOffer(settle(result)) : ('sign-in-failed' as const);
    },
    onDone: (outcome) => (outcome === 'sign-in-failed' ? navigate('password', { replace: true }) : afterSignIn(outcome)),
  });

  const resendEmailCode = useFlowRequest({
    visit,
    describe: describe('other'),
    run: () => resendConfirmation(session, email(), store.getState().provenPassword),
    onDone: () => say(m.newCodeSent),
  });

  const passkey = useFlowRequest({
    visit,
    scope: 'flow',
    describe: describe('passkey'),
    run: async () => {
      const result = await (passkeys?.signIn(store.getState().email ?? undefined) ?? { status: 'cancelled' as const });
      if (result.status === 'phone-required') {
        checkPhone(email(), result.challengeToken);
        return 'phone-check' as const;
      }
      if (result.status !== 'signed-in') return 'cancelled' as const;
      await session.establish(result.tokens);
      return 'signed-in' as const;
    },
    onDone: (outcome) => {
      if (outcome === 'signed-in') finish();
    },
  });

  // Fails a second step whose challenge has run out: no code can work any more, so the person signs in again.
  const onSecondStepFailed = (error: unknown) => {
    if (!isExpiredChallenge(error)) return;
    store.dispatch({ type: 'challenge-expired' });
    navigate('password', { replace: true });
  };

  // A texted code goes with `method: 'sms'`; the app's code and a backup code go as they are.
  const code = useFlowRequest({
    visit,
    describe: describe('code'),
    run: ({ value, texted }: { value: string; texted: boolean }, { isCurrent }) => {
      const challengeToken = store.getState().challengeToken ?? '';
      return session.completeSecondStep(challengeToken, value, texted ? { method: 'sms' } : {}).then(
        () => orOffer('signed-in'),
        (error: unknown) => orChangePassword(error, () => isCurrent() && isShown('code')),
      );
    },
    onDone: (outcome) => {
      if (outcome !== 'left') afterSignIn(outcome);
    },
    onFailed: onSecondStepFailed,
  });

  // A passkey as the second step, begun and answered on the second step's own routes, so only this account's passkeys are offered.
  const [secondStepPasskey] = useState(() =>
    createPasskeyChecker(
      passkeyCheckOf(
        () => session.api.auth.mfaChallengePasskeyBegin({ challengeToken: store.getState().challengeToken ?? '' }),
        (body) => session.api.auth.mfaChallenge({ challengeToken: store.getState().challengeToken ?? '', passkeyChallengeToken: body.challengeToken, passkeyResponse: body.response }),
      ),
      passkeyEnvironment,
    ),
  );
  // The second step for which the server said the account has no passkey: offering the passkey again can't work.
  const [noPasskeyFor, setNoPasskeyFor] = useState<string | null>(null);
  const passkeyCode = useFlowRequest({
    visit,
    describe: describe('passkey-second-step'),
    run: async (_: void, { isCurrent }) => {
      let tokens;
      try {
        tokens = await secondStepPasskey.check();
      } catch (error) {
        return orChangePassword(error, () => isCurrent() && isShown('code'));
      }
      if (!tokens) return 'cancelled' as const;
      await session.establish(tokens);
      return 'signed-in' as const;
    },
    onDone: (outcome) => {
      if (outcome === 'signed-in' || outcome === 'change-password') afterSignIn(outcome);
    },
    onFailed: (error) => {
      if (hasCode(error, 'PASSKEY_NOT_FOUND')) setNoPasskeyFor(store.getState().challengeToken);
      onSecondStepFailed(error);
    },
  });

  const textCode = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async () => {
      if (!capabilities.textCodes) throw new Error('Text codes are not offered');
      return (await capabilities.textCodes.send(store.getState().challengeToken ?? '')).destination;
    },
  });

  const sendResetCode = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async (method: RecoveryMethod) => {
      await capabilities.recovery.send(email(), method);
      store.dispatch({ type: 'reset-code-sent', method, destination: recoveryOptions().find((option) => option.method === method)?.destination ?? '' });
    },
    onDone: () => navigate('recover-code'),
  });

  const resendResetCode = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async () => {
      await capabilities.recovery.send(email(), store.getState().recovery?.method ?? 'email');
      return 'sent' as const;
    },
    onDone: () => say(m.newCodeSent),
  });

  const newPassword = useFlowRequest({
    visit,
    describe: describe('reset'),
    run: async (value: string) => {
      await session.api.auth.resetPassword({ email: email(), token: store.getState().resetCode ?? '', password: value });
      // From here the reset is final and the code is spent, whatever happens to the sign-in that follows.
      store.dispatch({ type: 'password-reset' });
      try {
        return await orOffer(settle(await session.signIn(email(), value)));
      } catch {
        return 'sign-in-failed' as const;
      }
    },
    onDone: (outcome) => (outcome === 'sign-in-failed' ? navigate('password', { replace: true }) : afterSignIn(outcome)),
    onFailed: (error) => {
      const rejected = rejectedResetCode(error);
      if (!rejected) return;
      store.dispatch({ type: 'reset-code-rejected', spent: rejected === 'spent' });
      navigate('recover-code', { replace: true });
    },
  });

  // The token proves the old password (and any second step); the new one signs in as a password sign-in does.
  const changePassword = useFlowRequest({
    visit,
    describe: describe('change-password'),
    run: async (value: string) => {
      const tokens = await session.api.auth.completePasswordChange({ passwordChangeToken: store.getState().passwordChangeToken ?? '', newPassword: value });
      await session.establish(tokens);
      return orOffer('signed-in');
    },
    onDone: afterSignIn,
    onFailed: (error) => {
      // A spent or expired token, or a temporary password that ran out, can't be retried here.
      const why = refusedPasswordChange(error);
      if (!why) return;
      store.dispatch({ type: 'password-change-refused', why });
      navigate('password', { replace: true });
    },
  });

  const help = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async (contact: string) => {
      if (!capabilities.helpDesk) throw new Error('Account help is not offered');
      await capabilities.helpDesk.request({ contact });
    },
    onDone: () => {
      store.dispatch({ type: 'help-requested' });
      navigate('help-sent');
    },
  });

  // A signed-in account opens without a password. One that turns out to be signed out after all asks for it.
  const switchAccount = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async (handle: string) => {
      const account = (await accountsNow()).find((known) => known.handle === handle);
      if (!account) return { to: 'gone' as const };
      if (!account.signedIn || !(await session.switchTo(account.slot, account.handle))) return { to: 'password' as const, email: account.email };
      if (!leave) forgetAccountData(queryClient);
      return { to: 'done' as const, email: account.email };
    },
    onDone: (outcome) => {
      if (outcome.to === 'gone') return;
      if (outcome.to === 'password') {
        store.dispatch({ type: 'account-chosen', email: outcome.email });
        navigate('password');
        return;
      }
      store.dispatch({ type: 'account-chosen', email: outcome.email });
      store.dispatch({ type: 'signed-in' });
      if (leave) {
        leave();
        return;
      }
      say(m.switchedTo(outcome.email));
      navigate('done');
    },
  });

  const removeAccount = useFlowRequest({
    visit,
    describe: describe('other'),
    run: async ({ handle, email: address }: { handle: string; email: string }) => {
      await session.removeAccount(handle);
      const left = await accountsNow().catch(() => []);
      return { address, left: left.length };
    },
    onDone: ({ address, left }) => {
      say(m.removed(address));
      if (left > 0) return;
      store.dispatch({ type: 'removing', on: false });
      navigate('email', { replace: true });
    },
  });

  /** "Continue" on the offer: the device's prompt opens from the press, the passkey is saved, then on as without one. */
  const createPasskey = useFlowRequest({
    visit,
    scope: 'flow',
    describe: describe('passkey-offer'),
    run: async () => {
      const profile = session.store.getState().profile;
      if (!registrar || !profile) return 'skipped' as const;
      const made = await registrar.create({ address: profile.email, name: profile.displayName?.trim() || profile.email });
      if (made.status !== 'created') return made.status;
      await registrar.save(made);
      return 'saved' as const;
    },
    onDone: (outcome) => {
      if (outcome === 'cancelled' || outcome === 'unprepared') return;
      if (outcome === 'saved') say(m.passkeySaved);
      finish();
    },
  });

  /** "Not now": not offered again on this browser for this account for 30 days. */
  const declinePasskey = () => {
    const { handle } = session.store.getState();
    if (handle) snoozePasskeyOffer(handle);
    finish();
  };

  return { password, confirmEmail, resendEmailCode, passkey, code, passkeyCode, noPasskeyFor, prepareSecondStepPasskey: () => secondStepPasskey.prepare(), createPasskey, declinePasskey, textCode, sendResetCode, resendResetCode, newPassword, changePassword, help, switchAccount, removeAccount };
}

export type SignInRequests = ReturnType<typeof useSignInRequests>;
