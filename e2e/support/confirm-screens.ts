import type { Page } from '@playwright/test';
import type { Screen } from './accounts-screens';
import { appUrl, openCodeStep, signInWithPassword, stubPasskeys } from './accounts';
import { credentials, longNamedProfile, mockApi, twoStepCredentials } from './api';
import type { MockPhone } from './api';
import { everyWay, openChallenge } from './confirm';

const heading = (page: Page, name: string) => page.getByRole('heading', { name }).waitFor();
const chooseWay = async (page: Page, way: RegExp) => {
  await openChallenge(page, everyWay);
  await page.getByRole('link', { name: 'Try another way' }).click();
  await page.getByRole('link', { name: way }).click();
};

const readyPhone: MockPhone = { id: 'phone-1', number: '+2348031230142', first: true, addedAt: '2026-11-01T09:00:00.000Z', usableAt: '2026-11-02T09:00:00.000Z' };

const openOffer = async (page: Page, outcome: 'success' | 'waiting') => {
  await stubPasskeys(page, outcome);
  await mockApi(page, { withoutPasskey: true, passkeyOffer: true });
  await signInWithPassword(page);
  await heading(page, 'Simplify your sign-in.');
};

/**
 * "Confirm it's you" (sign-in boards 12 to 19), the text-code step drawn like board 17, and its whole-screen states;
 * "Simplify your sign-in" (boards 20 and 21); and "One more step." by passkey (by text is `accounts code, part filled, text sent`). Part of `accountsScreens`,
 * so each is checked at 200% text and right to left as well.
 */
export const confirmScreens: Screen[] = [
  { name: 'confirm: passkey', open: (page) => openChallenge(page, { passkeyOnThisDevice: true }).then(() => heading(page, 'Use your passkey to confirm it’s really you.')) },
  {
    name: 'confirm: waiting for the passkey',
    open: async (page) => {
      await openChallenge(page, { passkeyOnThisDevice: true, passkeys: 'waiting' });
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByText('Waiting for this device').waitFor();
    },
  },
  {
    name: 'confirm: try another way',
    open: async (page) => {
      await openChallenge(page, everyWay);
      await page.getByRole('link', { name: 'Try another way' }).click();
      await heading(page, 'Choose how you want to confirm it’s you.');
    },
  },
  { name: 'confirm: password', open: (page) => openChallenge(page).then(() => heading(page, 'Enter your password.')) },
  { name: 'confirm: password, long name and address', open: (page) => openChallenge(page, { email: longNamedProfile.email }).then(() => heading(page, 'Enter your password.')) },
  { name: 'confirm: authenticator code', open: (page) => chooseWay(page, /^Get a code from your authenticator app/).then(() => heading(page, 'Enter a code from your authenticator app.')) },
  {
    name: 'confirm: text code',
    open: async (page) => {
      await chooseWay(page, /^Get a code by text message/);
      await page.getByRole('button', { name: 'Send code' }).click();
      await heading(page, 'Enter the code we texted you.');
    },
  },
  { name: 'confirm: backup code', open: (page) => chooseWay(page, /^Enter a backup code/).then(() => heading(page, 'Enter one of your backup codes.')) },
  {
    name: 'confirm: verified',
    open: async (page) => {
      await openChallenge(page);
      // Held on "You're verified": the way back to Yahel Account never answers.
      await page.route(`${appUrl}**`, () => new Promise(() => undefined));
      await page.getByLabel('Password', { exact: true }).fill(credentials.password);
      await page.getByRole('button', { name: 'Next' }).click();
      await heading(page, 'You’re verified.');
    },
  },
  {
    name: 'confirm: expired',
    open: async (page) => {
      const { api, id } = await openChallenge(page);
      await heading(page, 'Enter your password.');
      api.security.challenges.delete(id);
      await page.reload();
      await heading(page, 'This confirmation has expired.');
    },
  },
  { name: 'sign-in: simplify your sign-in', open: (page) => openOffer(page, 'success') },
  {
    name: 'sign-in: creating a passkey',
    open: async (page) => {
      await openOffer(page, 'waiting');
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByText('Creating your passkey').waitFor();
    },
  },
  {
    name: 'sign-in: one more step, by passkey',
    open: async (page) => {
      await stubPasskeys(page, 'success');
      await mockApi(page, { passkeysFor: [twoStepCredentials.email], security: { [twoStepCredentials.email]: { twoStepOn: true, backupCodes: 2, phones: [readyPhone] } } });
      await openCodeStep(page);
      await page.getByRole('button', { name: 'Use your passkey' }).waitFor();
    },
  },
  { name: 'confirm: signed out', open: (page) => openChallenge(page, { signedOut: true }).then(() => heading(page, 'You’re signed out of this account.')) },
];

