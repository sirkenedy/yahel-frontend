import type { AccountDevice } from '@yahel/api-client';
import { dayOf, sinceToday } from '../../linked-apps/linked-apps';
import { timeOf } from '../events/events';
import { familyOf } from '../security';
import { devicesMessages as d } from './messages';

const DAY = 86_400_000;
/** The backend calls a device inactive once it hasn't been used for this long (`DEVICE_INACTIVE_DAYS`). */
const INACTIVE_AFTER_DAYS = 28;

export const deviceNameOf = (device: Pick<AccountDevice, 'deviceName'>) => device.deviceName ?? d.device.unknown;

/** A phone or tablet: what "Find your phone" can help with. */
export const isPhone = (device: Pick<AccountDevice, 'kind'>) => device.kind !== 'computer';

/** The browsers and Yahel apps signed in on a device, each once, in the order of its sessions. */
export const appsOn = (device: Pick<AccountDevice, 'sessions'>) => [...new Set(device.sessions.map((session) => session.app?.name ?? session.browser).filter((name): name is string => Boolean(name)))];

/** The first two, then how many more: "Chrome, Yahel Drive… +2", as board 34 shortens them. */
export function appsLine(names: readonly string[]) {
  if (names.length <= 2) return names.join(', ') || null;
  return d.moreApps(names.slice(0, 2).join(', '), names.length - 2);
}

/**
 * How long an inactive device has gone unused, for "Inactive for more than 270 days": whole months of 30 days, never
 * fewer than the 28 that make a device inactive.
 */
export function inactiveDays(lastSeenAt: string | null, now: Date) {
  if (!lastSeenAt) return INACTIVE_AFTER_DAYS;
  const days = Math.floor((now.getTime() - new Date(lastSeenAt).getTime()) / DAY);
  return Math.max(INACTIVE_AFTER_DAYS, Math.floor(days / 30) * 30);
}

/** The model as the browser reports it, or "Unknown Windows computer" when it reports none. */
export const modelOf = (device: Pick<AccountDevice, 'deviceName' | 'kind' | 'os'>) => device.deviceName ?? d.device.unknownModel(d.families[familyOf(device)]);

/** An iPhone, which Find My on iCloud.com finds and locks, rather than the phone maker's own service. */
export const isIphone = (device: Pick<AccountDevice, 'kind' | 'os'>) => familyOf(device) === 'iphone';

/** When something happened on a device, as its recent activity lists it: "16 minutes ago" today, else "12 Dec, 9:47 PM". */
export function momentOf(iso: string, now: Date, locale: string | null) {
  const today = sinceToday(iso, now, locale);
  if (today) return today;
  return d.device.at(dayOf(iso, locale, now), timeOf(iso, locale));
}
