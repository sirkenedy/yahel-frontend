import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { at } from './support/accounts';
import { appCode, boardDevices, credentials, firstBackupCode, textedCode } from './support/api';
import { everyWay, openChallenge } from './support/confirm';

const password = (page: Page) => page.getByLabel('Password', { exact: true });
const code = (page: Page, label = '6-digit code') => page.getByLabel(label, { exact: true });
const next = (page: Page) => page.getByRole('button', { name: 'Next' });
const verified = (page: Page) => expect(page.getByRole('heading', { name: 'You’re verified.' })).toBeVisible();
const confirmCalls = (api: Awaited<ReturnType<typeof openChallenge>>['api'], step: string) => api.calls.filter((call) => call.path.startsWith('/v1/me/confirm/challenges/') && call.path.endsWith(`/${step}`));

test.describe('accounts: Confirm it’s you', () => {
  test('opens on the password without a passkey on this device, then is verified and goes back by itself', async ({ page }) => {
    const { returnTo, api } = await openChallenge(page);

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText('You’re about to change your password in your Yahel Account. First, confirm it’s you.')).toBeVisible();
    await expect(page).toHaveURL(/[?&]step=password/);
    await password(page).fill(credentials.password);
    await next(page).click();

    await verified(page);
    await expect(page.getByText('Taking you back to your Yahel Account so you can change your password.')).toBeVisible();
    await expect(page.getByText('Returning to localhost:5173')).toBeVisible();
    await page.waitForURL(returnTo);
    expect(confirmCalls(api, 'password')[0]!.body).toEqual({ password: credentials.password });
  });

  test('“Back to your Yahel Account” goes back at once', async ({ page }) => {
    const { returnTo } = await openChallenge(page, { change: 'two-step-off' });
    await expect(page.getByText('You’re about to turn off 2-Step Verification in your Yahel Account. First, confirm it’s you.')).toBeVisible();
    await password(page).fill(credentials.password);
    await next(page).click();
    await expect(page.getByText('Taking you back to your Yahel Account so you can turn off 2-Step Verification.')).toBeVisible();

    await page.getByRole('button', { name: 'Back to your Yahel Account' }).click();
    await page.waitForURL(returnTo);
  });

  test('a change it doesn’t know is told in neutral words', async ({ page }) => {
    await openChallenge(page, { change: 'something-else' });
    await expect(page.getByText('You’re about to make a change in your Yahel Account. First, confirm it’s you.')).toBeVisible();
  });

  test('opens on the passkey made on this device, waits for the prompt, and goes back', async ({ page }) => {
    const { returnTo, api } = await openChallenge(page, { passkeyOnThisDevice: true });

    await expect(page.getByRole('heading', { name: 'Use your passkey to confirm it’s really you.' })).toBeVisible();
    await expect(page.getByText('The passkey on this device is used. Yahel never sees your fingerprint or face.')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Waiting for this device')).toBeVisible();

    await verified(page);
    await page.waitForURL(returnTo);
    expect(confirmCalls(api, 'finish')).toHaveLength(1);
  });

  test('a passkey made on another device doesn’t count as this device’s', async ({ page }) => {
    const elsewhere = boardDevices().map((device) => ({ ...device, current: device.clientId === 'client-windows' }));
    await openChallenge(page, { passkeyOnThisDevice: true, security: { [credentials.email]: { devices: elsewhere } } });

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
  });

  test('a closed passkey prompt is no failure: it says so, and another way can be tried', async ({ page }) => {
    await openChallenge(page, { passkeyOnThisDevice: true, passkeys: 'cancelled' });
    await page.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByText('The passkey prompt was closed before it finished.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await page.getByRole('link', { name: 'Try another way' }).click();
    await expect(page.getByRole('heading', { name: 'Choose how you want to confirm it’s you.' })).toBeVisible();
  });

  test('“Try another way” lists only the ways set up, in order, then help', async ({ page }) => {
    await openChallenge(page, everyWay);
    await page.getByRole('link', { name: 'Try another way' }).click();

    // One list, so its length is announced: each way, then help.
    await expect(page.getByRole('main').getByRole('list').getByRole('listitem')).toHaveCount(6);
    const ways = page.getByRole('main').getByRole('link', { name: /^(?!Back$)/ });
    await expect(ways).toHaveText([/^Use your passkey/, /^Enter your password/, /^Get a code from your authenticator app/, /^Get a code by text message/, /^Enter a backup code/, /^Get help/]);
    await expect(page.getByRole('link', { name: /^Enter your password/ })).toContainText(`The password for ${credentials.email}`);
    await expect(page.getByRole('link', { name: /^Get a code by text message/ })).toContainText('***0142');
  });

  test('without an authenticator app, phone or backup codes, they aren’t offered', async ({ page }) => {
    await openChallenge(page);
    await page.getByRole('link', { name: 'Try another way' }).click();

    await expect(page.getByRole('link', { name: /^Use your passkey/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Enter your password/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /authenticator|text message|backup code/ })).toHaveCount(0);
  });

  test('an authenticator code: a wrong one is told at the field, the right one passes', async ({ page }) => {
    const { returnTo } = await openChallenge(page, everyWay);
    await page.getByRole('link', { name: 'Try another way' }).click();
    await page.getByRole('link', { name: /^Get a code from your authenticator app/ }).click();
    await expect(page.getByRole('heading', { name: 'Enter a code from your authenticator app.' })).toBeVisible();

    await code(page).fill('111111');
    await next(page).click();
    await expect(code(page)).toHaveAccessibleDescription(/That code didn’t work/);
    await expect(code(page)).toBeFocused();

    await code(page).fill(appCode);
    await next(page).click();
    await verified(page);
    await page.waitForURL(returnTo);
  });

  test('a text code: sent only when asked for, a wrong one refused, the right one passes', async ({ page }) => {
    const { api, returnTo } = await openChallenge(page, everyWay);
    await page.getByRole('link', { name: 'Try another way' }).click();
    await page.getByRole('link', { name: /^Get a code by text message/ }).click();

    await expect(page.getByRole('heading', { name: 'Get a code by text message.' })).toBeVisible();
    expect(confirmCalls(api, 'send')).toHaveLength(0);
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the code we texted you.' })).toBeVisible();
    await expect(page.getByText('We texted a 6-digit code to ***0142.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Resend it in 0:/ })).toBeVisible();

    await code(page).fill('000000');
    await next(page).click();
    await expect(code(page)).toHaveAccessibleDescription(/That code didn’t work/);
    await code(page).fill(textedCode);
    await next(page).click();
    await verified(page);
    await page.waitForURL(returnTo);
  });

  test('a backup code: a wrong one is refused, a right one passes', async ({ page }) => {
    const { returnTo } = await openChallenge(page, everyWay);
    await page.getByRole('link', { name: 'Try another way' }).click();
    await page.getByRole('link', { name: /^Enter a backup code/ }).click();
    await expect(page.getByRole('heading', { name: 'Enter one of your backup codes.' })).toBeVisible();

    await code(page, 'Backup code').fill('1234 5678');
    await next(page).click();
    await expect(code(page, 'Backup code')).toHaveAccessibleDescription(/That backup code didn’t work/);
    await code(page, 'Backup code').fill(firstBackupCode);
    await next(page).click();
    await verified(page);
    await page.waitForURL(returnTo);
  });

  test('a wrong password is told at the field; too many tries are a wait', async ({ page }) => {
    const { api, id } = await openChallenge(page);
    await password(page).fill('not the password');
    await next(page).click();
    await expect(password(page)).toHaveAccessibleDescription(/That password isn’t right/);
    await expect(password(page)).toHaveAttribute('aria-invalid', 'true');

    api.failNext(`/v1/me/confirm/challenges/${id}/password`, 429, 'TOO_MANY_REQUESTS');
    await password(page).fill('still not it');
    await next(page).click();
    await expect(page.getByText('Too many tries')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'You’re verified.' })).toHaveCount(0);
  });

  test('a challenge that expires while open says so, with the way back to Yahel Account', async ({ page }) => {
    const { api, id, home } = await openChallenge(page);
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    api.security.challenges.delete(id);
    await password(page).fill(credentials.password);
    await next(page).click();

    await expect(page.getByRole('heading', { name: 'This confirmation has expired.' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to your Yahel Account' }).click();
    await page.waitForURL(home);
  });

  test('an expired or used challenge opened again is told at once', async ({ page }) => {
    const { api, id } = await openChallenge(page);
    api.security.challenges.delete(id);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'This confirmation has expired.' })).toBeVisible();
  });

  test('Back on the first step goes back to Yahel Account; Back elsewhere goes a step back', async ({ page }) => {
    const { home } = await openChallenge(page, everyWay);
    await page.getByRole('link', { name: 'Try another way' }).click();
    await page.getByRole('link', { name: /^Enter a backup code/ }).click();
    await expect(page.getByRole('heading', { name: 'Enter one of your backup codes.' })).toBeVisible();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose how you want to confirm it’s you.' })).toBeVisible();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();

    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await page.waitForURL(home);
  });

  test('for a 2-Step change the password is no answer: only second steps are offered', async ({ page }) => {
    await openChallenge(page, { secondStep: true, change: 'backup-codes', security: { [credentials.email]: { authenticator: true, twoStepOn: true, backupCodes: 2 } } });
    await expect(page.getByRole('heading', { name: 'Use your passkey to confirm it’s really you.' })).toBeVisible();
    await page.getByRole('link', { name: 'Try another way' }).click();
    await expect(page.getByRole('link', { name: /^Enter your password/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Get a code from your authenticator app/ })).toBeVisible();
  });

  test('a step that can’t be shown yet opens the first one, and the address keeps the challenge', async ({ page }) => {
    const { id } = await openChallenge(page);
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await page.goto(page.url().replace('step=password', 'step=verified'));
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page).toHaveURL(/[?&]step=password/);
    await expect(page).toHaveURL(new RegExp(`[?&]c=${id}`));
  });

  test('an account that isn’t signed in here is sent to sign in, and nothing is asked of the challenge', async ({ page }) => {
    const { api } = await openChallenge(page, { signedOut: true });
    await expect(page.getByRole('heading', { name: 'You’re signed out of this account.' })).toBeVisible();
    expect(api.calls.some((call) => call.path.startsWith('/v1/me/confirm/'))).toBe(false);
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`^${at('/signin/password')}`));
  });
});
