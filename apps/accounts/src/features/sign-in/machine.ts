import type { RecoveryMethod, SecondStep } from '@yahel/api-client';

export const signInSteps = ['choose', 'email', 'password', 'passkey', 'code', 'change-password', 'confirm-email', 'recover', 'recover-code', 'new-password', 'help', 'help-sent', 'passkey-offer', 'done'] as const;
export type SignInStep = (typeof signInSteps)[number];

/**
 * Everything the flow remembers between steps. It lives in memory only: a reload clears it, and nothing
 * here is ever written to the address bar or to web storage. Passwords and second-step codes go from the
 * field that collected them straight into the request, and the request keeps no copy (see
 * `flow/use-flow-request.ts`). Three short-lived secrets must outlive a step, and each is dropped the
 * moment it has been used: the challenge token, the reset code, and `provenPassword` (below).
 */
export interface SignInState {
  email: string | null;
  /** The email came from the account chooser, so Back from the password returns there. */
  fromChooser: boolean;
  /** Proof that the password was right, needed to submit the second-step code. */
  challengeToken: string | null;
  /** The second steps the account has set up, and whether backup codes are left, as sign-in answered. */
  secondSteps: { methods: SecondStep[]; backupCodes: boolean } | null;
  /**
   * This sign-in was asked for a second step, so 2-Step is in effect for the account (the server asks only then). Kept
   * past the second step and a forced password change, until the sign-in ends, for "Simplify your sign-in".
   */
  twoStepAsked: boolean;
  /** The person asked for the passkey prompt in this page session. */
  passkeyStarted: boolean;
  /** Where the reset code was sent. */
  recovery: { method: RecoveryMethod; destination: string } | null;
  /** The reset code, held until the new password is chosen: the backend checks both together. */
  resetCode: string | null;
  resetCodeRejected: boolean;
  /** The rejected code can never work again: only a new one will do. */
  resetCodeSpent: boolean;
  helpRequested: boolean;
  /**
   * The password this visit proved (sign-in answered that it matches and that the address is still to be
   * confirmed). It is what allows an emailed code to be submitted at all, and what finishes signing in once
   * the code is accepted. Held only while the confirm step is on screen; never handed to a step.
   */
  provenPassword: string | null;
  /**
   * The one-time token a sign-in answered with when the account must choose a new password first (an administrator
   * asked for one). Held only until the new password is saved, or the token is refused.
   */
  passwordChangeToken: string | null;
  /** Why the person has been brought back to the password step, when it was not their own doing. */
  passwordPrompt: 'challenge-expired' | 'reset-done' | 'email-confirmed' | 'change-expired' | 'temporary-expired' | null;
  /** The chooser is in "Remove an account" mode. */
  removing: boolean;
  /** Asked for an administrator account (Admin sent the person here): the address of the one just refused. */
  notAdmin: string | null;
  /**
   * Signed in with a password on a device with no passkey of the account, where 2-Step is on or the device is a familiar
   * one: "Simplify your sign-in" is offered first.
   */
  passkeyOffer: boolean;
}

export const initialSignInState: SignInState = {
  email: null,
  fromChooser: false,
  challengeToken: null,
  secondSteps: null,
  twoStepAsked: false,
  passkeyStarted: false,
  recovery: null,
  resetCode: null,
  resetCodeRejected: false,
  resetCodeSpent: false,
  helpRequested: false,
  provenPassword: null,
  passwordChangeToken: null,
  passwordPrompt: null,
  removing: false,
  notAdmin: null,
  passkeyOffer: false,
};

export type SignInEvent =
  | { type: 'account-chosen'; email: string }
  | { type: 'email-entered'; email: string }
  | { type: 'another-account-wanted' }
  | { type: 'second-step-required'; challengeToken: string; methods: SecondStep[]; backupCodes: boolean }
  | { type: 'challenge-expired' }
  | { type: 'password-change-required'; token: string }
  | { type: 'password-change-refused'; why: 'change-expired' | 'temporary-expired' }
  | { type: 'email-unconfirmed'; password: string }
  | { type: 'email-confirmed' }
  | { type: 'proof-dropped' }
  | { type: 'passkey-started' }
  | { type: 'password-reset' }
  | { type: 'reset-code-sent'; method: RecoveryMethod; destination: string }
  | { type: 'reset-code-entered'; code: string }
  | { type: 'reset-code-rejected'; spent?: boolean }
  | { type: 'help-requested' }
  | { type: 'signed-in' }
  | { type: 'passkey-offered' }
  | { type: 'signed-out' }
  | { type: 'removing'; on: boolean }
  | { type: 'not-admin'; email: string };

export function reduce(state: SignInState, event: SignInEvent): SignInState {
  switch (event.type) {
    case 'account-chosen':
      return { ...initialSignInState, email: event.email, fromChooser: true };
    case 'email-entered':
      return { ...initialSignInState, email: event.email };
    case 'another-account-wanted':
    case 'signed-out':
      return initialSignInState;
    case 'second-step-required':
      return { ...state, challengeToken: event.challengeToken, secondSteps: { methods: event.methods, backupCodes: event.backupCodes }, twoStepAsked: true, passwordPrompt: null };
    case 'challenge-expired':
      return { ...state, challengeToken: null, secondSteps: null, passwordPrompt: 'challenge-expired' };
    case 'password-change-required':
      // The second step, if any, is spent by now: only the new password remains.
      return { ...state, challengeToken: null, secondSteps: null, passwordChangeToken: event.token, passwordPrompt: null };
    case 'password-change-refused':
      return { ...state, passwordChangeToken: null, passwordPrompt: event.why };
    case 'email-unconfirmed':
      return { ...state, provenPassword: event.password, passwordPrompt: null };
    case 'email-confirmed':
      // Final, whatever happens to the sign-in that follows: if that fails, the password step says the email is confirmed.
      return { ...state, provenPassword: null, passwordPrompt: 'email-confirmed' };
    case 'proof-dropped':
      return state.provenPassword === null ? state : { ...state, provenPassword: null };
    case 'password-reset':
      // The code is spent and the reset cannot be repeated: only signing in remains.
      return { ...state, recovery: null, resetCode: null, resetCodeRejected: false, resetCodeSpent: false, provenPassword: null, passwordPrompt: 'reset-done' };
    case 'passkey-started':
      return { ...state, passkeyStarted: true };
    case 'reset-code-sent':
      return { ...state, recovery: { method: event.method, destination: event.destination }, resetCode: null, resetCodeRejected: false, resetCodeSpent: false };
    case 'reset-code-entered':
      return { ...state, resetCode: event.code, resetCodeRejected: false, resetCodeSpent: false };
    case 'reset-code-rejected':
      return { ...state, resetCode: null, resetCodeRejected: true, resetCodeSpent: event.spent ?? false };
    case 'help-requested':
      return { ...state, helpRequested: true };
    case 'signed-in':
      // Keep only who signed in; every credential-like value is dropped the moment it has been used.
      return { ...initialSignInState, email: state.email };
    case 'passkey-offered':
      return { ...state, passkeyOffer: true };
    case 'removing':
      return { ...state, removing: event.on };
    case 'not-admin':
      // Back on the chooser, nothing of the refused sign-in is kept but whose it was.
      return { ...initialSignInState, notAdmin: event.email };
  }
}

/** What is true outside the flow's own state when a step is about to be shown. */
export interface SignInFacts {
  signedIn: boolean;
  /** How many accounts this browser remembers; `null` when the list could not be read, so the chooser says so. */
  knownAccounts: number | null;
  passkeysOffered: boolean;
  helpOffered: boolean;
}

const entryStep = (facts: SignInFacts): SignInStep => (facts.knownAccounts === 0 ? 'email' : 'choose');

/**
 * The step that can honestly be shown when `step` is asked for: `step` itself if everything it depends
 * on is present, otherwise the nearest earlier step. This is what makes a reload, a pasted address or
 * the Forward button land somewhere that works.
 */
export function resumeStep(step: SignInStep, state: SignInState, facts: SignInFacts): SignInStep {
  const entry = entryStep(facts);
  // Being signed in opens Done, and closes nothing: another account can always be added (multi-account, F-89).
  switch (step) {
    case 'done':
      return facts.signedIn ? 'done' : entry;
    case 'passkey-offer':
      return facts.signedIn && state.passkeyOffer ? 'passkey-offer' : resumeStep('done', state, facts);
    case 'choose':
      return entry;
    case 'email':
      return 'email';
    case 'password':
    case 'recover':
      return state.email ? step : entry;
    case 'passkey':
      return facts.passkeysOffered && state.passkeyStarted ? 'passkey' : entry;
    case 'code':
      return state.email && state.challengeToken ? 'code' : resumeStep('password', state, facts);
    case 'change-password':
      return state.email && state.passwordChangeToken ? 'change-password' : resumeStep('password', state, facts);
    case 'confirm-email':
      // Only while the password proven in this visit is held: without it no code may be submitted (decisions F-50).
      return state.email && state.provenPassword ? 'confirm-email' : resumeStep('password', state, facts);
    case 'recover-code':
      return state.email && state.recovery ? 'recover-code' : resumeStep('recover', state, facts);
    case 'new-password':
      return state.email && state.recovery && state.resetCode ? 'new-password' : resumeStep('recover-code', state, facts);
    case 'help':
      return facts.helpOffered ? 'help' : entry;
    case 'help-sent':
      return state.helpRequested ? 'help-sent' : resumeStep('help', state, facts);
  }
}

/** Where the step's Back link leads, or `null` when there is nowhere earlier to go. */
export function backOf(step: SignInStep, state: SignInState, facts: SignInFacts): SignInStep | null {
  switch (step) {
    case 'choose':
    case 'done':
    case 'help-sent':
    case 'passkey-offer':
      return null;
    case 'email':
      return facts.knownAccounts === 0 ? null : 'choose';
    case 'password':
    case 'passkey':
      return state.fromChooser ? 'choose' : 'email';
    case 'code':
    case 'change-password':
    case 'confirm-email':
    case 'recover':
      return 'password';
    case 'recover-code':
      return 'recover';
    case 'new-password':
      return 'recover-code';
    case 'help':
      return state.email ? 'recover' : 'email';
  }
}

export const stepPath = <Step extends SignInStep>(step: Step) => `/signin/${step}` as const;

export const stepOfPath = (pathname: string): SignInStep | null => signInSteps.find((step) => pathname.replace(/\/$/, '') === stepPath(step)) ?? null;

/** Whether moving between two steps goes deeper into the flow or back out of it, for the transition. */
export const directionOf = (from: SignInStep, to: SignInStep) => (signInSteps.indexOf(to) < signInSteps.indexOf(from) ? 'back' : 'forward');
