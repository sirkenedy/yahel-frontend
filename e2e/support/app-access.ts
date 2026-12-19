import type { Page } from '@playwright/test';
import { openEmailStep, visit } from './accounts';
import type { Screen } from './accounts-screens';
import { credentials, mockApi, outsideApps, takenAddress } from './api';
import type { OutsideApp } from './api';

/** A personal account the mock knows: an outside app may ask it for more than basic sign-in. */
export const personalAccount = { email: takenAddress, password: 'Harmattan-in-Ibadan-88' };
/** A member of Northwind Studio: its organisation hasn't approved any outside app. */
export const workAccount = credentials;

/** Where an app's authorize redirect sends the browser. */
export const forApp = (app: { id: string }) => `/signin?for=oauth&request=${app.id}`;

/** Signs in for an app with a password, from the chooser's "Use another account", as someone new to this browser does. */
export async function signInForApp(page: Page, app: OutsideApp, account = personalAccount) {
  await openEmailStep(page, `?for=oauth&request=${app.id}`);
  await page.getByLabel('Email').fill(account.email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('heading', { name: 'Enter your password' }).waitFor();
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Next' }).click();
}

/** Signs in for the app and waits for the screen whose heading is given. */
export async function openAppAccess(page: Page, app: OutsideApp, heading: string | RegExp, account = personalAccount) {
  await signInForApp(page, app, account);
  await page.getByRole('heading', { level: 1, name: heading }).waitFor();
}

const several = outsideApps.several;
const unverified = outsideApps.unverified;
const toUnsafeConsent = async (page: Page) => {
  await openAppAccess(page, unverified, 'Yahel hasn’t checked this app');
  await page.getByRole('button', { name: 'Advanced' }).click();
};

/** Every screen of an outside app's sign-in, for the accessibility and layout checks (`quality.spec.ts`). */
export const appAccessScreens: Screen[] = [
  {
    name: 'app access: choose an account',
    open: async (page) => {
      await visit(page, forApp(several));
      await page.getByRole('heading', { name: 'Choose an account' }).waitFor();
    },
  },
  { name: 'app access: sign in to the app', open: (page) => openAppAccess(page, outsideApps.signInOnly, 'Sign in to Kanban Cloud') },
  { name: 'app access: consent, nothing ticked', open: (page) => openAppAccess(page, several, 'Kanban Cloud wants access to your Yahel Account') },
  {
    name: 'app access: consent, some ticked',
    open: async (page) => {
      await openAppAccess(page, several, 'Kanban Cloud wants access to your Yahel Account');
      await page.getByRole('checkbox', { name: 'See your calendars and events' }).check();
    },
  },
  {
    name: 'app access: the app’s details',
    open: async (page) => {
      await openAppAccess(page, several, 'Kanban Cloud wants access to your Yahel Account');
      await page.getByRole('button', { name: 'Kanban Cloud' }).click();
      await page.getByRole('dialog', { name: 'Kanban Cloud' }).waitFor();
    },
  },
  {
    name: 'app access: signing in',
    open: async (page) => {
      await page.route(`**/api/v1/oauth2/requests/${outsideApps.signInOnly.id}/approve`, () => new Promise(() => undefined));
      await openAppAccess(page, outsideApps.signInOnly, 'Sign in to Kanban Cloud');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('heading', { name: 'Signing you in to Kanban Cloud' }).waitFor();
    },
  },
  { name: 'app access: not checked by Yahel', open: (page) => openAppAccess(page, unverified, 'Yahel hasn’t checked this app') },
  { name: 'app access: not checked by Yahel, Advanced open', open: toUnsafeConsent },
  {
    name: 'app access: consent for an app not checked by Yahel',
    open: async (page) => {
      await toUnsafeConsent(page);
      await page.getByRole('button', { name: 'Go to Notetaker Pro (unsafe)' }).click();
      await page.getByRole('heading', { level: 1, name: 'Notetaker Pro wants access to your Yahel Account' }).waitFor();
    },
  },
  {
    name: 'app access: more access',
    open: async (page) => {
      await mockApi(page, { oauthGrants: { [personalAccount.email]: { [several.clientId]: ['openid', 'email', 'profile', 'calendar.read'] } } });
      await openAppAccess(page, several, 'Kanban Cloud wants more access to your Yahel Account');
    },
  },
  { name: 'app access: blocked by the organisation', open: (page) => openAppAccess(page, unverified, 'Access blocked: Northwind Studio hasn’t approved Notetaker Pro', workAccount) },
  {
    name: 'app access: the app’s request isn’t valid',
    open: async (page) => {
      await visit(page, `/oauth/error?error=redirect_uri_mismatch&client_id=kc-41f2a9&redirect_uri=${encodeURIComponent('https://kanbancloud.example/auth/back2')}`);
      await page.getByRole('button', { name: 'Error details' }).click();
    },
  },
];
