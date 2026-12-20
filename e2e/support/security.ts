import type { Page } from '@playwright/test';
import { settled } from './accounts-screens';
import type { Screen } from './accounts-screens';
import { appCode, credentials } from './api';
import type { MockApiOptions } from './api';
import { openAccountPage } from './linked-apps';

/** Opens `page` of Security and sign-in (the shell), signed in to Amara's account. Resolves the mock. */
export const openSecurity = (page: Page, path = '', options: MockApiOptions = {}) => openAccountPage(page, `/security${path ? `/${path}` : ''}`, options);

/** Answers "Confirm it's you" with Amara's password. */
export async function confirmItsYou(page: Page, password = credentials.password) {
  const dialog = page.getByRole('dialog', { name: 'Confirm it’s you' });
  await dialog.getByLabel('Enter your password').fill(password);
  await dialog.getByRole('button', { name: 'Next' }).click();
}

/** The 2-Step Verification set-up from "Get started" to the backup codes. */
export async function setUpApp(page: Page) {
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByLabel('Enter your password').fill(credentials.password);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'How should we check it’s you?' }).waitFor();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Check it works' }).waitFor();
  await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('heading', { name: 'Save your backup codes' }).waitFor();
}

/** Amara with no passkey, so 2-Step Verification is off and its page opens on why to turn it on. */
const twoStepOff = { withoutPasskey: true };

/** Every screen of Security and sign-in, named by its board, for the accessibility and layout checks and the screenshots. */
export const securityPages: (Screen & { board: string })[] = [
  { board: '19-security', name: 'security: overview', open: (page) => openSecurity(page, '', { withoutPasskey: true }).then(() => page.getByRole('link', { name: /^iPhone 15/ }).waitFor()) },
  { board: '22-password', name: 'security: change password', open: (page) => openSecurity(page, 'password').then(() => page.getByLabel('New password', { exact: true }).fill('sunny mango river 42')) },
  { board: '23-two-step-why', name: 'security: 2-Step Verification, why', open: (page) => openSecurity(page, 'two-step', twoStepOff).then(() => page.getByRole('button', { name: 'Get started' }).waitFor()) },
  {
    board: '24-two-step-confirm',
    name: 'security: 2-Step Verification, confirm it’s you',
    open: async (page) => {
      await openSecurity(page, 'two-step', twoStepOff);
      await page.getByRole('button', { name: 'Get started' }).click();
      await page.getByLabel('Enter your password').waitFor();
    },
  },
  {
    board: '25-two-step-choose',
    name: 'security: 2-Step Verification, choose',
    open: async (page) => {
      await openSecurity(page, 'two-step', twoStepOff);
      await page.getByRole('button', { name: 'Get started' }).click();
      await page.getByLabel('Enter your password').fill(credentials.password);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('heading', { name: 'How should we check it’s you?' }).waitFor();
    },
  },
  {
    board: '27-two-step-app',
    name: 'security: 2-Step Verification, authenticator app with a short code',
    open: async (page) => {
      await openSecurity(page, 'two-step', twoStepOff);
      await page.getByRole('button', { name: 'Get started' }).click();
      await page.getByLabel('Enter your password').fill(credentials.password);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Enter the 6-digit code from the app').fill('12345');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByText('Enter the 6-digit code.').waitFor();
    },
  },
  {
    board: '28-two-step-codes',
    name: 'security: 2-Step Verification, backup codes',
    open: async (page) => {
      await openSecurity(page, 'two-step', twoStepOff);
      await setUpApp(page);
    },
  },
  {
    board: '29-two-step-on',
    name: 'security: 2-Step Verification, on',
    open: async (page) => {
      await openSecurity(page, 'two-step', twoStepOff);
      await setUpApp(page);
      await page.getByRole('checkbox', { name: 'I’ve saved my backup codes' }).check();
      await page.getByRole('button', { name: 'Done' }).click();
      await page.getByRole('heading', { name: '2-Step Verification is on' }).waitFor();
    },
  },
  { board: '30-two-step-manage', name: 'security: 2-Step Verification, manage', open: (page) => openSecurity(page, 'two-step', { authenticatorOn: [credentials.email] }).then(() => page.getByRole('button', { name: 'Get new backup codes' }).waitFor()) },
  {
    board: '30-two-step-off',
    name: 'security: 2-Step Verification, turn off',
    open: async (page) => {
      await openSecurity(page, 'two-step', { authenticatorOn: [credentials.email] });
      await page.getByRole('button', { name: 'Turn off' }).click();
      await page.getByRole('dialog', { name: 'Turn off 2-Step Verification?' }).waitFor();
    },
  },
  { board: '31-passkeys', name: 'security: passkeys', open: (page) => openSecurity(page, 'passkeys').then(() => page.getByRole('heading', { name: 'Your passkeys' }).waitFor()) },
  {
    board: '24-confirm-dialog',
    name: 'security: confirm it’s you',
    open: async (page) => {
      await openSecurity(page, 'passkeys');
      await page.getByRole('button', { name: /^Remove/ }).first().click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
      await page.getByRole('dialog', { name: 'Confirm it’s you' }).waitFor();
    },
  },
  { board: '33-recovery-email', name: 'security: recovery email', open: (page) => openSecurity(page, 'recovery-email', { recoveryEmail: 'a***@mail.example' }).then(() => page.getByRole('button', { name: 'Change' }).waitFor()) },
  {
    board: '16-recovery-phone',
    name: 'security: recovery phone, add a number',
    open: async (page) => {
      await openSecurity(page, 'recovery-phone');
      await page.getByRole('button', { name: 'Add a phone number' }).click();
      await page.getByLabel('Mobile number').waitFor();
    },
  },
  { board: '34-devices', name: 'security: your devices', open: (page) => openSecurity(page, 'devices').then(() => page.getByRole('link', { name: /^Windows PC/ }).waitFor()) },
  { board: '35-device', name: 'security: was this you?', open: (page) => openSecurity(page, 'devices/client-windows').then(() => page.getByRole('region', { name: 'Was this you?' }).waitFor()) },
  {
    board: '36-not-me',
    name: 'security: not you, secure your account',
    open: async (page) => {
      await openSecurity(page, 'devices/client-windows');
      await page.getByRole('button', { name: 'No, secure my account' }).click();
      await page.getByRole('dialog', { name: 'Let’s secure your account' }).or(page.getByRole('alertdialog', { name: 'Let’s secure your account' })).waitFor();
    },
  },
];

export const securityScreens: Screen[] = securityPages.map(({ name, open }) => ({
  name,
  open: async (page) => {
    await open(page);
    await settled(page);
  },
}));
