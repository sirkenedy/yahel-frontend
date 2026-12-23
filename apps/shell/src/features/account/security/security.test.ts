import type { Country } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@yahel/api-client';
import type { AccountDevice } from '@yahel/api-client';
import { browserRegion, deviceFamilies, deviceIconOf, devicesInOrder, displayNumber, groupedKey, internationalNumber, isPasswordRefused, lastActiveOf, newPasswordProblems, phoneCountries, placeOf, sixDigitsOf, strengthOf } from './security';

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
  const device = (clientId: string, overrides: Partial<AccountDevice> = {}): AccountDevice => ({
    clientId,
    deviceName: clientId,
    os: 'macOS',
    kind: 'computer',
    firstSeenAt: '2026-01-01T00:00:00.000Z',
    lastSeenAt: '2026-12-01T00:00:00.000Z',
    lastKnownIp: null,
    lastKnownLocation: null,
    trusted: false,
    trustedUntil: null,
    current: false,
    recognisedAt: null,
    inactive: false,
    needsCheck: false,
    sessions: [],
    recentEvents: [],
    ...overrides,
  });

  it('groups devices by the kind the overview names, counting sessions and whether one needs checking', () => {
    const session = { sessionId: 's', current: false, app: null, browser: 'Safari', os: null, location: null, signedInAt: '2026-12-01T00:00:00.000Z', lastActiveAt: null };
    const rows = deviceFamilies([
      { devices: [device('mac'), device('pc', { os: 'Windows 11', needsCheck: true })] },
      { devices: [device('iphone', { kind: 'phone', os: 'iOS 18', sessions: [session, session] }), device('iphone-2', { kind: 'phone', os: 'iOS 17' }), device('galaxy', { kind: 'phone', os: 'Android 13' })] },
    ]);
    expect(rows.map((row) => [row.family, row.devices.length, row.sessionCount, row.needsCheck])).toEqual([
      ['mac', 1, 1, false],
      ['windows', 1, 1, true],
      ['iphone', 2, 3, false],
      ['android', 1, 1, false],
    ]);
  });

  it('puts this device first, then the most recently used, and names the place', () => {
    const list = [device('old', { lastSeenAt: '2026-11-01T00:00:00.000Z' }), device('recent', { lastSeenAt: '2026-12-18T00:00:00.000Z' }), device('this', { current: true })];
    expect(devicesInOrder(list).map((one) => one.clientId)).toEqual(['this', 'recent', 'old']);
    expect(placeOf({ lastKnownLocation: { city: 'Abuja', country: 'NG' } }, 'en')).toBe('Abuja, Nigeria');
    expect(placeOf({ lastKnownLocation: { city: 'Lyon', country: 'France' } }, 'en')).toBe('Lyon, France');
    expect(placeOf({ lastKnownLocation: null })).toBeNull();
  });

  it('draws a computer for anything but a phone or tablet, and says when it was last used as board 34 does', () => {
    expect(deviceIconOf({ kind: 'computer' })).toBe('computer');
    expect(deviceIconOf({ kind: 'tablet' })).toBe('phone');
    expect(lastActiveOf('2026-12-19T07:00:00.000Z', now, 'en-GB')).toBe('2 hours ago');
    expect(lastActiveOf('2026-12-12T07:00:00.000Z', now, 'en-GB')).toBe('12 Dec');
    expect(lastActiveOf('2025-12-12T07:00:00.000Z', now, 'en-GB')).toBe('12 Dec 2025');
  });
});
