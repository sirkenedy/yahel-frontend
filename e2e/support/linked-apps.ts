import type { Page } from '@playwright/test';
import { settled } from './accounts-screens';
import type { Screen } from './accounts-screens';
import { credentials, mockApi } from './api';
import type { MockApi, MockApiOptions } from './api';

/** Opens `path` of Yahel Account in the shell, signed in to Amara's account, as at `/u/<slot>/account/...`. */
export async function signInTo(page: Page, api: MockApi, path = '/account/linked-apps') {
  const slot = api.signInAs(credentials.email);
  await page.goto(`/u/${slot}${path}`);
  await page.getByRole('heading', { level: 1 }).waitFor();
}

/** Stands in for the backend, then opens `path` of Yahel Account signed in. Resolves the mock. */
export async function openAccountPage(page: Page, path = '/account/linked-apps', options: MockApiOptions = {}) {
  const api = await mockApi(page, options);
  await signInTo(page, api, path);
  return api;
}

/** Opens an app's page from the list, as a person does. Resolves the mock. */
export async function openApp(page: Page, name: string, options: MockApiOptions = {}) {
  const api = await openAccountPage(page, '/account/linked-apps', options);
  await page.getByRole('link', { name: new RegExp(`^${name}`) }).click();
  await page.getByRole('heading', { level: 1, name }).waitFor();
  return api;
}

/** Every screen of Linked apps, for the accessibility and layout checks (`quality.spec.ts`). */
const linkedAppsPages: Screen[] = [
  { name: 'linked apps: sign in with Yahel', open: (page) => openAccountPage(page).then(() => page.getByRole('link', { name: /^Kanban Cloud/ }).waitFor()) },
  {
    name: 'linked apps: access to your data, mail',
    open: async (page) => {
      await openAccountPage(page);
      await page.getByRole('tab', { name: /^Access to your data/ }).click();
      await page.getByRole('button', { name: 'Mail', exact: true }).click();
    },
  },
  { name: 'linked apps: an app that reads your email', open: (page) => openApp(page, 'Market Ledger').then(() => undefined) },
  { name: 'linked apps: an app you sign in to', open: (page) => openApp(page, 'Kanban Cloud').then(() => undefined) },
  {
    name: 'linked apps: remove access',
    open: async (page) => {
      await openApp(page, 'Market Ledger');
      await page.getByRole('button', { name: 'Remove access' }).first().click();
      await page.getByRole('alertdialog', { name: 'Remove Market Ledger’s access?' }).waitFor();
    },
  },
  {
    name: 'linked apps: stop using Sign in with Yahel',
    open: async (page) => {
      await openApp(page, 'Lagos Rides');
      await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
      await page.getByRole('alertdialog', { name: 'Stop using Sign in with Yahel?' }).waitFor();
    },
  },
  {
    name: 'linked apps: remove all, failed',
    open: async (page) => {
      const api = await openApp(page, 'Kanban Cloud');
      api.failNext('/v1/me/linked-apps/kanban-cloud', 503);
      await page.getByRole('button', { name: 'Remove all connections' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remove all' }).click();
      await page.getByRole('alertdialog').getByRole('alert').waitFor();
    },
  },
  { name: 'linked apps: none yet', open: (page) => openAccountPage(page, '/account/linked-apps', { linkedApps: [] }).then(() => page.getByRole('heading', { name: 'You haven’t linked any apps yet' }).waitFor()) },
];

export const linkedAppsScreens: Screen[] = linkedAppsPages.map(({ name, open }) => ({
  name,
  open: async (page) => {
    await open(page);
    await settled(page);
  },
}));
