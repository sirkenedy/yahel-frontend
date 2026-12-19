import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { visit } from './support/accounts';
import { boardLinkedApps, credentials, mockApi } from './support/api';
import type { MockApi } from './support/api';
import { openAccountPage, openApp, signInTo } from './support/linked-apps';

const removals = (api: MockApi) => api.calls.filter((call) => call.method === 'DELETE' && call.path.startsWith('/v1/me/linked-apps/')).map((call) => call.path);
const row = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });
const toast = (page: Page) => page.getByRole('button', { name: 'Undo' }).locator('..');

test.describe('accounts: linked apps', () => {
  test('signing in from a link to the account area comes back to it, and the list shows each tab with its count', async ({ page, isMobile }) => {
    await openAccountPage(page);
    expect(new URL(page.url()).search).toBe('');
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeFocused();
    // The menu lists only the sections that exist. On a phone it is out of view until opened.
    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Your Yahel Account' }).getByRole('listitem')).toHaveText(['Linked apps']);
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (6)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Access to your data (3)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Linked accounts/ })).toHaveCount(0);
    await expect(row(page, 'Kanban Cloud')).toContainText('Last used today');
    await expect(row(page, 'Lagos Rides')).toContainText('Last used yesterday');
    await expect(row(page, 'Market Ledger')).toContainText('Last used 4 months ago');
    await expect(row(page, 'Market Ledger')).toContainText('Reads email');
    // An app's logo is never loaded: it would tell the developer who is looking.
    expect(await page.locator('img').count()).toBe(0);

    await page.getByRole('searchbox', { name: 'Search linked apps' }).fill('rides');
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveText([/Lagos Rides/]);
    await page.getByRole('searchbox', { name: 'Search linked apps' }).fill('nothing like it');
    await expect(page.getByText('No apps match.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveCount(6);
  });

  test('access to your data narrows by product', async ({ page }) => {
    await openAccountPage(page);
    await page.getByRole('tab', { name: 'Access to your data (3)' }).click();
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveCount(3);
    await expect(row(page, 'Kanban Cloud')).toContainText('Access to Calendar');
    await page.getByRole('button', { name: 'Mail', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Mail', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveText([/Market Ledger/]);
  });

  test('tabs move with the arrow keys', async ({ page }) => {
    await openAccountPage(page);
    await page.getByRole('tab', { name: /^Sign in with Yahel/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /^Access to your data/ })).toBeFocused();
    await expect(page.getByRole('tab', { name: /^Access to your data/ })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: /^Sign in with Yahel/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('an unverified app that reads email is flagged, with what it can do and who makes it', async ({ page }) => {
    await openApp(page, 'Market Ledger');
    await expect(page.getByRole('region', { name: 'This app can read all your email' })).toContainText('Market Ledger hasn’t been verified by Yahel and hasn’t been used for 4 months. If you don’t need it, remove its access.');
    await expect(page.getByText('Read all your email', { exact: true })).toBeVisible();
    await expect(page.getByText('Restricted')).toBeVisible();
    await expect(page.getByText('developers@marketledger.example')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveAttribute('href', 'https://marketledger.example/privacy');
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByRole('button', { name: /Report/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Keep access' }).click();
    await expect(page.getByRole('region', { name: 'This app can read all your email' })).toHaveCount(0);
    await expect(page.getByText('Okay. We won’t flag Market Ledger again unless something changes.')).toBeVisible();
  });

  test('a link the app gave that is not a web address is not a link', async ({ page }) => {
    const apps = boardLinkedApps();
    apps[0]!.about = { ...apps[0]!.about, privacyPolicyUrl: 'javascript:alert(1)' };
    await openAccountPage(page, '/account/linked-apps/kanban-cloud', { linkedApps: apps });
    await expect(page.getByRole('heading', { level: 1, name: 'Kanban Cloud' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveCount(0);
  });

  test('stopping Sign in with Yahel sends the removal only once the Undo toast’s time is up', async ({ page }) => {
    await page.clock.install();
    const api = await openApp(page, 'Lagos Rides');
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    const dialog = page.getByRole('dialog', { name: 'Stop using Sign in with Yahel?' });
    await expect(dialog).toContainText('You won’t be able to sign in to Lagos Rides with Yahel.');
    await dialog.getByRole('button', { name: 'Confirm' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    await expect(toast(page)).toContainText('You no longer sign in to Lagos Rides with Yahel.');
    await expect(row(page, 'Lagos Rides')).toHaveCount(0);
    await page.clock.runFor(4000);
    expect(removals(api)).toEqual([]);
    await page.clock.runFor(1500);
    await expect.poll(() => removals(api)).toEqual(['/v1/me/linked-apps/lagos-rides']);
    expect(api.calls.find((call) => call.method === 'DELETE')).toBeTruthy();
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (5)' })).toBeVisible();
  });

  test('Undo puts the access back and sends nothing', async ({ page }) => {
    const api = await openApp(page, 'Market Ledger');
    await page.getByRole('button', { name: 'Remove access' }).last().click();
    await page.getByRole('dialog', { name: 'Remove Market Ledger’s access?' }).getByRole('button', { name: 'Remove access' }).click();

    await expect(toast(page)).toContainText('Market Ledger can no longer use your data.');
    await expect(page.getByRole('heading', { name: 'Access to your data' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('heading', { name: 'Access to your data' })).toBeVisible();
    await page.waitForTimeout(5500);
    expect(removals(api)).toEqual([]);
  });

  test('removing all connections leaves the app and asks for it all', async ({ page }) => {
    const api = await openApp(page, 'Kanban Cloud');
    await page.getByRole('button', { name: 'Remove all connections' }).click();
    await page.getByRole('dialog', { name: 'Remove all connections to Kanban Cloud?' }).getByRole('button', { name: 'Remove all' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    await expect(row(page, 'Kanban Cloud')).toHaveCount(0);
    // Closing the toast is accepting it: the removal goes at once.
    await toast(page).getByRole('button', { name: 'Dismiss' }).click();
    await expect.poll(() => api.calls.filter((call) => call.method === 'DELETE').map((call) => call.path)).toEqual(['/v1/me/linked-apps/kanban-cloud']);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Access to your data (2)' })).toBeVisible();
  });

  test('hiding the page sends a waiting removal at once, and Undo goes with it', async ({ page }) => {
    const api = await openApp(page, 'Lagos Rides');
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(toast(page)).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(() => removals(api)).toEqual(['/v1/me/linked-apps/lagos-rides']);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  });

  test('a removal that fails puts everything back and says so', async ({ page }) => {
    const api = await openApp(page, 'Lagos Rides');
    api.failNext('/v1/me/linked-apps/lagos-rides', 500);
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await toast(page).getByRole('button', { name: 'Dismiss' }).click();
    await expect(page.getByText('Lagos Rides couldn’t be removed, so nothing has changed. Try again.')).toBeVisible();
    await expect(row(page, 'Lagos Rides')).toBeVisible();
  });

  test('with nothing linked, says so', async ({ page }) => {
    await openAccountPage(page, '/account/linked-apps', { linkedApps: [] });
    await expect(page.getByRole('heading', { name: 'You haven’t linked any apps yet' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
  });

  test('a list that fails to load can be tried again', async ({ page }) => {
    await mockApi(page, { remembered: [] });
    let failing = true;
    await page.route('**/api/v1/me/linked-apps', (route) => (failing ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false,"error":{"code":"SERVICE_UNAVAILABLE"}}' }) : route.fallback()));
    await signInTo(page);
    await expect(page.getByRole('heading', { name: 'Your linked apps couldn’t load' })).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(row(page, 'Kanban Cloud')).toBeVisible();
  });

  test('an app that isn’t linked leads back to the list', async ({ page }) => {
    await openAccountPage(page, '/account/linked-apps/not-an-app');
    await expect(page.getByRole('heading', { name: 'This app isn’t linked to your account' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to Linked apps' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
  });

  test('dialogs keep focus inside and close with Escape', async ({ page }) => {
    await openApp(page, 'Lagos Rides');
    const opener = page.getByRole('button', { name: 'Stop using Sign in with Yahel' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Stop using Sign in with Yahel?' });
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test('another app names the account by its handle; the handle leaves the address once used', async ({ page }) => {
    const api = await mockApi(page);
    const slot = api.signInAs(credentials.email);
    const handle = api.remembered().find((account) => account.slot === slot)!.handle;
    await visit(page, `/account?account=${handle}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/account/linked-apps');
    expect(page.url()).not.toContain(handle);
  });
});

test.describe('accounts: linked apps menu', () => {
  test('on a phone the menu slides in and closes with Escape; on a wide screen it narrows to icons', async ({ page, isMobile }) => {
    await openAccountPage(page);
    if (isMobile) {
      const nav = page.getByRole('dialog', { name: 'Your Yahel Account' });
      await expect(nav).toBeHidden();
      await page.getByRole('button', { name: 'Show menu' }).click();
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Linked apps' })).toHaveAttribute('aria-current', 'page');
      await page.keyboard.press('Escape');
      await expect(nav).toBeHidden();
      await page.getByRole('button', { name: 'Show menu' }).click();
      await nav.getByRole('link', { name: 'Linked apps' }).click();
      await expect(nav).toBeHidden();
    } else {
      const nav = page.getByRole('navigation', { name: 'Your Yahel Account' });
      await page.getByRole('button', { name: 'Hide menu' }).click();
      await expect(nav.getByText('Your account')).toBeHidden();
      await expect(nav.getByRole('link', { name: 'Linked apps' })).toBeVisible();
      await page.getByRole('button', { name: 'Show menu' }).click();
      await expect(nav.getByText('Your account')).toBeVisible();
    }
  });
});
