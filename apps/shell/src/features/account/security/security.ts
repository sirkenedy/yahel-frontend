import type { AccountDevice, Country, TotpEnrolment } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';

/** Where each page of Security and sign-in is, for the account in `slot`. */
export const securityPath = (slot: string, page = '') => `/u/${slot}/security${page ? `/${page}` : ''}`;
export const devicePath = (slot: string, clientId: string) => securityPath(slot, `devices/${encodeURIComponent(clientId)}`);

// ---- Password strength: a preview while typing. The server's own rule decides. ----

export type StrengthLabel = 'short' | 'weak' | 'fair' | 'strong';

/** How strong a new password looks, as the boards' meter shows it: length, mixed case, a digit, a symbol. `null` for nothing typed. */
export function strengthOf(password: string): { label: StrengthLabel; score: 1 | 2 | 3 | 4 } | null {
  if (!password) return null;
  if (password.length < 8) return { label: 'short', score: 1 };
  const points = 1 + (password.length >= 12 ? 1 : 0) + (/[A-Z]/.test(password) && /[a-z]/.test(password) ? 1 : 0) + (/\d/.test(password) ? 0.5 : 0) + (/[^A-Za-z0-9]/.test(password) ? 0.5 : 0);
  if (points < 2) return { label: 'weak', score: 2 };
  if (points < 3) return { label: 'fair', score: 3 };
  return { label: 'strong', score: 4 };
}

/** What is wrong with a new password and its repeat, before the server is asked: `null` when nothing is. */
export function newPasswordProblems(password: string, repeat: string) {
  return { password: password.length < 8 ? ('short' as const) : null, repeat: repeat !== password ? ('mismatch' as const) : null };
}

/** Six digits, ignoring spaces, as an authenticator app shows them. */
export const sixDigitsOf = (code: string) => {
  const digits = code.replace(/\s/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
};

/** The authenticator app's secret in groups of four, easier to type: "ybhl 4kq7 xm2p 9tzr". */
export const groupedKey = (secret: string) => secret.replace(/\s/g, '').toLowerCase().replace(/(.{4})(?=.)/g, '$1 ');

// ---- The 2-Step Verification set-up (boards 23 to 30). ----

export type TwoStepState =
  | { step: 'intro' }
  | { step: 'confirm' }
  | { step: 'choose' }
  | { step: 'check'; enrolment: TotpEnrolment }
  | { step: 'codes'; codes: readonly string[]; saved: boolean; then: 'done' | 'manage' }
  | { step: 'done' }
  | { step: 'manage' };

export type TwoStepEvent =
  | { type: 'start' }
  | { type: 'confirmed' }
  | { type: 'enrolled'; enrolment: TotpEnrolment }
  | { type: 'verified'; codes: readonly string[] }
  | { type: 'regenerated'; codes: readonly string[] }
  | { type: 'saved'; saved: boolean }
  | { type: 'finish' }
  | { type: 'back' }
  | { type: 'turned-off' };

/** Where the page opens: managing it when the authenticator app is on, otherwise why to turn it on. */
export const firstTwoStep = (methods: readonly string[]): TwoStepState => (methods.includes('totp') ? { step: 'manage' } : { step: 'intro' });

/** The next state of the set-up. An event a step does not expect leaves it where it is. */
export function reduceTwoStep(state: TwoStepState, event: TwoStepEvent): TwoStepState {
  switch (event.type) {
    case 'start':
      return state.step === 'intro' ? { step: 'confirm' } : state;
    case 'confirmed':
      return state.step === 'confirm' ? { step: 'choose' } : state;
    case 'enrolled':
      return state.step === 'choose' ? { step: 'check', enrolment: event.enrolment } : state;
    case 'verified':
      return state.step === 'check' ? { step: 'codes', codes: event.codes, saved: false, then: 'done' } : state;
    case 'regenerated':
      return state.step === 'manage' ? { step: 'codes', codes: event.codes, saved: false, then: 'manage' } : state;
    case 'saved':
      return state.step === 'codes' ? { ...state, saved: event.saved } : state;
    case 'finish':
      return state.step === 'codes' && state.saved ? { step: state.then } : state;
    case 'back':
      if (state.step === 'confirm' || state.step === 'choose') return { step: 'intro' };
      if (state.step === 'check') return { step: 'choose' };
      return state;
    case 'turned-off':
      return state.step === 'manage' ? { step: 'intro' } : state;
  }
}

/** Which of the four numbered steps a state is, or `null` outside them. */
export function stepNumberOf(state: TwoStepState) {
  if (state.step === 'confirm') return 0;
  if (state.step === 'choose') return 1;
  if (state.step === 'check') return 2;
  return state.step === 'codes' && state.then === 'done' ? 3 : null;
}

export { ConfirmCancelled, confirmAndRetry, isConfirmCancelled } from '@yahel/auth';

export const isTooMany = (error: unknown) => isApiError(error) && (error.status === 429 || error.code === 'TOO_MANY_REQUESTS');
export const isWrongPassword = (error: unknown) => isApiError(error) && error.code === 'INVALID_CREDENTIALS';

// ---- The recovery phone's country ----

export interface PhoneCountry {
  iso: string;
  name: string;
  flag: string;
  dial: string;
}

const regionOf = (language: string | undefined) => {
  try {
    return language ? new Intl.Locale(language).region : undefined;
  } catch {
    return undefined;
  }
};

/** Where the browser is, with no prompt and no request: the country listing its time zone, else its language's region. */
export function browserRegion(countries: readonly Country[], place: { timeZone?: string; language?: string }) {
  const byZone = place.timeZone ? countries.find((country) => country.timezones.some((zone) => zone.zoneName === place.timeZone)) : undefined;
  if (byZone) return byZone.isoCode;
  const region = regionOf(place.language);
  return region && countries.some((country) => country.isoCode === region) ? region : null;
}

/** The calling code: "+1-876" calls +1, and its 876 is part of the national number. */
export const dialCodeOf = (country: Pick<Country, 'phonecode'>) => `+${/\d+/.exec(country.phonecode)?.[0] ?? ''}`;

/** Every country by its name in the reader's language: the browser's own region first, then A to Z. No other country is put first. */
export function phoneCountries(countries: readonly Country[], locale: string, region: string | null): PhoneCountry[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' });
  } catch {
    names = null;
  }
  const listed = countries
    .map((country) => ({ iso: country.isoCode, name: names?.of(country.isoCode) ?? country.name, flag: country.flag, dial: dialCodeOf(country) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const own = listed.find((country) => country.iso === region);
  return own ? [own, ...listed.filter((country) => country !== own)] : listed;
}

/** The number as the backend takes it: the calling code, then the digits without a leading zero. */
export const internationalNumber = (dial: string, national: string) => `${dial}${national.replace(/\D/g, '').replace(/^0+/, '')}`;

// ---- Devices ----

const DAY = 86_400_000;

/** Phones and tablets by their system; everything else is a computer. */
export const deviceIconOf = (device: Pick<AccountDevice, 'os'>) => (/ios|iphone|ipad|android/i.test(device.os ?? '') ? ('phone' as const) : ('dashboard' as const));

/** The place as "Lagos, Nigeria", the country named in the reader's language when it comes as a code. */
export function placeOf(device: Pick<AccountDevice, 'lastKnownLocation'>, locale?: string | null) {
  const { city, country } = device.lastKnownLocation ?? {};
  let countryName = country;
  if (country && /^[A-Z]{2}$/.test(country)) {
    try {
      countryName = new Intl.DisplayNames(locale ?? undefined, { type: 'region' }).of(country) ?? country;
    } catch {
      countryName = country;
    }
  }
  return [city, countryName].filter(Boolean).join(', ') || null;
}

/** A device other than this one first seen in the last 28 days: the board asks "Was this you?" about it. */
export const isNewDevice = (device: Pick<AccountDevice, 'current' | 'firstSeenAt'>, now: Date) => !device.current && Boolean(device.firstSeenAt) && now.getTime() - new Date(device.firstSeenAt!).getTime() < 28 * DAY;

/** This device first, then the most recently used. */
export const devicesInOrder = (devices: readonly AccountDevice[]) =>
  [...devices].sort((a, b) => Number(b.current) - Number(a.current) || new Date(b.lastSeenAt ?? 0).getTime() - new Date(a.lastSeenAt ?? 0).getTime());
