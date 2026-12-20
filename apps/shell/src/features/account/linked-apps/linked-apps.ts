import type { LinkedApp, LinkedAppPart } from '@yahel/api-client';

export type LinkedAppsTab = 'signIn' | 'data';
export type Product = LinkedApp['dataAccess'][number]['product'];
export type ProductFilter = Product | 'all';

/** Names the account in `slot` for this feature's cache: its handle, and the slot when a session made before handles has none. */
export const accountKeyOf = (slot: string, handle: string | null) => `${slot}:${handle ?? ''}`;

/** Where the list is, and one app's page, for the account in `slot`. */
export const linkedAppsPath = (slot: string) => `/u/${slot}/linked-apps`;
export const linkedAppPath = (slot: string, clientId: string) => `${linkedAppsPath(slot)}/${encodeURIComponent(clientId)}`;
/** Whether `pathname` is still the page of the app `clientId`, so a removal that ends later does not move someone who left. */
export const isAppPage = (pathname: string, slot: string, clientId: string) => pathname.replace(/\/$/, '') === linkedAppPath(slot, clientId);

const PRODUCTS: readonly Product[] = ['calendar', 'drive', 'mail', 'chat', 'meet', 'platform'];
const DAY = 86_400_000;

/** How many apps each tab lists: those you sign in to with Yahel, and those with access to your data. */
export const countsOf = (apps: readonly LinkedApp[]): Record<LinkedAppsTab, number> => ({
  signIn: apps.filter((app) => app.signIn).length,
  data: apps.filter((app) => app.dataAccess.length > 0).length,
});

/** The tab the page opens on: Sign in with Yahel, unless only data access is left. */
export const firstTabOf = (counts: Record<LinkedAppsTab, number>): LinkedAppsTab => (counts.signIn === 0 && counts.data > 0 ? 'data' : 'signIn');

/** The products some app has access to, in the menu's order. */
export const productsInUse = (apps: readonly LinkedApp[]) => PRODUCTS.filter((product) => apps.some((app) => app.dataAccess.some((access) => access.product === product)));

export const productsOf = (app: LinkedApp) => PRODUCTS.filter((product) => app.dataAccess.some((access) => access.product === product));

/** The apps a tab shows, narrowed by product on "Access to your data" and by a part of the name typed in search. */
export function appsShown(apps: readonly LinkedApp[], { tab, product, search }: { tab: LinkedAppsTab; product: ProductFilter; search: string }, locale?: string) {
  const query = search.trim().toLocaleLowerCase(locale);
  return apps.filter(
    (app) =>
      (tab === 'signIn' ? app.signIn !== null : app.dataAccess.length > 0 && (product === 'all' || productsOf(app).includes(product))) &&
      (!query || app.name.toLocaleLowerCase(locale).includes(query)),
  );
}

/** Mail is restricted: an app with any access to it can read the person's email. */
export const readsMail = (app: LinkedApp) => app.dataAccess.some((access) => access.product === 'mail');

/** An app Yahel hasn't verified that can read email gets the warning at the top of its page. */
export const needsReview = (app: LinkedApp) => !app.verified && readsMail(app);

/** What is left of an app once `part` is taken away, or `null` when nothing is. */
export function without(app: LinkedApp, part: LinkedAppPart): LinkedApp | null {
  const left = { ...app, signIn: part === 'data' ? app.signIn : null, dataAccess: part === 'signIn' ? app.dataAccess : [] };
  return left.signIn || left.dataAccess.length ? left : null;
}

const localeOrDefault = (locale: string | null | undefined) => {
  try {
    return locale ? Intl.getCanonicalLocales(locale)[0] : undefined;
  } catch {
    return undefined;
  }
};

const daysBetween = (then: Date, now: Date) => {
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.max(0, Math.round((day(now) - day(then)) / DAY));
};

const unitOf = (days: number): [number, Intl.RelativeTimeFormatUnit] => {
  if (days < 7) return [days, 'day'];
  if (days < 30) return [Math.floor(days / 7), 'week'];
  if (days < 365) return [Math.floor(days / 30), 'month'];
  return [Math.floor(days / 365), 'year'];
};

/** When an app was last used, in the account's language: "today", "yesterday", "3 weeks ago", "4 months ago". */
export function relativeDay(iso: string, now: Date, locale?: string | null) {
  const [count, unit] = unitOf(daysBetween(new Date(iso), now));
  return new Intl.RelativeTimeFormat(localeOrDefault(locale), { numeric: 'auto' }).format(-count, unit);
}

/** How long an app has gone unused, such as "4 months", or `null` when it was used within the last month or never. */
export function idleFor(iso: string | null, now: Date, locale?: string | null) {
  if (!iso) return null;
  const [count, unit] = unitOf(daysBetween(new Date(iso), now));
  if (unit === 'day' || unit === 'week') return null;
  return new Intl.NumberFormat(localeOrDefault(locale), { style: 'unit', unit, unitDisplay: 'long' }).format(count);
}

/** A day as the account's language writes it: "9 Jul 2026", or "9 Jul" when it falls in the year of `now`, if given. */
export const dayOf = (iso: string, locale?: string | null, now?: Date) => {
  const date = new Date(iso);
  return new Intl.DateTimeFormat(localeOrDefault(locale), { day: 'numeric', month: 'short', year: now?.getFullYear() === date.getFullYear() ? undefined : 'numeric' }).format(date);
};

/** A moment in the last day as "2 hours ago" or "5 minutes ago", in the account's language; `null` for anything older. */
export function sinceToday(iso: string, now: Date, locale?: string | null) {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes >= 24 * 60) return null;
  const format = new Intl.RelativeTimeFormat(localeOrDefault(locale), { numeric: 'auto' });
  return minutes < 60 ? format.format(-minutes, 'minute') : format.format(-Math.floor(minutes / 60), 'hour');
}

/** Names joined as the account's language lists them: "Calendar, Drive". */
export const listOf = (names: readonly string[], locale?: string | null) => new Intl.ListFormat(localeOrDefault(locale), { style: 'short', type: 'unit' }).format(names);

/** The first letter in capitals, for a value that starts a line: "Today". */
export const capitalised = (text: string, locale?: string | null) => text.charAt(0).toLocaleUpperCase(localeOrDefault(locale)) + text.slice(1);
