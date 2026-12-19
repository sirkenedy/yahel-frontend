import type { Page } from '@playwright/test';
import { openEmailStep } from './accounts';
import { credentials, takenAddress } from './api';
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
