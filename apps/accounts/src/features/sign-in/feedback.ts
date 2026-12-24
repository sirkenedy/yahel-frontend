import { isApiError } from '@yahel/api-client';
import { afterPasswordRows, commonRows, describeFailure, sentCodeRows, standingRows } from '../../flow/feedback';
import type { Feedback, FeedbackMap } from '../../flow/feedback';
import { signInMessages as m } from './messages';

/** What was being attempted, because the same answer means different things at different steps. */
export type FailureContext = 'password' | 'passkey' | 'passkey-second-step' | 'passkey-offer' | 'code' | 'email-code' | 'reset' | 'change-password' | 'other';
export type SignInField = 'password' | 'code';
/** What sign-in can offer after a failure. `retry` is the frame's own. */
export type SignInNext = 'retry' | 'reset-password' | 'sign-in-again' | 'resend' | 'support' | 'remove-account';
export type SignInFeedback = Feedback<SignInField, SignInNext>;
type Rows = FeedbackMap<SignInField, SignInNext>;

// A wrong password reads exactly like an unknown address, so the answer never says whether an account exists.
const wrongCredentials = { place: 'field', field: 'password', text: m.wrongCredentials } as const;
const wrongCode = { place: 'field', field: 'code', text: m.wrongCode } as const;
const passkeyFailed = { place: 'banner', tone: 'danger', text: m.passkeyFailed } as const;
const passkeyNotMade = { place: 'banner', tone: 'warning', text: m.passkeyNotMade } as const;
const secondStepPasskeyFailed = { place: 'banner', tone: 'danger', text: m.secondStepPasskeyFailed } as const;
const refusedPassword = { place: 'field', field: 'password', text: m.passwordRefused } as const;
// The password was right; this browser just has no room for another account until one is removed.
const tooManyAccounts = { place: 'banner', tone: 'warning', title: m.tooManyAccountsTitle, text: m.tooManyAccounts, next: 'remove-account' } as const;

// Sign-in alone says this: it has a step to confirm the address on.
const afterPassword = { ...afterPasswordRows, EMAIL_NOT_VERIFIED: { place: 'banner', tone: 'info', title: m.confirmEmailTitle, text: m.emailNotConfirmed } } as const satisfies Partial<Rows>;

const rows: Record<FailureContext, Rows> = {
  password: { ...commonRows, ...afterPassword, INVALID_CREDENTIALS: wrongCredentials, REFUSED: wrongCredentials, TOO_MANY_ACCOUNTS: tooManyAccounts },
  passkey: { ...commonRows, ...afterPassword, INVALID_CREDENTIALS: passkeyFailed, REFUSED: passkeyFailed, CLIENT_FAULT: passkeyFailed, TOO_MANY_ACCOUNTS: tooManyAccounts },
  // Making the passkey failed (or the server wants a fresh confirm first): the person can try again, or go on without one.
  'passkey-offer': { ...commonRows, FORBIDDEN: passkeyNotMade, REFUSED: passkeyNotMade, CLIENT_FAULT: passkeyNotMade, UNKNOWN: passkeyNotMade },
  'passkey-second-step': { ...commonRows, TOO_MANY_ACCOUNTS: tooManyAccounts, ...standingRows, MFA_INVALID: secondStepPasskeyFailed, INVALID_TOKEN: secondStepPasskeyFailed, REFUSED: secondStepPasskeyFailed, CLIENT_FAULT: secondStepPasskeyFailed, MFA_MAX_ATTEMPTS: { place: 'banner', tone: 'danger', title: m.codeDeadTitle, text: m.tooManyCodes, next: 'sign-in-again' } },
  code: {
    ...commonRows,
    TOO_MANY_ACCOUNTS: tooManyAccounts,
    ...standingRows,
    MFA_INVALID: wrongCode,
    INVALID_MFA_CODE: wrongCode,
    INVALID_TOKEN: wrongCode,
    REFUSED: wrongCode,
    MFA_MAX_ATTEMPTS: { place: 'banner', tone: 'danger', title: m.codeDeadTitle, text: m.tooManyCodes, next: 'sign-in-again' },
    TOKEN_MAX_ATTEMPTS: { place: 'banner', tone: 'danger', title: m.codeDeadTitle, text: m.tooManyCodes, next: 'sign-in-again' },
  },
  'email-code': { ...commonRows, ...sentCodeRows, TOO_MANY_ACCOUNTS: tooManyAccounts },
  // The token is checked here, not the old password: a refused one sends the person back to sign in (requests.ts, `refusedPasswordChange`).
  'change-password': { ...commonRows, ...standingRows, FORBIDDEN: afterPasswordRows.FORBIDDEN, TOO_MANY_ACCOUNTS: tooManyAccounts, VALIDATION_ERROR: { place: 'field', field: 'password', text: m.sameAsTemporary }, REFUSED: refusedPassword },
  reset: { ...commonRows, TOO_MANY_ACCOUNTS: tooManyAccounts, VALIDATION_ERROR: refusedPassword, REFUSED: refusedPassword },
  other: commonRows,
};

// The account has no passkey left (removed since sign-in began): trying again can't work, so it points only to another way.
const noPasskeyForSecondStep = { place: 'banner', tone: 'danger', text: m.secondStepNoPasskey } as const satisfies SignInFeedback;

/** Describes a failure of sign-in for the person, from the row of the feedback map that fits what was being attempted. */
export const describeSignInFailure = (error: unknown, context: FailureContext): SignInFeedback =>
  context === 'passkey-second-step' && isApiError(error) && error.code === 'PASSKEY_NOT_FOUND' ? noPasskeyForSecondStep : describeFailure(error, rows[context]);

/** A reset that failed because of the code, not the password: the person has to go back one step. `spent` when no further try will work. */
export const rejectedResetCode = (error: unknown): 'wrong' | 'spent' | null => (!isApiError(error) ? null : error.code === 'TOKEN_MAX_ATTEMPTS' ? 'spent' : error.code === 'INVALID_TOKEN' ? 'wrong' : null);

/**
 * The one-time token of a sign-in refused until a new password is chosen (`FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED`), or
 * `null`. Without one (an older server), the refusal's own row sends the person to reset their password instead.
 */
export const passwordChangeTokenOf = (error: unknown) => {
  if (!isApiError(error) || error.code !== 'FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED') return null;
  const token = error.details?.passwordChangeToken;
  return typeof token === 'string' && token ? token : null;
};

/** Why a new password could not be saved with the token, when that means signing in again. */
export const refusedPasswordChange = (error: unknown): 'change-expired' | 'temporary-expired' | null =>
  !isApiError(error) ? null : error.code === 'TEMPORARY_PASSWORD_EXPIRED' ? 'temporary-expired' : error.code === 'INVALID_TOKEN' ? 'change-expired' : null;

/** What a step tells that came from another step: the reason the person was sent back to it. */
export const carried = {
  'challenge-expired': { place: 'banner', tone: 'warning', title: m.challengeExpiredTitle, text: m.challengeExpired },
  'reset-done': { place: 'banner', tone: 'warning', title: m.resetDoneTitle, text: m.resetDoneSignInFailed },
  'email-confirmed': { place: 'banner', tone: 'success', title: m.emailConfirmedTitle, text: m.emailConfirmedSignIn },
  'change-expired': { place: 'banner', tone: 'warning', title: m.challengeExpiredTitle, text: m.changeExpired },
  'temporary-expired': { place: 'banner', tone: 'warning', title: m.temporaryExpiredTitle, text: m.temporaryExpired, next: 'reset-password' },
  wrong: { place: 'field', field: 'code', text: m.recoverCodeRejected },
  spent: { place: 'banner', tone: 'danger', title: m.codeDeadTitle, text: m.tooManyResetCodes, next: 'resend' },
} as const satisfies Record<string, SignInFeedback>;
