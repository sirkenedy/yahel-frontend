import type { LinkedApp } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { appsShown, countsOf, dayOf, firstTabOf, idleFor, isAppPage, listOf, needsReview, productsInUse, relativeDay, without } from './linked-apps';

const app = (clientId: string, overrides: Partial<LinkedApp> = {}): LinkedApp => ({
  clientId,
  name: clientId,
  verified: true,
  signIn: { scopes: ['openid', 'email', 'profile'], since: '2026-07-09T10:00:00.000Z' },
  dataAccess: [],
  lastUsedAt: null,
  ...overrides,
});
const kanban = app('Kanban Cloud', { dataAccess: [{ product: 'calendar', scopes: ['calendar.read', 'calendar.write'] }] });
const ledger = app('Market Ledger', { verified: false, dataAccess: [{ product: 'mail', scopes: ['mail.read'] }] });
const rides = app('Lagos Rides');
const notes = app('Afro Notes', { signIn: null, dataAccess: [{ product: 'drive', scopes: ['drive.file'] }] });
const apps = [kanban, ledger, rides, notes];

describe('grouping', () => {
  it('counts the apps you sign in to and those with access to your data, an app in both counted in each', () => {
    expect(countsOf(apps)).toEqual({ signIn: 3, data: 3 });
    expect(countsOf([])).toEqual({ signIn: 0, data: 0 });
  });

  it('opens on Sign in with Yahel, unless only data access is left', () => {
    expect(firstTabOf({ signIn: 3, data: 3 })).toBe('signIn');
    expect(firstTabOf({ signIn: 0, data: 1 })).toBe('data');
    expect(firstTabOf({ signIn: 0, data: 0 })).toBe('signIn');
  });

  it('lists each tab’s apps, narrowed by product and by a part of the name in any case', () => {
    expect(appsShown(apps, { tab: 'signIn', product: 'all', search: '' }).map((shown) => shown.name)).toEqual(['Kanban Cloud', 'Market Ledger', 'Lagos Rides']);
    expect(appsShown(apps, { tab: 'data', product: 'all', search: '' }).map((shown) => shown.name)).toEqual(['Kanban Cloud', 'Market Ledger', 'Afro Notes']);
    expect(appsShown(apps, { tab: 'data', product: 'mail', search: '' }).map((shown) => shown.name)).toEqual(['Market Ledger']);
    expect(appsShown(apps, { tab: 'signIn', product: 'all', search: '  lEdGeR ' }).map((shown) => shown.name)).toEqual(['Market Ledger']);
    expect(appsShown(apps, { tab: 'signIn', product: 'all', search: 'nothing' })).toEqual([]);
  });

  it('offers only the products some app can use, in a fixed order', () => {
    expect(productsInUse(apps)).toEqual(['calendar', 'drive', 'mail']);
  });

  it('flags an unverified app that can read email, and no other', () => {
    expect(needsReview(ledger)).toBe(true);
    expect(needsReview({ ...ledger, verified: true })).toBe(false);
    expect(needsReview(app('Unverified', { verified: false }))).toBe(false);
  });

  it('knows whether the person is still on an app’s page, so a removal ending later moves nobody who left', () => {
    expect(isAppPage('/u/1/account/linked-apps/kanban-cloud', '1', 'kanban-cloud')).toBe(true);
    expect(isAppPage('/u/1/account/linked-apps/kanban-cloud/', '1', 'kanban-cloud')).toBe(true);
    expect(isAppPage('/u/1/account/linked-apps/acme%20crm', '1', 'acme crm')).toBe(true);
    expect(isAppPage('/u/1/account/linked-apps', '1', 'kanban-cloud')).toBe(false);
    expect(isAppPage('/u/1/account/linked-apps/lagos-rides', '1', 'kanban-cloud')).toBe(false);
    expect(isAppPage('/u/0/account/linked-apps/kanban-cloud', '1', 'kanban-cloud')).toBe(false);
  });

  it('works out what is left once a part is taken away, and nothing once all of it is', () => {
    expect(without(kanban, 'signIn')).toMatchObject({ signIn: null, dataAccess: kanban.dataAccess });
    expect(without(kanban, 'data')).toMatchObject({ signIn: kanban.signIn, dataAccess: [] });
    expect(without(kanban, 'all')).toBeNull();
    expect(without(rides, 'signIn')).toBeNull();
    expect(without(notes, 'data')).toBeNull();
  });
});

describe('when, in the account’s language', () => {
  const now = new Date(2026, 11, 19, 9, 30);
  const at = (year: number, month: number, day: number, hour = 12) => new Date(year, month, day, hour).toISOString();

  it('says when an app was last used by calendar day, week, month and year', () => {
    expect(relativeDay(at(2026, 11, 19, 1), now, 'en-NG')).toBe('today');
    expect(relativeDay(at(2026, 11, 18, 23), now, 'en-NG')).toBe('yesterday');
    expect(relativeDay(at(2026, 11, 15), now, 'en-NG')).toBe('4 days ago');
    expect(relativeDay(at(2026, 10, 28), now, 'en-NG')).toBe('3 weeks ago');
    expect(relativeDay(at(2026, 7, 16), now, 'en-NG')).toBe('4 months ago');
    expect(relativeDay(at(2024, 11, 1), now, 'en-NG')).toBe('2 years ago');
    expect(relativeDay(at(2026, 7, 16), now, 'fr')).toBe('il y a 4 mois');
  });

  it('falls back to the browser’s language for a locale it cannot read, and never says a future day', () => {
    expect(relativeDay(at(2026, 11, 18), now, 'not a locale!')).toBeTruthy();
    expect(relativeDay(at(2026, 11, 25), now, 'en')).toBe('today');
  });

  it('says how long an app has gone unused only from a month on', () => {
    expect(idleFor(at(2026, 7, 16), now, 'en-NG')).toBe('4 months');
    expect(idleFor(at(2026, 10, 28), now, 'en-NG')).toBeNull();
    expect(idleFor(null, now, 'en-NG')).toBeNull();
  });

  it('writes a day and a list as the language does', () => {
    expect(dayOf(at(2026, 6, 9), 'en-NG')).toBe('9 Jul 2026');
    expect(listOf(['Calendar', 'Drive'], 'en-NG')).toBe('Calendar, Drive');
  });
});
