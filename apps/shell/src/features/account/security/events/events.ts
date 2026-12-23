import type { SecurityEvent, SecurityEventDetails } from '@yahel/api-client';
import { eventsMessages as e } from './messages';

const localeOf = (locale: string | null | undefined) => locale ?? undefined;

/** The calendar day of a moment, in the reader's time zone: two moments on the same day share it. */
export const dayKeyOf = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

/** "9:47 PM", as the reader's language writes a time. */
export const timeOf = (iso: string, locale?: string | null) => new Intl.DateTimeFormat(localeOf(locale), { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

/** "12 December 2026", the day written out in full. */
export const longDayOf = (iso: string, locale?: string | null) => new Intl.DateTimeFormat(localeOf(locale), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

/** When an event happened, as its page heads it: "9:47 PM · 12 December 2026", or "10:15 AM · Today". */
export const eventWhen = (iso: string, now: Date, locale?: string | null) => e.when(timeOf(iso, locale), dayKeyOf(iso) === dayKeyOf(now.toISOString()) ? e.today : longDayOf(iso, locale));

/** A new sign-in on another device that nobody has answered yet: the lists ask to check it. */
export const needsChecking = (event: Pick<SecurityEvent, 'kind' | 'state' | 'fromThisDevice'>) => event.kind === 'new_sign_in' && event.state === 'open' && !event.fromThisDevice;

/** Where the event's device stands: this one, another still signed in, or one signed out (or never known). */
export type EventDevice = 'this' | 'other' | 'gone';

export const eventDeviceOf = (event: Pick<SecurityEventDetails, 'fromThisDevice' | 'device'>): EventDevice => (event.fromThisDevice ? 'this' : event.device?.signedIn ? 'other' : 'gone');

/** What an event's page says: its heading, and what it means if it wasn't the person. */
export function eventWording(event: Pick<SecurityEventDetails, 'kind' | 'deviceName' | 'state' | 'fromThisDevice' | 'device'>) {
  const words = e.detail[event.kind];
  const helpSignOut = event.kind === 'new_sign_in' && event.state === 'open' && eventDeviceOf(event) === 'other';
  return { heading: words.heading(event.deviceName), text: helpSignOut ? `${words.text} ${e.helpSignOut}` : words.text };
}

/**
 * What "No, secure account" takes back, as the dialog says it: only what the backend undoes (a passkey, an authenticator
 * or a 2-Step phone it added, a recovery contact it changed), or null when it only signs out.
 */
export const undoOf = (event: Pick<SecurityEvent, 'kind'>) => e.secure.undo[event.kind] ?? null;

/** An event names only its device's system: a phone's for iOS and Android, a computer's otherwise. */
export const eventDeviceIcon = (os: string | null) => (os && /ios|iphone|ipad|android/i.test(os) ? ('phone' as const) : ('computer' as const));
