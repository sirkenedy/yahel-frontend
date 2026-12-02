import type { Page } from '@playwright/test';
import type { Screen } from './accounts-screens';
import { settled } from './accounts-screens';
import { openAdminConsole } from './admin-console';
import type { AdminConsoleOptions } from './admin-console';
import { northwind, people, units } from './admin-console-fixtures';

/** Opens a console page as Amara and hands it over once its heading is `heading`, its data has loaded and its entrance has finished. */
const consolePage = (name: string, path: string, heading: string | RegExp, options: AdminConsoleOptions = {}, then?: (page: Page) => Promise<void>): Screen => ({
  name: `admin console ${name}`,
  open: async (page: Page) => {
    await openAdminConsole(page, path, options);
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    await page.locator('.ws-skeleton').first().waitFor({ state: 'detached' });
    if (then) await then(page);
    await settled(page);
  },
});

/** Every step of Home's setup available, `done` of them finished, as on the Home boards. */
const setupOf = (...done: string[]) => (['account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail'] as const).map((id) => ({ id, available: true, done: done.includes(id) }));

/**
 * The Admin console's screens in the accessibility and layout checks (`quality.spec.ts`), signed in as Amara with
 * Northwind Studio's six people (`admin-console-fixtures.ts`). A screen joins once it passes on every project.
 */
export const adminConsoleScreens: Screen[] = [
  consolePage('home', '/', 'Welcome, Amara'),
  consolePage('home, setup to do', '/', 'Welcome, Amara', { setup: setupOf('account', 'add_team') }),
  consolePage('home, setup complete', '/', 'Welcome, Amara', { setup: setupOf('account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail') }),
  consolePage('home, trial ended', '/', 'Welcome, Amara', { billing: { status: 'trial_ended', trial: { plan: 'business', startedAt: null, endsAt: null, daysLeft: 0, ended: true, convertedAt: null } } }),
  consolePage('home, account menu open', '/', 'Welcome, Amara', {}, async (page) => {
    await page.getByRole('button', { name: /^Account: / }).click();
    await page.getByRole('dialog', { name: 'Accounts' }).waitFor();
  }),
  // On a desktop the menu folds to its icons; on a phone or tablet it opens as a drawer.
  consolePage('home, menu toggled', '/', 'Welcome, Amara', {}, async (page) => {
    await page.getByRole('button', { name: /^(Hide menu|Show menu)$/ }).first().click();
  }),
  consolePage('home, menu footer hidden', '/', 'Welcome, Amara', {}, async (page) => {
    const hide = page.getByRole('button', { name: 'Hide upgrade, feedback and legal links' });
    if (!(await hide.isVisible())) await page.getByRole('button', { name: 'Show menu' }).click();
    await hide.click();
  }),
  consolePage('billing', '/billing', 'Billing'),
  consolePage('start your free trial', '/', 'Billing', { billing: { status: 'none', trial: { plan: null, startedAt: null, endsAt: null, daysLeft: null, ended: false, convertedAt: null } }, subscriptionRequired: ['/v1/admin/dashboard', '/v1/admin/domains'] }),
  consolePage('person', `/users/${people.kofi._id}`, 'Kofi Mensah'),
  consolePage('person, invited', `/users/${people.tunde._id}`, 'Tunde Bakare'),
  consolePage('person, suspended', `/users/${people.ngozi._id}`, 'Ngozi Adeyemi'),
  consolePage('person, guest', `/users/${people.chidi._id}`, 'Chidi Eze'),
  consolePage('person, yourself', `/users/${people.amara._id}`, 'Amara Okafor'),
  consolePage('person, security', `/users/${people.kofi._id}?tab=security`, 'Kofi Mensah'),
  consolePage('person, activity', `/users/${people.kofi._id}?tab=activity`, 'Kofi Mensah'),
  consolePage('add people', '/users/add', 'Add people'),
  consolePage('add people, done', '/users/add', 'Add people', {}, async (page) => {
    await page.getByRole('textbox', { name: 'First name, row 1' }).fill('Femi');
    await page.getByRole('textbox', { name: 'Last name, row 1' }).fill('Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await page.getByRole('heading', { level: 1, name: '1 person added' }).waitFor();
  }),
  // A confirmation can't be dismissed by pressing outside, so it has no hidden Dismiss button; the dialogs that can are listed in the follow-up.
  consolePage('person, sign out everywhere', `/users/${people.kofi._id}`, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name: 'Sign out everywhere' }).click();
    await page.getByRole('alertdialog', { name: 'Sign Kofi out everywhere?' }).waitFor();
  }),
];

/**
 * Screens that pass the accessibility check in every theme but not yet the layout check, kept ready for the
 * slices that fix them: each moves into `adminConsoleScreens` once it passes. The side menu itself now passes on
 * phones (44 px rows and tap area, F-126), and the console's crumbs, back link, switches, quiet and small buttons, the
 * dialog close button and a person's header controls have tap areas larger than drawn. Custom profile fields and
 * Domains still need checking; Domain setup fails on phones only, on its 40 px "Yahel Admin home" and "Exit setup".
 */
export const adminConsoleScreensToFix: Screen[] = [
  consolePage('users', '/users', 'Users'),
  consolePage('users, invited', '/users?status=invited', 'Users'),
  consolePage('users, no match', '/users?q=zz', 'Users'),
  consolePage('users, in the design team', `/users?units=${units.design._id}`, 'Users'),
  consolePage('custom profile fields', '/users/fields', 'Custom profile fields'),
  consolePage('domains', '/domains', 'Domains'),
  consolePage('domain setup', '/setup', `Let’s set up ${northwind.otherDomain}`),
  consolePage('security', '/security', 'Security'),
  consolePage('apps', '/apps', 'Apps'),
];
