import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { credentials } from './support/api';
import { openSecurity } from './support/security';
import { boardEvents } from './support/security-api';
import { openCheckup, openDevice, passkeyEvent } from './support/security-screens/devices';

// A change refreshes every screen that shows what it changed, including screens already read in this tab (F-150): reads
// stay fresh for 5 minutes, so a screen a change forgets keeps its old answer. Each test reads a screen first, makes the
// change elsewhere in the same tab, then comes back without reloading.

/** Moves within the app as a link would, keeping what the tab has read. */
const goTo = (page: Page, href: string) =>
  page.evaluate((to) => {
    history.pushState(history.state, '', to);
    dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
  }, href);

test.describe('shell: a change refreshes every screen it touched', () => {
  test('securing the account from a passkey event takes the passkey off an already-read Passkeys page', async ({ page }) => {
    const api = await openSecurity(page, 'passkeys', { passwordless: [credentials.email], passkeysFor: [credentials.email], security: { [credentials.email]: { events: [{ ...passkeyEvent, added: 'AQID' }, ...boardEvents()] } } });
    api.security.signedIn(credentials.email);
    await expect(page.getByText(/^Created:/)).toHaveCount(2);

    await goTo(page, '/u/0/security/activity/ev-passkey');
    await page.getByRole('button', { name: /No, secure/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Continue' }).click();

    await expect(page).toHaveURL(/security\/passkeys$/);
    await expect(page.getByText(/^Created:/)).toHaveCount(1);
  });

  test('signing a device out updates its event page read before', async ({ page }) => {
    const api = await openDevice(page, 'client-windows');
    api.security.signedIn(credentials.email);
    await page.getByRole('link', { name: /Abuja/ }).first().click();
    await expect(page).toHaveURL(/activity\/ev-windows/);
    await expect(page.getByText('help you sign this device out', { exact: false })).toHaveCount(1);
    await page.goBack();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/security\/devices$/);

    await page.goForward();
    await expect(page).toHaveURL(/activity\/ev-windows/);
    await expect(page.getByText('help you sign this device out', { exact: false })).toHaveCount(0);
  });

  test('removing an app’s access from Linked apps takes it off the checkup read before', async ({ page }) => {
    await openCheckup(page, 'Your linked apps');
    const apps = page.getByRole('group', { name: 'Your linked apps' });
    await apps.getByRole('link', { name: 'About Kanban Cloud' }).click();
    await expect(page).toHaveURL(/\/linked-apps\/kanban-cloud$/);
    await page.getByRole('heading', { level: 1, name: 'Kanban Cloud' }).waitFor();
    await page.getByRole('button', { name: 'Remove access' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove access' }).click();
    await expect(page.getByText('Kanban Cloud can no longer use your data.')).toBeVisible();

    await goTo(page, '/u/0/security/checkup');
    await page.getByRole('button', { name: /^Your linked apps/ }).click();
    await expect(apps.getByText('Market Ledger')).toBeVisible();
    await expect(apps.getByText('Kanban Cloud')).toHaveCount(0);
  });
});
