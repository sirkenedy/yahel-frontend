import type { Country } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@yahel/api-client';
import { browserRegion, deviceIconOf, devicesInOrder, displayNumber, firstTwoStep, groupedKey, internationalNumber, isNewDevice, isPasswordRefused, lastActiveOf, newPasswordProblems, phoneCountries, placeOf, reduceTwoStep, sixDigitsOf, stepNumberOf, strengthOf, wizardStepOf } from './security';
import type { TwoStepState } from './security';

describe('password strength preview', () => {
  it('rates by length alone, as the accounts app and Admin do: too weak under 8, fair to 11, good to 13, strong from 14', () => {
    expect(strengthOf('')).toBeNull();
    expect(strengthOf('Ab1!xyz')).toEqual({ label: 'tooWeak', score: 1 });
    expect(strengthOf('abcdefgh')).toEqual({ label: 'fair', score: 2 });
    expect(strengthOf('Ab1!efghijk')).toEqual({ label: 'fair', score: 2 });
    expect(strengthOf('abcdefghijkl')).toEqual({ label: 'good', score: 3 });
    expect(strengthOf('abcdefghijklm')).toEqual({ label: 'good', score: 3 });
    expect(strengthOf('abcdefghijklmn')).toEqual({ label: 'strong', score: 4 });
    expect(strengthOf('MangoRiverSunny')).toEqual({ label: 'strong', score: 4 });
    expect(strengthOf('sunny mango river 42')).toEqual({ label: 'strong', score: 4 });
  });

  it('holds a long password with the first name in it at good', () => {
    expect(strengthOf('Amara loves Lekki 94!', 'amara')).toEqual({ label: 'good', score: 3 });
    expect(strengthOf('sunny mango river 42', 'Amara')).toEqual({ label: 'strong', score: 4 });
  });

  it('finds a password too short or too long, and a repeat that does not match, before asking the server', () => {
    expect(newPasswordProblems('short', 'short')).toEqual({ password: 'short', repeat: null });
    expect(newPasswordProblems('x'.repeat(129), 'x'.repeat(129))).toEqual({ password: 'long', repeat: null });
    expect(newPasswordProblems('x'.repeat(128), 'x'.repeat(128))).toEqual({ password: null, repeat: null });
    expect(newPasswordProblems('long enough', 'long enoug')).toEqual({ password: null, repeat: 'mismatch' });
    expect(newPasswordProblems('long enough', 'long enough')).toEqual({ password: null, repeat: null });
  });

  it('takes only a 400 about the new password for the password rule', () => {
    expect(isPasswordRefused(new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Bad request', validationErrors: ['newPassword must be longer than or equal to 8 characters'] }))).toBe(true);
    expect(isPasswordRefused(new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Bad request', validationErrors: ['revokeOtherSessions must be a boolean value'] }))).toBe(false);
    expect(isPasswordRefused(new ApiError({ status: 400, code: 'BAD_REQUEST', message: 'Bad request' }))).toBe(false);
    expect(isPasswordRefused(new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'password' }))).toBe(false);
  });

  it('reads a six-digit code with spaces, and groups a key for typing', () => {
    expect(sixDigitsOf('123 456')).toBe('123456');
    expect(sixDigitsOf('12345')).toBeNull();
    expect(sixDigitsOf('12345a')).toBeNull();
    expect(groupedKey('YBHL4KQ7XM2P9TZR')).toBe('ybhl 4kq7 xm2p 9tzr');
  });
});

describe('the 2-Step Verification set-up', () => {
  const enrolment = { secret: 'JBSWY3DPEHPK3PXP', otpAuthUrl: 'otpauth://totp/Yahel:amara?secret=JBSWY3DPEHPK3PXP' };
  const run = (state: TwoStepState, ...events: Parameters<typeof reduceTwoStep>[1][]) => events.reduce(reduceTwoStep, state);

  it('opens on managing it when any second step is on, a passkey too, otherwise on why to turn it on', () => {
    expect(firstTwoStep(['totp', 'passkey'])).toEqual({ step: 'manage' });
    expect(firstTwoStep(['passkey'])).toEqual({ step: 'manage' });
    expect(firstTwoStep([])).toEqual({ step: 'intro' });
  });

  it('after a reload in the set-up, starts it again; on the backup codes, which can’t be shown again, says so', () => {
    expect(firstTwoStep([], 'check')).toEqual({ step: 'confirm' });
    expect(firstTwoStep(['passkey'], 'choose')).toEqual({ step: 'confirm' });
    expect(firstTwoStep(['totp'], 'codes')).toEqual({ step: 'manage', lostCodes: true });
    expect(firstTwoStep(['totp'], 'check')).toEqual({ step: 'manage' });
  });

  it('Back goes a step back while nothing is on; on the backup codes it holds them; Forward never skips a step', () => {
    const home = 'intro' as const;
    expect(run({ step: 'check', enrolment }, { type: 'go', step: 'choose', home })).toEqual({ step: 'choose' });
    expect(run({ step: 'check', enrolment }, { type: 'go', step: 'confirm', home })).toEqual({ step: 'confirm' });
    expect(run({ step: 'choose' }, { type: 'go', step: null, home: 'manage' })).toEqual({ step: 'manage' });
    const choose: TwoStepState = { step: 'choose' };
    expect(run(choose, { type: 'go', step: 'check', home })).toBe(choose);
    const codes: TwoStepState = { step: 'codes', codes: ['1'], saved: false, then: 'done' };
    expect(run(codes, { type: 'go', step: 'check', home })).toEqual({ ...codes, held: true });
    expect(wizardStepOf(codes)).toBe('codes');
    expect(wizardStepOf({ step: 'codes', codes: ['1'], saved: false, then: 'manage' })).toBeUndefined();
    expect(wizardStepOf({ step: 'done' })).toBeUndefined();
  });

  it('goes why → confirm it’s you → choose → check it works → save backup codes → on, numbering the four steps', () => {
    const states = [{ type: 'start' }, { type: 'confirmed' }, { type: 'enrolled', enrolment }, { type: 'verified', codes: ['1111 2222'] }] as const;
    let state: TwoStepState = { step: 'intro' };
    const numbers = [stepNumberOf(state)];
    for (const event of states) {
      state = reduceTwoStep(state, event);
      numbers.push(stepNumberOf(state));
    }
    expect(numbers).toEqual([null, 0, 1, 2, 3]);
    expect(state).toEqual({ step: 'codes', codes: ['1111 2222'], saved: false, then: 'done' });
  });

  it('finishes only once the codes are saved, and new codes from managing go back to managing', () => {
    const codes: TwoStepState = { step: 'codes', codes: ['1'], saved: false, then: 'done' };
    expect(reduceTwoStep(codes, { type: 'finish' })).toBe(codes);
    expect(run(codes, { type: 'saved', saved: true }, { type: 'finish' })).toEqual({ step: 'done' });
    const fresh = run({ step: 'manage' }, { type: 'regenerated', codes: ['2'] });
    expect(stepNumberOf(fresh)).toBeNull();
    expect(run(fresh, { type: 'saved', saved: true }, { type: 'finish' })).toEqual({ step: 'manage' });
  });

  it('goes back a step, and ignores what a step does not expect', () => {
    expect(run({ step: 'check', enrolment }, { type: 'back', home: 'intro' })).toEqual({ step: 'choose' });
    expect(run({ step: 'choose' }, { type: 'back', home: 'intro' })).toEqual({ step: 'intro' });
    expect(run({ step: 'intro' }, { type: 'verified', codes: [] })).toEqual({ step: 'intro' });
    expect(run({ step: 'manage' }, { type: 'turned-off', home: 'intro' })).toEqual({ step: 'intro' });
    expect(run({ step: 'manage' }, { type: 'turned-off', home: 'manage' })).toEqual({ step: 'manage' });
    expect(run({ step: 'manage' }, { type: 'start' })).toEqual({ step: 'confirm' });
  });
});

describe('the recovery phone’s countries', () => {
  const country = (isoCode: string, name: string, phonecode: string, zoneName: string) => ({ isoCode, name, flag: '', phonecode, currency: '', latitude: '0', longitude: '0', timezones: [{ zoneName, gmtOffset: 0, gmtOffsetName: 'UTC', abbreviation: 'UTC', tzName: zoneName }] }) as unknown as Country;
  const countries = [country('NG', 'Nigeria', '234', 'Africa/Lagos'), country('GH', 'Ghana', '233', 'Africa/Accra'), country('KE', 'Kenya', '254', 'Africa/Nairobi'), country('ZA', 'South Africa', '27', 'Africa/Johannesburg'), country('DE', 'Germany', '49', 'Europe/Berlin'), country('BR', 'Brazil', '55', 'America/Sao_Paulo'), country('JM', 'Jamaica', '+1-876', 'America/Jamaica')];

  it('lists the browser’s own region first, then A to Z, with no country put first for anyone else', () => {
    expect(phoneCountries(countries, 'en', 'DE').map((one) => one.iso)).toEqual(['DE', 'BR', 'GH', 'JM', 'KE', 'NG', 'ZA']);
    expect(phoneCountries(countries, 'en', null).map((one) => one.iso)).toEqual(['BR', 'DE', 'GH', 'JM', 'KE', 'NG', 'ZA']);
    expect(phoneCountries(countries, 'de', null).map((one) => one.name)).toContain('Deutschland');
    expect(phoneCountries(countries, 'en', null).find((one) => one.iso === 'JM')?.dial).toBe('+1-876');
  });

  it('finds the browser’s region from its time zone, else its language, and none when neither says', () => {
    expect(browserRegion(countries, { timeZone: 'America/Sao_Paulo', language: 'en-GB' })).toBe('BR');
    expect(browserRegion(countries, { timeZone: 'Etc/UTC', language: 'de-DE' })).toBe('DE');
    expect(browserRegion(countries, { timeZone: 'Etc/UTC', language: 'en' })).toBeNull();
  });

  it('writes the number as the backend takes it', () => {
    expect(internationalNumber('+44', '07700 900123')).toBe('+447700900123');
    expect(internationalNumber('+1-876', '555 0199')).toBe('+18765550199');
    expect(displayNumber('+44', '07700 900123')).toBe('+44 7700 900123');
  });
});

describe('devices', () => {
  const now = new Date('2026-12-19T09:00:00.000Z');
  const device = (clientId: string, overrides = {}) => ({ clientId, deviceName: clientId, os: 'macOS', firstSeenAt: '2026-01-01T00:00:00.000Z', lastSeenAt: '2026-12-01T00:00:00.000Z', lastKnownIp: null, lastKnownLocation: null, trusted: false, trustedUntil: null, current: false, ...overrides });

  it('asks about a device other than this one first seen in the last 28 days', () => {
    expect(isNewDevice(device('a', { firstSeenAt: '2026-12-12T00:00:00.000Z' }), now)).toBe(true);
    expect(isNewDevice(device('a', { firstSeenAt: '2026-12-12T00:00:00.000Z', current: true }), now)).toBe(false);
    expect(isNewDevice(device('a'), now)).toBe(false);
  });

  it('puts this device first, then the most recently used, and names the place', () => {
    const list = [device('old', { lastSeenAt: '2026-11-01T00:00:00.000Z' }), device('recent', { lastSeenAt: '2026-12-18T00:00:00.000Z' }), device('this', { current: true })];
    expect(devicesInOrder(list).map((one) => one.clientId)).toEqual(['this', 'recent', 'old']);
    expect(placeOf({ lastKnownLocation: { city: 'Abuja', country: 'NG' } }, 'en')).toBe('Abuja, Nigeria');
    expect(placeOf({ lastKnownLocation: { city: 'Lyon', country: 'France' } }, 'en')).toBe('Lyon, France');
    expect(placeOf({ lastKnownLocation: null })).toBeNull();
  });

  it('draws a computer for anything but a phone or tablet, and says when it was last used as board 34 does', () => {
    expect(deviceIconOf({ os: 'Windows 11' })).toBe('computer');
    expect(deviceIconOf({ os: 'iOS 18' })).toBe('phone');
    expect(lastActiveOf('2026-12-19T07:00:00.000Z', now, 'en-GB')).toBe('2 hours ago');
    expect(lastActiveOf('2026-12-12T07:00:00.000Z', now, 'en-GB')).toBe('12 Dec');
    expect(lastActiveOf('2025-12-12T07:00:00.000Z', now, 'en-GB')).toBe('12 Dec 2025');
  });
});
