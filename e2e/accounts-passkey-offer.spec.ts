import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { at, openCodeStep, openEmailStep, signInWithPassword, stubPasskeys } from './support/accounts';
import type { PasskeyOutcome } from './support/accounts';
import { boardDevices, mockApi, secondStepCode } from './support/api';
import type { MockApiOptions } from './support/api';
import { passkeyOfferKey } from '../packages/auth/src/passkey-offer';

const amarasKey = passkeyOfferKey('handle-0-amara');
/** The boards' devices, but this one is new: the account first saw it after this session signed in. */
const seenFirstNow = () => boardDevices().map((device) => (device.current ? { ...device, firstSeenAt: new Date().toISOString() } : device));

const DAY = 86_400_000;
const offer = (page: Page) => page.getByRole('heading', { name: 'Simplify your sign-in.' });
const welcome = (page: Page) => page.getByRole('heading', { name: 'Welcome back, Amara.' });

/** Amara, with no passkey yet, signs in with her password on a browser that can make one. */
async function signInWithoutPasskey(page: Page, outcome: PasskeyOutcome = 'success', options: MockApiOptions = {}) {
  await stubPasskeys(page, outcome);
  const api = await mockApi(page, { withoutPasskey: true, passkeyOffer: true, ...options });
  await signInWithPassword(page);
  return api;
}

test.describe('accounts: Simplify your sign-in', () => {
  test('after a password on a device without a passkey, Continue makes one and signs in', async ({ page }) => {
    const api = await signInWithoutPasskey(page);

    await expect(offer(page)).toBeVisible();
    await expect(page).toHaveURL(at('/signin/passkey-offer'));
    await expect(page.getByText('Only create a passkey on a device you own')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Creating your passkey')).toBeVisible();
    await expect(page.getByText('Follow the steps from your browser to save a passkey on this device.')).toBeVisible();

    await expect(welcome(page)).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/passkey/register/finish')).toHaveLength(1);
  });

  test('a closed prompt says so, and Not now still goes on', async ({ page }) => {
    await signInWithoutPasskey(page, 'cancelled');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('The passkey prompt was closed before it finished.', { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(welcome(page)).toBeVisible();
  });

  test('Not now is remembered on this browser for this account, by its hashed handle and the time only', async ({ page }) => {
    await signInWithoutPasskey(page);
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(welcome(page)).toBeVisible();

    const kept = await page.evaluate(() => Object.fromEntries(Object.entries(window.localStorage).filter(([key]) => key.startsWith('yahel.passkey-offer.'))));
    expect(Object.keys(kept)).toEqual([amarasKey]);
    expect(Math.abs(Date.now() - Number(kept[amarasKey]))).toBeLessThan(60_000);
    expect(JSON.stringify(kept)).not.toMatch(/handle-|amara/);
  });

  test('a Not now less than 30 days old skips the offer; an older one doesn’t', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { withoutPasskey: true });
    await signInWithPassword(page);
    await expect(welcome(page)).toBeVisible();

    await page.context().clearCookies();
    const fresh = await page.context().newPage();
    await stubPasskeys(fresh, 'success');
    await mockApi(fresh, { withoutPasskey: true });
    await fresh.addInitScript(({ key, day }) => window.localStorage.setItem(key, String(Date.now() - 31 * day)), { key: amarasKey, day: DAY });
    await signInWithPassword(fresh);
    await expect(offer(fresh)).toBeVisible();
  });

  test('only with 2-Step on or on a familiar device: never on a new device without 2-Step', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { withoutPasskey: true, passkeyOffer: true, devices: seenFirstNow() });
    await signInWithPassword(page);
    await expect(welcome(page)).toBeVisible();

    const twoStep = await page.context().newPage();
    await stubPasskeys(twoStep, 'success');
    await mockApi(twoStep, { passkeyOffer: true, devices: seenFirstNow() });
    await openCodeStep(twoStep);
    await twoStep.getByLabel('6-digit code').fill(secondStepCode);
    await expect(offer(twoStep)).toBeVisible();

    const familiar = await page.context().newPage();
    await stubPasskeys(familiar, 'success');
    await mockApi(familiar, { withoutPasskey: true, passkeyOffer: true, devices: boardDevices() });
    await signInWithPassword(familiar);
    await expect(offer(familiar)).toBeVisible();
  });

  test('not offered after a passkey sign-in, on a device that has one, or where the browser can’t make one', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { passkeyOffer: true });
    await openEmailStep(page);
    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
    await expect(welcome(page)).toBeVisible();

    const here = await page.context().newPage();
    await stubPasskeys(here, 'success');
    await mockApi(here, { passkeyOffer: true, passkeyOnThisDevice: true });
    await signInWithPassword(here);
    await expect(welcome(here)).toBeVisible();

    const unable = await page.context().newPage();
    await stubPasskeys(unable, 'unsupported');
    await mockApi(unable, { withoutPasskey: true, passkeyOffer: true });
    await signInWithPassword(unable);
    await expect(welcome(unable)).toBeVisible();
  });
});
