import { expect, test } from './support/test';
import { shellAccountsUrl } from './support/api';
import { countApiRequests } from './support/request-count';
import { openSecurity, passConfirm } from './support/security';
import { appCode } from './support/security-api';
import { nothingYet } from './support/security-screens/authenticator';
import { boardAccount } from './support/security-screens/overview';

// Every API call of Security and sign-in happens once per page load or action: none is cancelled and sent again (React's
// StrictMode remount in development), none is read twice by two parts of a page, and a change reads again only what it
// touched. Run against a dev server too (`vite`, not only `vite preview`): StrictMode only remounts in development.

const pages = [
  { name: 'the overview', path: '' },
  { name: '2-Step Verification', path: 'two-step' },
  { name: 'the authenticator app', path: 'two-step/authenticator' },
  { name: '2-Step Verification phones', path: 'two-step/phones' },
  { name: 'backup codes', path: 'two-step/backup-codes' },
  { name: 'the Yahel prompt', path: 'two-step/prompt' },
  { name: 'passkeys', path: 'passkeys' },
  { name: 'your devices', path: 'devices' },
  { name: 'a device', path: 'devices/client-windows' },
  { name: 'find your phone', path: 'find' },
  { name: 'recent security activity', path: 'activity' },
  { name: 'an event', path: 'activity/ev-windows' },
  { name: 'the security checkup', path: 'checkup' },
  { name: 'recovery email', path: 'recovery-email' },
  { name: 'recovery phone', path: 'recovery-phone' },
];

test.describe('shell: each API call of Security and sign-in happens once', () => {
  for (const { name, path } of pages) {
    test(`loading ${name}`, async ({ page }) => {
      const requests = countApiRequests(page);
      await openSecurity(page, path, boardAccount);
      await requests.settle();
      requests.expectEachOnce(`loading ${name}`);
      expect(requests.reads().length).toBeGreaterThan(0);
    });
  }

  test('moving between pages reads nothing the tab already has', async ({ page }) => {
    const requests = countApiRequests(page);
    await openSecurity(page, '', boardAccount);
    await page.getByRole('heading', { level: 1, name: 'Security and sign-in' }).waitFor();
    await requests.settle();
    const heading = (name: string) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
    await page.getByRole('link', { name: /^2-Step Verification/ }).first().click();
    await heading('2-Step Verification');
    await page.goBack();
    await heading('Security and sign-in');
    await page.getByRole('link', { name: /^Manage all devices/ }).click();
    await heading('Your devices');
    await page.goBack();
    await heading('Security and sign-in');
    await requests.settle();
    requests.expectEachOnce('moving between pages');
  });

  test('coming back to the tab reads the summary and the activity list again once, and only after 30 seconds', async ({ page }) => {
    await page.clock.install();
    const requests = countApiRequests(page);
    await openSecurity(page, 'activity', boardAccount);
    await requests.settle();
    const comeBack = () => page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));

    requests.reset();
    await page.clock.fastForward(20_000);
    await comeBack();
    await requests.settle();
    expect(requests.sent(), 'within 30 seconds').toEqual([]);

    await page.clock.fastForward(11_000);
    await comeBack();
    await requests.settle();
    requests.expectEachOnce('coming back after 30 seconds');
    expect(requests.sent().sort()).toEqual(['GET /api/v1/me/security', 'GET /api/v1/me/security/events?paginationMode=cursor&limit=20']);
  });

  test('adding an authenticator reads again only what it changed, once', async ({ page }) => {
    const requests = countApiRequests(page);
    const api = await openSecurity(page, 'two-step/authenticator', nothingYet);
    await page.getByRole('button', { name: 'Set up authenticator' }).click();
    // Coming back from Confirm it's you is a new page load: it counts from there.
    await page.waitForURL(`${shellAccountsUrl}/challenge?**`);
    requests.reset();
    await passConfirm(page, api);
    await page.getByRole('dialog', { name: 'Set up authenticator app' }).waitFor();
    await requests.settle();
    requests.expectEachOnce('back from Confirm it’s you');

    requests.reset();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Enter the 6-digit code you see in the app').fill(appCode);
    await expect(page.getByText('Added just now')).toBeVisible();
    await requests.settle();
    requests.expectEachOnce('adding the app');
    // The change itself, then the summary the page shows; the checkup and the activity list are read when next shown.
    expect(requests.sent()).toEqual(['POST /api/v1/me/mfa/totp/confirm', 'GET /api/v1/me/security']);
  });
});
