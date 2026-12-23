import { ApiError } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { describeConfirmFailure, isSpentChallenge } from './feedback';
import { confirmMessages as m } from './messages';

const refused = (status: number, code: string) => new ApiError({ status, code, message: 'x' });

describe('confirm feedback', () => {
  it('tells a wrong answer at its field', () => {
    expect(describeConfirmFailure(refused(401, 'INVALID_CREDENTIALS'), 'password')).toEqual({ place: 'field', field: 'password', text: m.wrongPassword });
    expect(describeConfirmFailure(refused(401, 'MFA_INVALID'), 'code')).toEqual({ place: 'field', field: 'code', text: m.wrongCode });
    expect(describeConfirmFailure(refused(401, 'MFA_INVALID'), 'backup-code')).toEqual({ place: 'field', field: 'code', text: m.wrongBackupCode });
  });

  it('makes too many tries a wait, and a phone not ready a warning', () => {
    expect(describeConfirmFailure(refused(429, 'TOO_MANY_REQUESTS'), 'password')).toMatchObject({ place: 'banner', tone: 'warning' });
    expect(describeConfirmFailure(refused(409, 'TWO_STEP_PHONE_NOT_READY'), 'text')).toMatchObject({ place: 'banner', text: m.phoneNotReady });
  });

  it('knows a spent challenge', () => {
    expect(isSpentChallenge(refused(400, 'CONFIRM_CHALLENGE_INVALID'))).toBe(true);
    expect(isSpentChallenge(refused(401, 'MFA_INVALID'))).toBe(false);
  });

  it('words every change the shell can name', () => {
    expect(m.aboutTo('passkey-add')).toBe('You’re about to create a passkey in your Yahel Account. First, confirm it’s you.');
    expect(m.takingYouBack(null)).toBe('Taking you back to your Yahel Account so you can finish your change.');
  });
});
