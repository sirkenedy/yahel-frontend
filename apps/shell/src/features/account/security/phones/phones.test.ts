import type { SecuritySummary, TwoStepPhone } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { sentCodeOf } from '../recovery/email-code-dialog';
import { addedWhen, isEmailAddress, isLastStep, phoneNumberProblem, readyFromOf } from '../security';

const phone = (id: string, usable: boolean): TwoStepPhone => ({ id, phone: '***0142', first: id === 'a', addedAt: '2026-12-01T10:00:00.000Z', usableAt: '2026-12-02T10:00:00.000Z', usable });
const twoStep = (on: boolean, methods: SecuritySummary['twoStep']['methods'], phones: TwoStepPhone[]): Pick<SecuritySummary, 'twoStep'> => ({ twoStep: { on, methods, phones, backupCodesLeft: 0, onSince: null } });

describe('a phone number before it is sent', () => {
  it('needs a country', () => expect(phoneNumberProblem(undefined, '803 555 0142')).toBe('country'));
  it('takes digits with spaces, brackets and dashes', () => {
    expect(phoneNumberProblem('+234', '0803 555 0142')).toBeNull();
    expect(phoneNumberProblem('+44', '(07700) 900-123')).toBeNull();
  });
  it('refuses letters, too few digits and too many', () => {
    expect(phoneNumberProblem('+234', '803 abc 0142')).toBe('number');
    expect(phoneNumberProblem('+234', '80')).toBe('number');
    expect(phoneNumberProblem('+1', '1234567890123456')).toBe('number');
    expect(phoneNumberProblem('+234', '')).toBe('number');
  });
});

describe('when a 2-Step phone is ready and a recovery phone was added', () => {
  it('says the day and time', () => expect(readyFromOf('2026-12-21T10:00:00.000Z', 'en-GB')).toMatch(/^21 Dec(,| at)? \d{1,2}:00/));
  it('says "just now" in the first minute, then how long ago, then the day', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    expect(addedWhen('2026-12-23T11:59:30.000Z', now, 'en')).toBeNull();
    expect(addedWhen('2026-12-23T11:55:00.000Z', now, 'en')).toBe('5 minutes ago');
    expect(addedWhen('2026-12-12T09:00:00.000Z', now, 'en-GB')).toBe('12 Dec');
  });
});

describe('removing a 2-Step phone', () => {
  it('turns 2-Step Verification off when it is the only ready second step', () => {
    const only = phone('a', true);
    expect(isLastStep(twoStep(true, ['sms'], [only, phone('b', false)]), only)).toBe(true);
  });
  it('leaves it on with another step, another ready phone, or while it is off', () => {
    const first = phone('a', true);
    expect(isLastStep(twoStep(true, ['sms', 'passkey'], [first]), first)).toBe(false);
    expect(isLastStep(twoStep(true, ['sms'], [first, phone('b', true)]), first)).toBe(false);
    expect(isLastStep(twoStep(false, ['sms'], [first]), first)).toBe(false);
    expect(isLastStep(twoStep(true, ['sms'], [first, phone('b', false)]), phone('b', false))).toBe(false);
  });
});

describe('the recovery email', () => {
  it('needs a whole address', () => {
    expect(isEmailAddress(' amara.o@mail.example ')).toBe(true);
    expect(isEmailAddress('amara.o@mail')).toBe(false);
    expect(isEmailAddress('amara.o')).toBe(false);
  });
  it('keeps the address a code went to, and when another may be sent', () => {
    expect(sentCodeOf('amara.o@mail.example', { message: 'Code sent.', sentTo: 'a***@mail.example', resendInSeconds: 30, sendsLeft: 4 }, 1_000)).toEqual({ email: 'amara.o@mail.example', sentTo: 'a***@mail.example', resendAt: 31_000, sendsLeft: 4 });
  });
});
