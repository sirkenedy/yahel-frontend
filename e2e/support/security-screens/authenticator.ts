import type { Page } from '@playwright/test';
import { credentials } from '../api';
import type { MockApiOptions } from '../api';
import { openSecurity, passConfirm } from '../security';
import type { SecurityScreen } from '../security';
import { appCode } from '../security-api';

// The second steps of 2-Step Verification: the authenticator app, backup codes, the Yahel prompt, and passkeys and
// security keys (Yahel Account boards 51 to 60, 64 to 71 and 77 to 79).

/** What the browser's passkey prompt does, in place of the real one a test can't operate. */
export type PasskeyPrompt = 'created' | 'cancelled' | 'exists' | 'unsupported';

/**
 * Replaces the browser's passkey prompts: making one answers with a new credential where it was asked for (this device,
 * another device, a security key), or is dismissed, or refuses because the device holds one of the account's already;
 * checking one answers with the newest of the account's passkeys. Each creation's chosen place is kept in
 * `window.passkeyPlaces`. Call before the first navigation.
 */
export async function stubPasskeyPrompt(page: Page, outcome: PasskeyPrompt = 'created') {
  await page.addInitScript((result) => {
    const bytes = (...values: number[]) => new Uint8Array(values).buffer;
    const places: (string | null)[] = [];
    Object.defineProperty(window, 'passkeyPlaces', { configurable: true, value: places });
    Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: result === 'unsupported' ? undefined : class PublicKeyCredential {} });
    const answer = () => new Promise((resolve) => setTimeout(resolve, 300));
    Object.defineProperty(navigator, 'credentials', {
      configurable: true,
      value: {
        create: async ({ publicKey }: { publicKey: { authenticatorSelection?: { authenticatorAttachment?: string }; hints?: string[] } }) => {
          const attachment = publicKey.authenticatorSelection?.authenticatorAttachment ?? null;
          places.push(publicKey.hints?.[0] ?? attachment);
          await answer();
          if (result === 'cancelled') throw new DOMException('The prompt was dismissed', 'NotAllowedError');
          if (result === 'exists') throw new DOMException('The device already holds one of these', 'InvalidStateError');
          const transports = publicKey.hints?.includes('hybrid') ? ['hybrid', 'internal'] : publicKey.hints?.includes('security-key') ? ['usb'] : ['internal'];
          return { rawId: bytes(9, 8, 7, places.length), authenticatorAttachment: attachment ?? 'platform', response: { clientDataJSON: bytes(4), attestationObject: bytes(5, 6), getTransports: () => transports } };
        },
        get: async ({ publicKey }: { publicKey: { allowCredentials?: { id: Uint8Array }[] } }) => {
          await answer();
          if (result === 'cancelled') throw new DOMException('The prompt was dismissed', 'NotAllowedError');
          const newest = publicKey.allowCredentials?.at(-1)?.id ?? new Uint8Array([1, 2, 3]);
          return { rawId: newest.slice().buffer, response: { clientDataJSON: bytes(4), authenticatorData: bytes(5), signature: bytes(6), userHandle: null } };
        },
      },
    });
  }, outcome);
}

/** Amara with 2-Step Verification on, her authenticator app as its only second step, and eight backup codes left. */
export const appOnly: MockApiOptions = { withoutPasskey: true, security: { [credentials.email]: { twoStepOn: true, authenticator: true, backupCodes: 8 } } };
/** Amara with no second step and no passkey. */
export const nothingYet: MockApiOptions = { withoutPasskey: true };

export const openAuthenticatorSetup = async (page: Page, options: MockApiOptions = nothingYet, button = 'Set up authenticator') => {
  const api = await openSecurity(page, 'two-step/authenticator', options);
  await page.getByRole('button', { name: button }).click();
  await passConfirm(page, api);
  await page.getByRole('dialog', { name: 'Set up authenticator app' }).getByRole('img', { name: 'QR code for your authenticator app' }).waitFor();
  return api;
};

export const openPasskeys = async (page: Page, options: MockApiOptions = nothingYet, prompt: PasskeyPrompt = 'created') => {
  await stubPasskeyPrompt(page, prompt);
  const api = await openSecurity(page, 'passkeys', options);
  await page.getByRole('heading', { level: 1, name: 'Passkeys and security keys' }).waitFor();
  return api;
};

export const openCreate = async (page: Page, prompt: PasskeyPrompt = 'created', options: MockApiOptions = nothingYet) => {
  const api = await openPasskeys(page, options, prompt);
  await page.getByRole('button', { name: 'Create a passkey' }).click();
  await passConfirm(page, api);
  await page.getByRole('dialog', { name: 'Create a passkey for your Yahel Account' }).waitFor();
  return api;
};

const madeHere = async (page: Page) => {
  await openCreate(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Create a passkey' }).click();
  await page.getByRole('dialog', { name: 'Passkey created' }).waitFor();
};

export const authenticatorScreens: SecurityScreen[] = [
  { board: '51-passkeys', name: 'security: passkeys, none yet', open: (page) => openPasskeys(page).then(() => page.getByRole('button', { name: 'Create a passkey' }).waitFor()) },
  { board: '52-passkey-create', name: 'security: create a passkey', open: (page) => openCreate(page).then(() => undefined) },
  {
    board: '54-passkey-other',
    name: 'security: create a passkey on another device',
    open: async (page) => {
      await openCreate(page);
      await page.getByRole('button', { name: 'Use another device' }).click();
      await page.getByRole('dialog', { name: 'Use another device' }).waitFor();
    },
  },
  {
    board: '55-passkey-key',
    name: 'security: create a passkey on a security key',
    open: async (page) => {
      await openCreate(page);
      await page.getByRole('button', { name: 'Use another device' }).click();
      await page.getByRole('button', { name: 'Use a security key instead' }).click();
      await page.getByRole('dialog', { name: 'Use a security key' }).waitFor();
    },
  },
  { board: '56-passkey-made', name: 'security: passkey created', open: madeHere },
  {
    board: '57-passkeys-set',
    name: 'security: passkeys, you’re all set',
    open: async (page) => {
      await madeHere(page);
      await page.getByRole('button', { name: 'Done' }).click();
      await page.getByRole('region', { name: 'You’re all set!' }).waitFor();
    },
  },
  {
    board: '58-passkey-try',
    name: 'security: try your passkey',
    open: async (page) => {
      await madeHere(page);
      await page.getByRole('button', { name: 'Done' }).click();
      await page.getByRole('button', { name: 'Try it out' }).click();
      await page.getByRole('dialog', { name: 'Try your passkey' }).waitFor();
    },
  },
  {
    board: '59-passkey-rename',
    name: 'security: rename a passkey',
    open: async (page) => {
      await openPasskeys(page, {});
      await page.getByRole('button', { name: 'Rename Passkey' }).click();
      await page.getByRole('dialog', { name: 'Passkey name' }).waitFor();
    },
  },
  {
    board: '60-passkey-exists',
    name: 'security: a passkey on this device already',
    open: async (page) => {
      await openCreate(page, 'exists', {});
      await page.getByRole('dialog').getByRole('button', { name: 'Create a passkey' }).click();
      await page.getByRole('dialog', { name: 'You already have a passkey on this device' }).waitFor();
    },
  },
  { board: '65-prompt-none', name: 'security: Yahel prompt, no phones yet', open: (page) => openSecurity(page, 'two-step/prompt').then(() => page.getByRole('heading', { name: 'No phones can get prompts yet' }).waitFor()) },
  { board: '66-authenticator', name: 'security: authenticator app, none yet', open: (page) => openSecurity(page, 'two-step/authenticator', nothingYet).then(() => page.getByRole('button', { name: 'Set up authenticator' }).waitFor()) },
  { board: '67-authenticator-scan', name: 'security: authenticator app, scan the QR code', open: (page) => openAuthenticatorSetup(page).then(() => undefined) },
  {
    board: '68-authenticator-key',
    name: 'security: authenticator app, can’t scan it',
    open: async (page) => {
      await openAuthenticatorSetup(page);
      await page.getByRole('button', { name: 'Can’t scan it?' }).click();
      await page.getByRole('dialog', { name: 'Can’t scan it?' }).waitFor();
    },
  },
  {
    board: '70-authenticator-wrong',
    name: 'security: authenticator app, wrong code',
    open: async (page) => {
      await openAuthenticatorSetup(page);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Enter the 6-digit code you see in the app').fill('000000');
      await page.getByText('That code didn’t work. Use the newest code from the app.').waitFor();
    },
  },
  {
    board: '71-authenticator-added',
    name: 'security: authenticator app added',
    open: async (page) => {
      await openAuthenticatorSetup(page);
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Enter the 6-digit code you see in the app').fill(appCode);
      await page.getByText('Added just now').waitFor();
    },
  },
  { board: '77-codes', name: 'security: backup codes, none yet', open: (page) => openSecurity(page, 'two-step/backup-codes', nothingYet).then(() => page.getByRole('button', { name: 'Get backup codes' }).waitFor()) },
  {
    board: '78-codes-list',
    name: 'security: backup codes, shown once',
    open: async (page) => {
      const api = await openSecurity(page, 'two-step/backup-codes', nothingYet);
      await page.getByRole('button', { name: 'Get backup codes' }).click();
      await passConfirm(page, api);
      await page.getByRole('list', { name: 'Your new backup codes' }).waitFor();
    },
  },
  {
    board: '79-codes-new',
    name: 'security: get new backup codes',
    open: async (page) => {
      await openSecurity(page, 'two-step/backup-codes', appOnly);
      await page.getByRole('button', { name: 'Get new codes' }).click();
      await page.getByRole('alertdialog', { name: 'Get new backup codes?' }).waitFor();
    },
  },
];
