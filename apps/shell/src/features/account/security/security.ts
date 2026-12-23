import type { AccountDevice, Country, PasskeyItem, SecondStep, SecurityPlace, SecuritySummary, TwoStepPhone } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { dayOf, sinceToday } from '../linked-apps/linked-apps';

/** The pages of Security and sign-in, by the address under `/u/<slot>/security`. */
export type SecurityPage =
  | ''
  | 'password'
  | 'two-step'
  | 'two-step/authenticator'
  | 'two-step/backup-codes'
  | 'two-step/prompt'
  | 'two-step/phones'
  | 'passkeys'
  | 'recovery-phone'
  | 'recovery-email'
  | 'devices'
  | 'find'
  | 'activity'
  | 'checkup';

/** Where each page of Security and sign-in is, for the account in `slot`. */
export const securityPath = (slot: string, page: SecurityPage = '') => `/u/${slot}/security${page ? `/${page}` : ''}`;
export const devicePath = (slot: string, clientId: string) => `${securityPath(slot, 'devices')}/${encodeURIComponent(clientId)}`;
export const eventPath = (slot: string, id: string) => `${securityPath(slot, 'activity')}/${encodeURIComponent(id)}`;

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

/** Whether a number can be sent as typed: a country chosen, and digits (spaces, brackets and dashes allowed) making an E.164 number. */
export function phoneNumberProblem(dial: string | undefined, national: string): 'country' | 'number' | null {
  if (!dial) return 'country';
  if (!/^[\d\s().-]+$/.test(national.trim())) return 'number';
  return /^\+\d{8,15}$/.test(internationalNumber(dial, national)) ? null : 'number';
}

/** When a new 2-Step phone is ready, as board 76 says it: "21 Dec, 10:00". */
export const readyFromOf = (iso: string, locale: string | null) =>
  new Intl.DateTimeFormat(locale ?? undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** When something was added: `null` in the last minute ("just now"), "5 minutes ago" today, else the day ("12 Dec"). */
export const addedWhen = (iso: string, now: Date, locale: string | null) => (now.getTime() - new Date(iso).getTime() < 60_000 ? null : lastActiveOf(iso, now, locale));

/** Removing `phone` turns 2-Step Verification off: it is on, and this ready phone is its only second step. */
export const isLastStep = (summary: Pick<SecuritySummary, 'twoStep'>, phone: Pick<TwoStepPhone, 'usable'>) =>
  summary.twoStep.on && phone.usable && summary.twoStep.methods.every((method) => method === 'sms') && summary.twoStep.phones.filter((one) => one.usable).length === 1;

/** An address that can be sent: something, an @, and a domain with a dot. The server has the last word. */
export const isEmailAddress = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

// ---- Devices ----

/** A computer's icon, or a phone's for a phone or tablet. */
export const deviceIconOf = (device: Pick<AccountDevice, 'kind'>) => (device.kind === 'computer' ? ('computer' as const) : ('phone' as const));

/** When a device was last used, as board 34 says it: "2 hours ago" today, otherwise the day ("12 Dec"). */
export const lastActiveOf = (iso: string, now: Date, locale: string | null) => sinceToday(iso, now, locale) ?? dayOf(iso, locale, now);

/** The place as "Lagos, Nigeria", the country named in the reader's language when it comes as a code. */
export function placeOf(device: Pick<AccountDevice, 'lastKnownLocation'>, locale?: string | null) {
  return placeName(device.lastKnownLocation, locale);
}

/** A place as "Lagos, Nigeria", or `null` when nothing of it is known. */
export function placeName(place: Partial<SecurityPlace> | { city?: string; country?: string } | null | undefined, locale?: string | null) {
  const { city, country } = place ?? {};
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

/** This device first, then the most recently used. */
export const devicesInOrder = (devices: readonly AccountDevice[]) =>
  [...devices].sort((a, b) => Number(b.current) - Number(a.current) || new Date(b.lastSeenAt ?? 0).getTime() - new Date(a.lastSeenAt ?? 0).getTime());

/** What the overview calls a kind of device: a computer or phone, by its system's family where it is known. */
export type DeviceFamily = 'mac' | 'windows' | 'computer' | 'iphone' | 'android' | 'phone' | 'tablet';

export const familyOf = (device: Pick<AccountDevice, 'kind' | 'os'>): DeviceFamily => {
  const os = device.os ?? '';
  if (device.kind === 'computer') return /mac/i.test(os) ? 'mac' : /windows/i.test(os) ? 'windows' : 'computer';
  if (device.kind === 'phone') return /ios|iphone/i.test(os) ? 'iphone' : /android/i.test(os) ? 'android' : 'phone';
  return 'tablet';
};

/** One row of the overview's devices: every device of a family, its sessions counted, and whether one needs checking. */
export interface DeviceFamilyRow {
  family: DeviceFamily;
  kind: AccountDevice['kind'];
  devices: AccountDevice[];
  sessionCount: number;
  needsCheck: boolean;
}

/** The devices by family, in the order the backend groups them (computers, phones, tablets), the newest used first within. */
export function deviceFamilies(groups: readonly { devices: readonly AccountDevice[] }[]): DeviceFamilyRow[] {
  const rows = new Map<DeviceFamily, DeviceFamilyRow>();
  for (const device of groups.flatMap((group) => group.devices)) {
    const family = familyOf(device);
    const row = rows.get(family) ?? rows.set(family, { family, kind: device.kind, devices: [], sessionCount: 0, needsCheck: false }).get(family)!;
    row.devices.push(device);
    row.sessionCount += Math.max(1, device.sessions.length);
    row.needsCheck ||= device.needsCheck;
  }
  return [...rows.values()];
}

// ---- Second steps: the authenticator app, backup codes and passkeys ----

/** When something happened, as the boards say it: `justNow` in its first minute, "2 hours ago" today, else its day. */
export const momentOf = (iso: string, now: Date, locale: string | null, justNow: string) => (now.getTime() - new Date(iso).getTime() < 60_000 ? justNow : lastActiveOf(iso, now, locale));

/**
 * Removing `step` would leave 2-Step Verification on with no second step, so the server turns it off. A passkey is a
 * step until the last one goes; backup codes are never one.
 */
export function turnsOffTwoStep(twoStep: { on: boolean; methods: readonly SecondStep[] }, step: 'totp' | 'passkey', passkeys = 0) {
  if (!twoStep.on) return false;
  const left = twoStep.methods.filter((method) => method !== step || (step === 'passkey' && passkeys > 1));
  return left.length === 0;
}

/** Each passkey's name: its own, else `unnamed`, numbered when more than one has none, so each can be told apart. */
export function passkeyNames(passkeys: readonly Pick<PasskeyItem, 'credentialId' | 'deviceName'>[], unnamed: string, numbered: (number: number) => string) {
  const many = passkeys.filter((passkey) => !passkey.deviceName).length > 1;
  let count = 0;
  return new Map(passkeys.map((passkey) => [passkey.credentialId, passkey.deviceName ?? (many ? numbered((count += 1)) : unnamed)]));
}

/** What a passkey lives on, for its icon: the computer or phone it was made on, another device's phone, or a key. */
export function passkeyIconOf(passkey: Pick<PasskeyItem, 'kind' | 'createdFromClientId'>, devices: readonly Pick<AccountDevice, 'clientId' | 'kind'>[]) {
  if (passkey.kind === 'securityKey') return 'key' as const;
  if (passkey.kind === 'hybrid') return 'phone' as const;
  const madeOn = devices.find((device) => device.clientId === passkey.createdFromClientId);
  return madeOn ? deviceIconOf(madeOn) : ('passkey' as const);
}

/** A passkey's name as the server takes it: trimmed, 1 to 20 characters. `null` when it isn't one. */
export const passkeyNameOf = (typed: string) => {
  const name = typed.trim();
  return name.length >= 1 && name.length <= 20 ? name : null;
};
