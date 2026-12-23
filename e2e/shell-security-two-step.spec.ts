import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { credentials, signInCredentialId } from './support/api';
import type { MockApi } from './support/api';
import { openSecurity, passConfirm } from './support/security';
import { appCode, firstBackupCode } from './support/security-api';
import { appOnly, nothingYet, openAuthenticatorSetup, openCreate, openPasskeys } from './support/security-screens/authenticator';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });
const lastChallenge = (api: MockApi) => calls(api, 'POST', '/v1/me/confirm/challenges').at(-1)?.body;
const codeField = (page: Page) => page.getByLabel('Enter the 6-digit code you see in the app');
const placesAsked = (page: Page) => page.evaluate(() => (window as unknown as { passkeyPlaces: (string | null)[] }).passkeyPlaces);
/** The passkey the prompt stand-in makes first, as the server names it. */
const firstMade = 'CQgHAQ';

test.describe('shell: the authenticator app', () => {
  test('sets it up after Confirm it’s you: the QR code, the key for typing, a wrong code, then the right one, and the first app’s backup codes once', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/authenticator', nothingYet);
    await expect(page.getByText('Instead of waiting for text messages, get codes from an authenticator app.')).toBeVisible();
    await page.getByRole('button', { name: 'Set up authenticator' }).click();
    const sentTo = await passConfirm(page, api);
    expect(sentTo.searchParams.get('do')).toBe('authenticator');
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\/authenticator\?confirmed=[\w-]{16,}$/) });

    // Back from confirming, the secret is fetched by itself and the set-up opens.
    const setup = page.getByRole('dialog', { name: 'Set up authenticator app' });
    await expect(setup.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
    await expect(setup.getByRole('listitem')).toHaveText(['In your authenticator app, tap +', 'Choose Scan a QR code']);
    await setup.getByRole('button', { name: 'Can’t scan it?' }).click();
    const key = page.getByRole('dialog', { name: 'Can’t scan it?' });
    await expect(key).toContainText('jbsw y3dp ehpk 3pxp');
    await expect(key.getByRole('listitem')).toHaveCount(4);
    await key.getByRole('button', { name: 'Next' }).click();

    await expect(codeField(page)).toBeFocused();
    await codeField(page).fill('000000');
    await expect(page.getByText('That code didn’t work. Use the newest code from the app.')).toBeVisible();
    // Back goes to the key the person came from.
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Can’t scan it?' })).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await codeField(page).fill(appCode);

    await expect(toast(page, 'Authenticator added. You can now use codes from the app.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Added just now')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change authenticator app' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your new backup codes' }).getByRole('listitem')).toHaveCount(10);
    await expect(page.getByRole('list', { name: 'Your new backup codes' })).toContainText(firstBackupCode);
    expect(calls(api, 'POST', '/v1/me/mfa/totp/confirm').map((call) => call.body)).toEqual([{ code: '000000' }, { code: appCode }]);
  });

  test('a code too short is told at the field and not sent; Cancel puts the set-up away', async ({ page }) => {
    const api = await openAuthenticatorSetup(page);
    await page.getByRole('button', { name: 'Next' }).click();
    await codeField(page).fill('1234');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByText('Enter all 6 digits.')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Set up authenticator' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/totp/confirm')).toHaveLength(0);
  });

  test('changing the app while 2-Step Verification is on confirms with a second step, and keeps the codes', async ({ page }) => {
    const api = await openAuthenticatorSetup(page, { security: { [credentials.email]: { twoStepOn: true, authenticator: true, backupCodes: 8 } } }, 'Change authenticator app');
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\/authenticator\?confirmed=[\w-]{16,}$/), secondStep: true });
    await page.getByRole('button', { name: 'Next' }).click();
    await codeField(page).fill(appCode);
    await expect(toast(page, 'Authenticator changed. Codes from your old app no longer work.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your new backup codes' })).toHaveCount(0);
  });

  test('removing the only second step asks first, says 2-Step Verification turns off, and does so', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/authenticator', appOnly);
    await page.getByRole('button', { name: 'Remove authenticator' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove authenticator?' });
    await expect(dialog).toContainText('Codes from your authenticator app will stop working for this account.');
    await expect(dialog).toContainText('This is your only second step, so 2-Step Verification will turn off.');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await passConfirm(page, api);
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\/authenticator\?confirmed=[\w-]{16,}$/), secondStep: true });
    await expect(toast(page, 'Authenticator removed. 2-Step Verification is now off.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set up authenticator' })).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/me/mfa/totp')).toHaveLength(2);
  });

  test('removing it beside another step leaves 2-Step Verification on', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/authenticator', { security: { [credentials.email]: { twoStepOn: true, authenticator: true } } });
    await page.getByRole('button', { name: 'Remove authenticator' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove authenticator?' });
    await expect(dialog).not.toContainText('2-Step Verification will turn off');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'Authenticator removed.')).toBeVisible();
  });
});

test.describe('shell: backup codes', () => {
  test('makes ten codes after Confirm it’s you and shows them once, with Print and Download', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/backup-codes', nothingYet);
    await expect(page.getByText('Print or save a list of one-time codes you can use to sign in if you lose your phone.')).toBeVisible();
    await page.getByRole('button', { name: 'Get backup codes' }).click();
    const sentTo = await passConfirm(page, api);
    expect(sentTo.searchParams.get('do')).toBe('backup-codes');

    await expect(toast(page, 'Backup codes created. Print or download them now.')).toBeVisible();
    const codes = page.getByRole('list', { name: 'Your new backup codes' });
    await expect(codes.getByRole('listitem')).toHaveCount(10);
    await expect(codes.getByRole('listitem').first()).toHaveText(firstBackupCode);
    await expect(page.getByText('10 backup codes left')).toBeVisible();
    await expect(page.getByText('Created just now')).toBeVisible();
    await expect(page.getByText('Each code works once. Save them now: you won’t see these codes again.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Print codes' })).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download codes' }).click();
    expect((await download).suggestedFilename()).toBe('yahel-backup-codes.txt');

    // Codes are kept hashed: once the page goes, only the count and the day are left.
    await page.reload();
    await expect(page.getByText('10 backup codes left')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your new backup codes' })).toHaveCount(0);
    await expect(page.getByText('Codes are shown only once, when they’re made. If you’ve lost yours, get new codes.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/backup-codes/regenerate')).toHaveLength(2);
  });

  test('getting new codes asks first and, while 2-Step Verification is on, confirms with a second step', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/backup-codes', appOnly);
    await expect(page.getByText('8 backup codes left')).toBeVisible();
    await page.getByRole('button', { name: 'Get new codes' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Get new backup codes?' });
    await expect(dialog).toContainText('Your old codes stop working straight away.');
    await dialog.getByRole('button', { name: 'Get new codes' }).click();
    await passConfirm(page, api);
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\/backup-codes\?confirmed=[\w-]{16,}$/), secondStep: true });
    await expect(toast(page, 'New codes created. Your old codes no longer work.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your new backup codes' }).getByRole('listitem')).toHaveCount(10);
    await expect(page.getByText('10 backup codes left')).toBeVisible();
  });

  test('deleting them asks first, then confirms it’s you and leaves a way to get new ones', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/backup-codes', appOnly);
    await page.getByRole('button', { name: 'Delete codes' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete your backup codes?' });
    await expect(dialog).toContainText('None of your codes will work.');
    // Backup codes are never a second step, so deleting them doesn't turn 2-Step Verification off.
    await expect(dialog).not.toContainText('2-Step Verification will turn off');
    await dialog.getByRole('button', { name: 'Delete' }).click();
    const sentTo = await passConfirm(page, api);
    expect(sentTo.searchParams.get('do')).toBe('backup-codes-remove');
    await expect(toast(page, 'Backup codes deleted.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toBeVisible();
  });

  test('a failure is told in the dialog, with a way to try again', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/backup-codes', appOnly);
    api.security.signedIn(credentials.email, 'secondStep');
    api.failNext('/v1/me/mfa/backup-codes', 503);
    await page.getByRole('button', { name: 'Delete codes' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete your backup codes?' });
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('That didn’t go through. Check your connection and try again.');
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(toast(page, 'Backup codes deleted.')).toBeVisible();
  });
});

test.describe('shell: the Yahel prompt', () => {
  test('with no phone to prompt, says how to get one, and that the Yahel app isn’t out yet', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/prompt');
    await expect(page.getByText('When you sign in on a new device, Yahel can send a prompt to every phone where you’re already signed in.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No phones can get prompts yet' })).toBeVisible();
    await expect(page.getByText('Sign in to a Yahel app, like Yahel Mail, on your phone. It shows up here straight away.')).toBeVisible();
    await page.getByRole('button', { name: 'Get the Yahel app' }).click();
    const dialog = page.getByRole('dialog', { name: 'Get the Yahel app' });
    await expect(dialog).toContainText('The Yahel apps for phones aren’t out yet.');
    await dialog.getByRole('button', { name: 'Close' }).last().click();
    await expect(dialog).toBeHidden();
    expect(calls(api, 'GET', '/v1/me/two-step/prompt-phones')).toHaveLength(1);
  });
});

test.describe('shell: passkeys and security keys', () => {
  test('lists each passkey with its name, when it was made and last used, and renames one', async ({ page }) => {
    const api = await openPasskeys(page, {});
    const list = page.getByText('Your devices').locator('..');
    await expect(list).toContainText('Passkey');
    await expect(list).toContainText('Created: 1 Nov');
    await expect(list).toContainText('Last used: not yet');

    await page.getByRole('button', { name: 'Rename Passkey' }).click();
    const dialog = page.getByRole('dialog', { name: 'Passkey name' });
    await expect(dialog.getByLabel('Name')).toBeFocused();
    await dialog.getByLabel('Name').fill('   ');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('Enter a name.')).toBeVisible();
    await dialog.getByLabel('Name').fill('Work MacBook and more than twenty');
    await expect(dialog.getByLabel('Name')).toHaveValue('Work MacBook and mor');
    await dialog.getByLabel('Name').fill('Work MacBook');
    await expect(dialog.getByText('12/20')).toBeVisible();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(toast(page, 'Passkey renamed.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rename Work MacBook' })).toBeVisible();
    expect(calls(api, 'PATCH', `/v1/auth/passkey/${signInCredentialId}`).map((call) => call.body)).toEqual([{ name: 'Work MacBook' }]);
    // No "Confirm it's you" for a name.
    expect(calls(api, 'POST', '/v1/me/confirm/challenges')).toHaveLength(0);
  });

  test('creates one on this device after Confirm it’s you, opening the device’s prompt in the press, then tries it out', async ({ page }) => {
    const api = await openCreate(page);
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/passkeys\?confirmed=[\w-]{16,}$/) });
    const create = page.getByRole('dialog', { name: 'Create a passkey for your Yahel Account' });
    await expect(create).toContainText('The passkey is saved on MacBook Pro. To use your phone or a security key instead, choose Use another device.');
    await create.getByRole('button', { name: 'Create a passkey' }).click();

    const made = page.getByRole('dialog', { name: 'Passkey created' });
    await expect(made).toContainText('You can now use MacBook Pro to check it’s you. Yahel will still ask for your password first.');
    expect(await placesAsked(page)).toEqual(['client-device']);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish').map((call) => call.body)).toEqual([expect.objectContaining({ deviceName: 'MacBook Pro', response: expect.objectContaining({ authenticatorAttachment: 'platform' }) })]);
    await made.getByRole('button', { name: 'Done' }).click();

    const allSet = page.getByRole('region', { name: 'You’re all set!' });
    await expect(allSet).toContainText('Next time Yahel asks for your second step on MacBook Pro, use your fingerprint, face or screen lock.');
    await expect(page.getByRole('button', { name: 'Rename MacBook Pro' })).toBeVisible();
    await allSet.getByRole('button', { name: 'Try it out' }).click();
    const tried = page.getByRole('dialog', { name: 'Try your passkey' });
    await expect(tried).toContainText('It works. Next time you sign in on a new device, use this instead of a code.');
    await tried.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Last used: just now')).toBeVisible();
    expect(calls(api, 'POST', '/v1/auth/passkey/test/finish').map((call) => (call.body as { response: { id: string } }).response.id)).toEqual([firstMade]);

    await allSet.getByRole('button', { name: 'Close' }).click();
    await expect(allSet).toBeHidden();
  });

  test('creates one on another device, which the browser reaches by its QR code', async ({ page }) => {
    const api = await openCreate(page);
    await page.getByRole('button', { name: 'Use another device' }).click();
    const other = page.getByRole('dialog', { name: 'Use another device' });
    await expect(other).toContainText('The passkey is saved on that device. Keep it close to this one, with Bluetooth on.');
    await other.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('dialog', { name: 'Create a passkey for your Yahel Account' }).getByRole('button', { name: 'Use another device' }).click();
    await page.getByRole('dialog', { name: 'Use another device' }).getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('dialog', { name: 'Passkey created' })).toContainText('You can now use your phone or tablet to check it’s you.');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('region', { name: 'You’re all set!' })).toContainText('on your phone or tablet');
    await expect(page.getByRole('button', { name: 'Rename Passkey' })).toBeVisible();
    expect(await placesAsked(page)).toEqual(['hybrid']);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish').map((call) => call.body)).toEqual([expect.not.objectContaining({ deviceName: expect.anything() })]);
  });

  test('creates one on a security key, named for it', async ({ page }) => {
    const api = await openCreate(page);
    await page.getByRole('button', { name: 'Use another device' }).click();
    await page.getByRole('button', { name: 'Use a security key instead' }).click();
    const key = page.getByRole('dialog', { name: 'Use a security key' });
    await expect(key).toContainText('Insert your security key and touch it');
    await expect(key).toContainText('If your key has no button, take it out and put it back in.');
    await key.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('dialog', { name: 'Passkey created' })).toContainText('You can now use your security key to check it’s you.');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Rename Security key' })).toBeVisible();
    expect(await placesAsked(page)).toEqual(['security-key']);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish').map((call) => (call.body as { deviceName?: string }).deviceName)).toEqual(['Security key']);
  });

  test('a device that already holds one says so and offers another device', async ({ page }) => {
    await openCreate(page, 'exists', {});
    await page.getByRole('dialog').getByRole('button', { name: 'Create a passkey' }).click();
    const exists = page.getByRole('dialog', { name: 'You already have a passkey on this device' });
    await expect(exists).toContainText('There’s already a passkey for your Yahel Account on MacBook Pro, so you don’t need another one here.');
    await exists.getByRole('button', { name: 'Use another device' }).click();
    await expect(page.getByRole('dialog', { name: 'Use another device' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a dismissed prompt leaves the dialog as it was, with nothing to fix', async ({ page }) => {
    const api = await openCreate(page, 'cancelled');
    const create = page.getByRole('dialog', { name: 'Create a passkey for your Yahel Account' });
    await create.getByRole('button', { name: 'Create a passkey' }).click();
    await expect(create.getByRole('button', { name: 'Create a passkey' })).toBeEnabled();
    await expect(create.getByRole('alert')).toHaveCount(0);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish')).toHaveLength(0);
  });

  test('removing one asks first, then confirms it’s you for that passkey', async ({ page }) => {
    const api = await openPasskeys(page, {});
    await page.getByRole('button', { name: 'Remove Passkey' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog).toContainText('You won’t be able to use Passkey to check it’s you. You can still sign in with your password and your other second steps.');
    await expect(dialog).not.toContainText('2-Step Verification will turn off');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await passConfirm(page, api);
    expect(lastChallenge(api)).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/passkeys\?confirmed=[\w-]{16,}$/) });
    await expect(toast(page, 'Passkey removed.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Passkey' })).toHaveCount(0);
    expect(calls(api, 'DELETE', `/v1/auth/passkey/${signInCredentialId}`)).toHaveLength(2);
  });

  test('removing the last second step says 2-Step Verification turns off, and confirms with a second step', async ({ page }) => {
    const api = await openPasskeys(page, { security: { [credentials.email]: { twoStepOn: true } } });
    await page.getByRole('button', { name: 'Remove Passkey' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog).toContainText('This is your only second step, so 2-Step Verification will turn off.');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await passConfirm(page, api);
    expect(lastChallenge(api)).toMatchObject({ secondStep: true });
    await expect(toast(page, 'Passkey removed. 2-Step Verification is now off.')).toBeVisible();
  });

  test('an account without a password can’t remove its last passkey, and a refusal is told in the dialog', async ({ page }) => {
    const api = await openPasskeys(page, { passwordless: [credentials.email] });
    await expect(page.getByText('You sign in with a passkey instead of a password, so keep more than one.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Passkey' })).toBeDisabled();
    await expect(page.getByText('This is how you sign in. Add another passkey or set a password before you remove it.')).toBeVisible();

    // A second passkey makes the first removable; the server can still refuse, as when another tab removed one.
    await page.getByRole('button', { name: 'Create a passkey' }).click();
    await passConfirm(page, api);
    await page.getByRole('dialog').getByRole('button', { name: 'Create a passkey' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    api.failNext(`/v1/auth/passkey/${signInCredentialId}`, 409, 'PASSKEY_LAST_SIGN_IN_METHOD');
    await page.getByRole('button', { name: 'Remove Passkey' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog).toContainText('You can still sign in with your other passkeys.');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('This passkey is how you sign in. Add another passkey or set a password first.');
  });

  test('a browser that can’t make passkeys says so and offers no way to try', async ({ page }) => {
    await openPasskeys(page, {}, 'unsupported');
    await expect(page.getByText('This browser can’t create passkeys. Try another browser or device.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create a passkey' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Rename Passkey' })).toBeVisible();
  });
});
