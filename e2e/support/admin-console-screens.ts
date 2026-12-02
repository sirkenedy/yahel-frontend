import type { Page } from '@playwright/test';
import type { Screen } from './accounts-screens';
import { settled } from './accounts-screens';
import { openAdminConsole } from './admin-console';
import { northwind, people, units } from './admin-console-fixtures';

/** Opens a console page as Amara and hands it over once its heading is `heading`, its data has loaded and its entrance has finished. */
const consolePage = (name: string, path: string, heading: string | RegExp): Screen => ({
  name: `admin console ${name}`,
  open: async (page: Page) => {
    await openAdminConsole(page, path);
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    await page.locator('.ws-skeleton').first().waitFor({ state: 'detached' });
    await settled(page);
  },
});

/**
 * The Admin console's screens in the accessibility and layout checks (`quality.spec.ts`), signed in as Amara with
 * Northwind Studio's six people (`admin-console-fixtures.ts`). A screen joins once it passes on every project.
 */
export const adminConsoleScreens: Screen[] = [];

/**
 * Screens that pass the accessibility check in every theme but not yet the layout check, kept ready for the
 * slices that fix them: each moves into `adminConsoleScreens` once it passes. On phones every console page fails,
 * because the side menu's links are 32 to 36 px tall (the 44 px minimum applies there) and its footer toggle 30 px.
 * On desktop the person pages, Add people and Custom profile fields fail on the 18 px "Users" crumb, and the
 * Security tab on its 26 px "Ask for a new password at next sign-in" checkbox. Domain setup fails on phones only,
 * on its 40 px "Yahel Admin home" and "Exit setup".
 */
export const adminConsoleScreensToFix: Screen[] = [
  consolePage('home', '/', 'Welcome, Amara'),
  consolePage('users', '/users', 'Users'),
  consolePage('users, invited', '/users?status=invited', 'Users'),
  consolePage('users, no match', '/users?q=zz', 'Users'),
  consolePage('users, in the design team', `/users?units=${units.design._id}`, 'Users'),
  consolePage('person', `/users/${people.kofi._id}`, 'Kofi Mensah'),
  consolePage('person, invited', `/users/${people.tunde._id}`, 'Tunde Bakare'),
  consolePage('person, suspended', `/users/${people.ngozi._id}`, 'Ngozi Adeyemi'),
  consolePage('person, guest', `/users/${people.chidi._id}`, 'Chidi Eze'),
  consolePage('person, yourself', `/users/${people.amara._id}`, 'Amara Okafor'),
  consolePage('person, security', `/users/${people.kofi._id}?tab=security`, 'Kofi Mensah'),
  consolePage('person, activity', `/users/${people.kofi._id}?tab=activity`, 'Kofi Mensah'),
  consolePage('add people', '/users/add', 'Add people'),
  consolePage('custom profile fields', '/users/fields', 'Custom profile fields'),
  consolePage('domains', '/domains', 'Domains'),
  consolePage('domain setup', '/setup', `Let’s set up ${northwind.otherDomain}`),
  consolePage('billing', '/billing', 'Billing'),
  consolePage('security', '/security', 'Security'),
  consolePage('apps', '/apps', 'Apps'),
];
