import type { AccountDevice, Country, TotpEnrolment } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { dayOf, sinceToday } from '../linked-apps/linked-apps';

/** Where each page of Security and sign-in is, for the account in `slot`. */
export const securityPath = (slot: string, page = '') => `/u/${slot}/security${page ? `/${page}` : ''}`;
export const devicePath = (slot: string, clientId: string) => securityPath(slot, `devices/${encodeURIComponent(clientId)}`);

// ---- Password strength: a preview while typing. The server's rule is length only: 8 to 128 characters. ----

export const PASSWORD_LENGTH = { min: 8, max: 128 } as const;

export type StrengthLabel = 'tooWeak' | 'fair' | 'good' | 'strong';

const STRENGTH = [
  { label: 'tooWeak', score: 1 },
  { label: 'fair', score: 2 },
  { label: 'good', score: 3 },
  { label: 'strong', score: 4 },
] as const;

/**
 * How strong a new password looks, by length alone: under 8 too weak, 8 to 11 fair, 12 to 13 good, 14 or more strong,
 * but good when it holds the person's first name. The same scale as the accounts app's and Admin's meters
 * (`passwordStrength` in `apps/accounts/src/flow/credentials.ts`, decision F-147): the three must stay in step.
 * `null` for nothing typed.
 */
export function strengthOf(password: string, firstName = ''): (typeof STRENGTH)[number] | null {
  if (!password) return null;
  if (password.length < PASSWORD_LENGTH.min) return STRENGTH[0];
  if (password.length < 12) return STRENGTH[1];
  const named = firstName !== '' && password.toLowerCase().includes(firstName.toLowerCase());
  return password.length >= 14 && !named ? STRENGTH[3] : STRENGTH[2];
}

/** What is wrong with a new password and its repeat, before the server is asked: `null` when nothing is. */
export function newPasswordProblems(password: string, repeat: string) {
  const length = password.length < PASSWORD_LENGTH.min ? ('short' as const) : password.length > PASSWORD_LENGTH.max ? ('long' as const) : null;
  return { password: length, repeat: repeat !== password ? ('mismatch' as const) : null };
}

/** The server turned the new password down for its own rule (a 400 about `newPassword`), not for anything else. */
export const isPasswordRefused = (error: unknown) => isApiError(error) && error.status === 400 && (error.validationErrors ?? [error.message]).some((reason) => /newPassword|password/i.test(reason));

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
  | { step: 'codes'; codes: readonly string[]; saved: boolean; then: 'done' | 'manage'; held?: boolean }
  | { step: 'done' }
  | { step: 'manage'; lostCodes?: boolean };

/** The steps of the set-up that have an address (`?step=`), so Back, Forward and a reload find them. */
export const WIZARD_STEPS = ['confirm', 'choose', 'check', 'codes'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** Where the page starts without a set-up under way: managing it when 2-Step Verification is on, else why to turn it on. */
type Home = 'intro' | 'manage';

export type TwoStepEvent =
  | { type: 'start' }
  | { type: 'confirmed' }
  | { type: 'enrolled'; enrolment: TotpEnrolment }
  | { type: 'verified'; codes: readonly string[] }
  | { type: 'regenerated'; codes: readonly string[] }
  | { type: 'saved'; saved: boolean }
  | { type: 'finish' }
  | { type: 'back'; home: Home }
  | { type: 'go'; step: WizardStep | null; home: Home }
  | { type: 'turned-off'; home: Home };

/**
 * Where the page opens. With nothing under way: managing it when any second step is on (a passkey counts, as the backend
 * reports it), otherwise why to turn it on. A reload in the middle of the set-up (`step` in the address) starts it again
 * at Confirm it's you; one on the backup codes, which can't be shown again, opens managing it and says so.
 */
export function firstTwoStep(methods: readonly string[], step?: WizardStep): TwoStepState {
  if (step === 'codes' && methods.includes('totp')) return { step: 'manage', lostCodes: true };
  if (step && !methods.includes('totp')) return { step: 'confirm' };
  return methods.length ? { step: 'manage' } : { step: 'intro' };
}

/** The address of a state: its step of the set-up, or none. */
export const wizardStepOf = (state: TwoStepState): WizardStep | undefined => (state.step === 'codes' ? (state.then === 'done' ? 'codes' : undefined) : WIZARD_STEPS.find((step) => step === state.step));

/** Where Back or Forward may take the set-up: only to a step before this one, while nothing is on yet. */
function goTo(state: TwoStepState, step: WizardStep | null, home: Home): TwoStepState {
  const from = WIZARD_STEPS.indexOf(state.step as WizardStep);
  if (state.step === 'codes') return state.held ? state : { ...state, held: true };
  if (from < 0) return state;
  if (step === null) return { step: home };
  if (WIZARD_STEPS.indexOf(step) >= from) return state;
  return step === 'confirm' ? { step: 'confirm' } : { step: 'choose' };
}

/** The next state of the set-up. An event a step does not expect leaves it where it is. */
export function reduceTwoStep(state: TwoStepState, event: TwoStepEvent): TwoStepState {
  switch (event.type) {
    case 'start':
      return state.step === 'intro' || state.step === 'manage' ? { step: 'confirm' } : state;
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
      if (state.step === 'confirm' || state.step === 'choose') return { step: event.home };
      if (state.step === 'check') return { step: 'choose' };
      return state;
    case 'go':
      return goTo(state, event.step, event.home);
    case 'turned-off':
      return state.step === 'manage' ? { step: event.home } : state;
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

/** The calling code as the list shows it, whole: "+44", or "+1-876" for Jamaica, whose 876 the number then leaves out. */
export const dialCodeOf = (country: Pick<Country, 'phonecode'>) => `+${country.phonecode.replace(/^\+/, '').trim()}`;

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

/** The number as the backend takes it: the calling code's digits, then the number's without a leading zero. */
export const internationalNumber = (dial: string, national: string) => `+${dial.replace(/\D/g, '')}${national.replace(/\D/g, '').replace(/^0+/, '')}`;

/** The number as it is written once its calling code is in front: "+44 7700 900123", the leading 0 dropped. */
export const displayNumber = (dial: string, national: string) => `${dial} ${national.trim().replace(/^0+\s*/, '')}`;

// ---- Devices ----

const DAY = 86_400_000;

/** Phones and tablets by their system; everything else is a computer. */
export const deviceIconOf = (device: Pick<AccountDevice, 'os'>) => (/ios|iphone|ipad|android/i.test(device.os ?? '') ? ('phone' as const) : ('computer' as const));

/** When a device was last used, as board 34 says it: "2 hours ago" today, otherwise the day ("12 Dec"). */
export const lastActiveOf = (iso: string, now: Date, locale: string | null) => sinceToday(iso, now, locale) ?? dayOf(iso, locale, now);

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
