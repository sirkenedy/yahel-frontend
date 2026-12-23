import type { AccountDevice, DeviceGroup } from '@yahel/api-client';
import { dayOf, sinceToday } from '../../linked-apps/linked-apps';
import { isPhone } from '../devices/devices';
import { lastActiveOf, placeOf } from '../security';
import { findMessages as f } from './messages';

/** The five steps, in the boards' order. */
export const FIND_STEPS = ['check', 'lock', 'call', 'out', 'network'] as const;
export type FindStep = (typeof FIND_STEPS)[number];

/** Where the person is in the steps: the one open (`null` for none) and those done. */
export interface FindProgress {
  open: FindStep | null;
  done: readonly FindStep[];
}

export const startOfSteps: FindProgress = { open: 'check', done: [] };

/** A step finished ("Next step", "No, thanks", a sign-out): it is ticked and the next one opens; after the last, none. */
export function finishStep(progress: FindProgress, step: FindStep): FindProgress {
  const next = FIND_STEPS[FIND_STEPS.indexOf(step) + 1] ?? null;
  return { open: next, done: progress.done.includes(step) ? progress.done : [...progress.done, step] };
}

/** Opens `step`, or closes it when it is the one open. */
export const toggleStep = (progress: FindProgress, step: FindStep): FindProgress => ({ ...progress, open: progress.open === step ? null : step });

/** Every phone and tablet the account is signed in on, newest used first as the backend sorts them. */
export const phonesOf = (groups: readonly DeviceGroup[]) => groups.flatMap((group) => group.devices).filter(isPhone);

/** A phone in the list: "Lagos, Nigeria · 16 minutes ago", or "· last seen Mar 2026" once it has gone quiet. */
export function phoneWhere(device: AccountDevice, now: Date, locale: string | null) {
  const when = device.lastSeenAt ? (device.inactive ? f.lastSeen(dayOf(device.lastSeenAt, locale, now)) : lastActiveOf(device.lastSeenAt, now, locale)) : '';
  return f.where(placeOf(device, locale), when);
}

/** When the phone last checked in: "Today (16 minutes ago)", or its day. */
export function lastSynced(device: Pick<AccountDevice, 'lastSeenAt'>, now: Date, locale: string | null) {
  if (!device.lastSeenAt) return null;
  const today = sinceToday(device.lastSeenAt, now, locale);
  return today ? f.syncedToday(today) : dayOf(device.lastSeenAt, locale, now);
}

/** The phone maker's own service, where Yahel can't find or lock a phone itself. */
export const FIND_SERVICES = { iphone: 'https://www.icloud.com/find', other: 'https://www.google.com/android/find' } as const;
