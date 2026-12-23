import type { Page } from '@playwright/test';
import { credentials } from '../api';
import type { MockApi, MockApiOptions } from '../api';
import type { MockPhone } from '../security-api';
import { openSecurity, passConfirm } from '../security';
import type { SecurityScreen } from '../security';

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

/** Board 76's phones: the first, ready, and a backup added an hour ago, still in its security delay. */
export const boardPhones = (): MockPhone[] => [
  { id: 'ph-first', number: '+2348035550142', first: true, addedAt: at(-24 * 30), usableAt: at(-24 * 29) },
  { id: 'ph-backup', number: '+2349051112233', first: false, addedAt: at(-1), usableAt: at(23) },
];

export const withPhones = (setup: { twoStepOn?: boolean; phones?: MockPhone[]; recoveryPhone?: string } = {}): MockApiOptions => ({
  security: { [credentials.email]: { phones: setup.phones ?? boardPhones(), twoStepOn: setup.twoStepOn ?? false, ...(setup.recoveryPhone ? { recoveryPhone: setup.recoveryPhone } : {}) } },
});

/** Opens the 2-Step phones' "Add a phone number" dialog, past "Confirm it's you". */
export async function openAddPhone(page: Page, options: MockApiOptions = {}): Promise<MockApi> {
  const api = await openSecurity(page, 'two-step/phones', options);
  await page.getByRole('button', { name: /^Add (phone number|a backup 2-Step Verification phone)$/ }).click();
  await passConfirm(page, api);
  await page.getByRole('dialog', { name: 'Add a phone number' }).waitFor();
  return api;
}

/** Opens the recovery phone's dialog, past "Confirm it's you". */
export async function openAddRecoveryPhone(page: Page, options: MockApiOptions = {}): Promise<MockApi> {
  const api = await openSecurity(page, 'recovery-phone', options);
  await page.getByRole('button', { name: 'Add recovery phone' }).click();
  await passConfirm(page, api);
  await page.getByRole('dialog', { name: 'Add recovery phone' }).waitFor();
  return api;
}

/** Picks the country of the phone dialog by searching for it. */
export async function pickCountry(page: Page, search: string, name: RegExp) {
  await page.getByRole('combobox', { name: /^Country/ }).click();
  await page.getByRole('textbox', { name: 'Search countries' }).fill(search);
  await page.getByRole('option', { name }).click();
}

/** Amara as board 35 draws her: a recovery email set but not verified. */
export const unverifiedEmail = { withoutPasskey: true, unverifiedRecoveryEmail: 'a***@mail.example' };

export const phonesScreens: SecurityScreen[] = [
  { board: '16-recovery-phone', name: 'security: recovery phone, none yet', open: (page) => openSecurity(page, 'recovery-phone').then(() => page.getByRole('button', { name: 'Add recovery phone' }).waitFor()) },
  {
    board: '17-recovery-phone-country',
    name: 'security: add recovery phone, pick a country',
    open: async (page) => {
      await openAddRecoveryPhone(page);
      await page.getByRole('combobox', { name: /^Country/ }).click();
      await page.getByRole('textbox', { name: 'Search countries' }).fill('g');
    },
  },
  { board: '18-recovery-phone-added', name: 'security: recovery phone added', open: (page) => openSecurity(page, 'recovery-phone', withPhones({ recoveryPhone: '+2348035550142' })).then(() => page.getByRole('heading', { name: 'Your recovery phone' }).waitFor()) },
  {
    board: '35-recovery-email-code',
    name: 'security: recovery email, enter the code',
    open: async (page) => {
      const api = await openSecurity(page, 'recovery-email', unverifiedEmail);
      await page.getByRole('button', { name: 'Send code' }).click();
      await passConfirm(page, api);
      await page.getByRole('textbox', { name: 'Recovery email' }).fill('amara.o@mail.example');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('dialog', { name: 'Enter the code' }).waitFor();
      await page.keyboard.type('48');
    },
  },
  { board: '72-phones', name: 'security: 2-Step phones, none yet', open: (page) => openSecurity(page, 'two-step/phones').then(() => page.getByRole('button', { name: 'Add phone number' }).waitFor()) },
  {
    board: '73-phone-add',
    name: 'security: add a 2-Step phone',
    open: async (page) => {
      await openAddPhone(page);
      await page.getByRole('textbox', { name: 'Phone number' }).fill('803 555 0142');
    },
  },
  {
    board: '74-phone-country',
    name: 'security: add a 2-Step phone, pick a country',
    open: async (page) => {
      await openAddPhone(page);
      await page.getByRole('combobox', { name: /^Country/ }).click();
      await page.getByRole('listbox').waitFor();
    },
  },
  {
    board: '75-phone-confirm',
    name: 'security: confirm your phone number',
    open: async (page) => {
      await openAddPhone(page);
      await pickCountry(page, 'nigeria', /Nigeria/);
      await page.getByRole('textbox', { name: 'Phone number' }).fill('803 555 0142');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('dialog', { name: 'Confirm your phone number' }).waitFor();
    },
  },
  { board: '76-phones-list', name: 'security: 2-Step phones, first and backup', open: (page) => openSecurity(page, 'two-step/phones', withPhones()).then(() => page.getByRole('heading', { name: 'Other numbers Yahel can use' }).waitFor()) },
];
