import { commonRows, describeFailure, hasCode } from '../../flow/feedback';
import type { Feedback, FeedbackMap } from '../../flow/feedback';
import { confirmMessages as m } from './messages';

/** What was being answered, because the same refusal means different things for each. */
export type ConfirmAttempt = 'password' | 'passkey' | 'code' | 'backup-code' | 'text' | 'other';
export type ConfirmField = 'password' | 'code';
export type ConfirmNext = 'retry';
export type ConfirmFeedback = Feedback<ConfirmField, ConfirmNext>;
type Rows = FeedbackMap<ConfirmField, ConfirmNext>;

const wrongCode = { place: 'field', field: 'code', text: m.wrongCode } as const;
const passkeyFailed = { place: 'banner', tone: 'danger', text: m.passkeyFailed } as const;

// A wrong answer stays at its field; too many in a row is a wait (`TOO_MANY_REQUESTS`, from `commonRows`).
const rows: Record<ConfirmAttempt, Rows> = {
  password: { ...commonRows, INVALID_CREDENTIALS: { place: 'field', field: 'password', text: m.wrongPassword }, FORBIDDEN: { place: 'banner', tone: 'warning', text: m.noPassword } },
  passkey: { ...commonRows, INVALID_CREDENTIALS: passkeyFailed, REFUSED: passkeyFailed, PASSKEY_NOT_FOUND: passkeyFailed, CLIENT_FAULT: passkeyFailed },
  code: { ...commonRows, MFA_INVALID: wrongCode, INVALID_MFA_CODE: wrongCode },
  'backup-code': { ...commonRows, MFA_INVALID: { place: 'field', field: 'code', text: m.wrongBackupCode } },
  // The one answer of its own a send can give is 409 `TWO_STEP_PHONE_NOT_READY`, which the map knows by no other name.
  text: { ...commonRows, UNKNOWN: { place: 'banner', tone: 'warning', text: m.phoneNotReady } },
  other: commonRows,
};

/** Describes a failure of "Confirm it's you" for the person, from the row that fits what was being answered. */
export const describeConfirmFailure = (error: unknown, attempt: ConfirmAttempt): ConfirmFeedback => describeFailure(error, rows[attempt]);

/** The challenge is unknown, expired, used or another account's: no answer can pass it any more. */
export const isSpentChallenge = (error: unknown) => hasCode(error, 'CONFIRM_CHALLENGE_INVALID');
