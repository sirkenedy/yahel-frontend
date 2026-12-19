import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { appCode, credentials, newPassword, phoneCode } from './support/api';
import type { MockApi } from './support/api';
import { stubPasskeys } from './support/accounts';
import { confirmItsYou, openSecurity } from './support/security';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });

test.describe('shell: Security and sign-in', () => {
  test('the overview: how you sign in, your devices and your linked apps, nothing from later parts', async ({ page, isMobile }) => {
    await openSecurity(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeFocused();
    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Your Yahel Account' }).getByRole('link', { name: 'Security and sign-in' })).toHaveAttribute('aria-current', 'page');
    const how = page.getByRole('list', { name: 'How you sign in to Yahel' });
    // Amara's passkey is a second step already, as the backend counts it.
    await expect(how.getByRole('link', { name: /^2-Step Verification/ })).toContainText('2-Step Verification is on');
    await expect(how.getByRole('link', { name: /^Password/ })).toContainText('Last changed 20 Nov 2026');
    await expect(how.getByRole('link', { name: /^Passkeys/ })).toContainText('1 passkey');
    await expect(how.getByRole('link', { name: /^Recovery phone/ })).toContainText('Add a mobile phone number');
    await expect(how.getByRole('link', { name: /^Recovery email/ })).toContainText('Add a recovery email');
    await expect(page.getByRole('link', { name: 'Authenticator app' })).toHaveAttribute('href', /\/security\/two-step$/);

    const devices = page.getByRole('list', { name: 'Your devices' });
    await expect(devices.getByRole('link', { name: /^MacBook Pro/ })).toContainText('This device');
    await expect(devices.getByRole('link', { name: /^iPhone 15/ })).toContainText('iOS 18 · Lagos, Nigeria');
    await expect(devices.getByRole('link', { name: /^Manage all devices/ })).toContainText('3');
    await expect(page.getByRole('link', { name: /^See all linked apps/ })).toContainText('6 apps');

    // Recommendations, recent activity and "Find a lost phone" come later (3b, 3c).
    await expect(page.getByText(/security recommendations|Recent security activity|Find a lost phone/)).toHaveCount(0);
  });

  test('change password, keeping this device signed in and, once ticked, signing out the others', async ({ page }) => {
    const api = await openSecurity(page);
    await page.getByRole('link', { name: /^Password/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Password' })).toBeFocused();
    await expect(page.getByText('Choose a strong password you don’t use anywhere else. Last changed 20 Nov 2026.')).toBeVisible();

    await page.getByLabel('New password', { exact: true }).fill('short');
    await expect(page.getByText('Strength: Too short')).toBeVisible();
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await expect(page.getByText('Strength: Strong')).toBeVisible();
    await page.getByLabel('Confirm new password').fill(`${newPassword}x`);
    // The person chooses: unticked unless they tick it (owner's decision).
    await expect(page.getByRole('checkbox', { name: /Sign out of 2 other devices/ })).not.toBeChecked();
    await page.getByRole('checkbox', { name: /Sign out of 2 other devices/ }).check();
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('These passwords don’t match.')).toBeVisible();
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Change password' }).click();

    const dialog = page.getByRole('dialog', { name: 'Confirm it’s you' });
    await expect(dialog.getByLabel('Enter your current password')).toBeFocused();
    await dialog.getByLabel('Enter your current password').fill('not my password');
    await dialog.getByRole('button', { name: 'Change password' }).click();
    await expect(dialog.getByText('That password isn’t right. Check it and try again.')).toBeVisible();
    await dialog.getByLabel('Enter your current password').fill(credentials.password);
    await dialog.getByRole('button', { name: 'Change password' }).click();

    await expect(toast(page, 'Password changed. You’re signed out everywhere else.')).toBeVisible();
    await expect(page).toHaveURL(/\/security$/);
    expect(calls(api, 'PUT', '/v1/me/password').at(-1)?.body).toEqual({ currentPassword: credentials.password, newPassword, revokeOtherSessions: true });
    // This device is still signed in: the page goes on working with the same session.
    await expect(page.getByRole('list', { name: 'Your devices' }).getByRole('link', { name: /^Manage all devices/ })).toContainText('1');
    expect(calls(api, 'POST', '/v1/auth/refresh').length).toBeLessThanOrEqual(1);
  });

  test('left unticked, no other device is signed out; a new password the server’s rule turns down is told at the field; too many tries say to wait', async ({ page }) => {
    const api = await openSecurity(page, 'password');
    await page.getByLabel('New password', { exact: true }).fill('sunny mango river 42');
    await page.getByLabel('Confirm new password').fill('sunny mango river 42');
    await page.getByRole('button', { name: 'Change password' }).click();
    await confirmCurrent(page, credentials.password);
    await expect(page.getByText('Use upper and lower case letters, a number and a symbol.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/password').at(-1)?.body).toMatchObject({ revokeOtherSessions: false });

    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    api.failNext('/v1/me/password', 429, 'TOO_MANY_REQUESTS');
    await page.getByRole('button', { name: 'Change password' }).click();
    await confirmCurrent(page, credentials.password);
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(/Too many tries\. Wait a few minutes, then try again\./);
  });

  test('2-Step Verification: confirm it’s you, the authenticator app, backup codes, on, then new codes and off', async ({ page }) => {
    const api = await openSecurity(page);
    await page.getByRole('link', { name: /^2-Step Verification/ }).click();
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByRole('list', { name: 'Steps' }).getByRole('listitem').first()).toHaveAttribute('aria-current', 'step');
    await page.getByLabel('Enter your password').fill('wrong');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('That password isn’t right. Check it and try again.')).toBeVisible();
    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).click();

    // Only the authenticator app is offered for now.
    await expect(page.getByRole('radio')).toHaveCount(1);
    await expect(page.getByRole('radio', { name: /Authenticator app/ })).toBeChecked();
    // The confirm ran out meanwhile: the shared dialog asks again, then the request is sent once more.
    api.forgetConfirm();
    await page.getByRole('button', { name: 'Next' }).click();
    await confirmItsYou(page);
    await expect(page.getByRole('heading', { name: 'Check it works' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/totp/enrol')).toHaveLength(2);

    // The QR code is drawn on the page; the key is shown as text too. Nothing is fetched from another site.
    await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
    await expect(page.getByText('jbsw y3dp ehpk 3pxp')).toBeVisible();
    expect(await page.locator('img[src]').count()).toBe(0);
    await page.getByLabel('Enter the 6-digit code from the app').fill('135791');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('That code didn’t work. Codes change every 30 seconds, so use the newest one.')).toBeVisible();
    await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await page.getByRole('button', { name: 'Next' }).click();

    const codes = page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem');
    await expect(codes).toHaveCount(10);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download' }).click();
    expect((await download).suggestedFilename()).toBe('yahel-backup-codes.txt');
    await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
    await expect(page.getByText('Tick the box once you’ve saved your codes somewhere safe.')).toBeVisible();
    // By keyboard: a press where the dialog's actions were, within half a second of it closing, is taken for the second
    // half of a double press and dropped (AccountDialog), and this test moves faster than that.
    await page.getByRole('checkbox', { name: 'I’ve saved my backup codes' }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
    await expect(page.getByRole('heading', { name: '2-Step Verification is on' })).toBeVisible();
    await expect(page.getByText('Next time you sign in on a new device, we’ll use: Authenticator app.')).toBeVisible();
    await page.getByRole('link', { name: 'Done' }).click();
    await expect(page.getByRole('link', { name: /^2-Step Verification/ })).toContainText('2-Step Verification is on');

    await page.getByRole('link', { name: /^2-Step Verification/ }).click();
    await page.getByRole('button', { name: 'Get new backup codes' }).click();
    const fresh = page.getByRole('dialog', { name: 'Get new backup codes' });
    await fresh.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await fresh.getByRole('button', { name: 'Get codes' }).click();
    await expect(page.getByRole('heading', { name: 'Save your backup codes' })).toBeVisible();
    await page.getByRole('checkbox', { name: 'I’ve saved my backup codes' }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Done' }).click();

    await page.getByRole('button', { name: 'Turn off' }).click();
    const off = page.getByRole('dialog', { name: 'Turn off 2-Step Verification?' });
    await expect(off).toContainText('Anyone who learns your password could get into your account.');
    await off.getByLabel('Enter the 6-digit code from the app').fill('000000');
    await off.getByRole('button', { name: 'Turn off' }).click();
    await expect(off.getByText('That code didn’t work.', { exact: false })).toBeVisible();
    await off.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await off.getByRole('button', { name: 'Turn off' }).click();
    await expect(toast(page, '2-Step Verification is off. Your account is now easier to break into.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/me/mfa/totp').map((call) => call.body)).toEqual([{ code: '000000' }, { code: appCode }]);
  });

  test('add a passkey on this device, then remove it, confirming it’s you first', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await openSecurity(page, 'passkeys');
    await expect(page.getByText('Yahel still asks for your password. A passkey replaces the second step, so you don’t need codes.')).toBeVisible();
    await page.getByRole('button', { name: 'Create a passkey' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Passkey created.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(2);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/begin').map((call) => call.path)).toHaveLength(2);
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish')).toHaveLength(1);

    await page.getByRole('button', { name: /^Remove/ }).last().click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await expect(toast(page, 'Passkey removed. You can still sign in with your password.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Passkeys' })).toBeFocused();
  });

  test('an account without a password confirms it’s it with a passkey', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await openSecurity(page, 'passkeys', { passwordless: [credentials.email] });
    await page.getByRole('button', { name: /^Remove/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    // With no field to fill, it is a question: an alert dialog.
    const confirm = page.getByRole('alertdialog', { name: 'Confirm it’s you' });
    await expect(confirm.getByLabel('Enter your password')).toHaveCount(0);
    await confirm.getByRole('button', { name: 'Use your passkey' }).click();
    await expect(toast(page, 'Passkey removed. You can still sign in with your password.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/confirm/passkey/finish')).toHaveLength(1);
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//)).toHaveLength(2);
  });

  test('closing Confirm it’s you leaves things as they were; too many wrong passwords say to wait', async ({ page }) => {
    const api = await openSecurity(page, 'passkeys');
    await page.getByRole('button', { name: /^Remove/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm it’s you' });
    for (let attempt = 0; attempt < 5; attempt += 1) await confirmItsYou(page, `wrong ${attempt}`);
    await expect(confirm.getByText('That password isn’t right. Check it and try again.')).toBeVisible();
    await confirmItsYou(page, 'wrong again');
    await expect(confirm.getByRole('alert')).toHaveText(/Too many tries\. Wait a few minutes, then try again\./);
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(page.getByRole('alertdialog', { name: 'Remove this passkey?' })).toBeVisible();
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//)).toHaveLength(1);
  });

  test('recovery email: a change waits 7 days and says from when', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-email', { recoveryEmail: 'a***@mail.example' });
    await expect(page.getByText('We use this to reach you if there’s unusual activity, or if you’re locked out. Use an email outside Yahel.')).toBeVisible();
    await expect(page.getByText('a***@mail.example')).toBeVisible();
    await expect(page.getByText('Verified')).toHaveCount(0);
    await page.getByRole('button', { name: 'Change' }).click();
    await expect(page.getByLabel('New recovery email')).toBeFocused();
    await page.getByLabel('New recovery email').fill('not an address');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Enter an email address, like name@example.com.')).toBeVisible();
    await page.getByLabel('New recovery email').fill('amara.backup@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Recovery email saved. You can use it in 7 days.')).toBeVisible();
    await expect(page.getByText(/Replacing it with a\*\*\*@mail\.example · Usable from .+\. For your safety, a new recovery email waits 7 days\./)).toBeVisible();
    expect(calls(api, 'PATCH', '/v1/me/recovery/email').map((call) => call.body)).toEqual([{ recoveryEmail: 'amara.backup@mail.example' }, { recoveryEmail: 'amara.backup@mail.example' }]);
  });

  test.describe('recovery phone', () => {
    test.use({ locale: 'en-GB', timezoneId: 'Europe/London' });

    test('a change is checked by a texted code, then waits 7 days; the browser’s own country comes first', async ({ page }) => {
      const api = await openSecurity(page, 'recovery-phone');
      await page.getByRole('button', { name: 'Add a phone number' }).click();
      await expect(page.getByRole('combobox', { name: /^Country/ })).toContainText('United Kingdom');
      await page.getByRole('combobox', { name: /^Country/ }).click();
      const options = page.getByRole('option');
      await expect(options.first()).toContainText('United Kingdom');
      await expect(options.nth(1)).toContainText('Canada');
      await page.keyboard.press('Escape');
      await page.getByLabel('Mobile number').fill('07700 900123');
      await page.getByRole('button', { name: 'Send code' }).click();
      await confirmItsYou(page);
      await expect(page.getByRole('heading', { name: 'Check your phone' })).toBeVisible();
      await expect(page.getByText('+44 07700 900123')).toBeVisible();
      expect(calls(api, 'PATCH', '/v1/me/recovery/phone').at(-1)?.body).toEqual({ phone: '+447700900123' });
      await page.getByLabel('Code').fill('Z9Z9Z9');
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(page.getByText('That code isn’t right. Check the latest text and try again.')).toBeVisible();
      await page.getByLabel('Code').fill(phoneCode);
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(toast(page, 'Recovery phone added. You can use it in 7 days.')).toBeVisible();
      await expect(page.getByText(/Usable from .+\. For your safety, a new recovery phone waits 7 days\./)).toBeVisible();
    });
  });

  test('devices: sign one out; “No, secure my account” signs it out, then changes the password, then suggests 2-Step Verification', async ({ page }) => {
    // With no passkey, 2-Step Verification is off, so it is suggested at the end.
    const api = await openSecurity(page, 'devices', { withoutPasskey: true });
    await expect(page.getByRole('link', { name: /^Windows PC/ })).toContainText('Check');
    await page.getByRole('link', { name: /^iPhone 15/ }).click();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('alertdialog', { name: 'Sign out of iPhone 15?' }).getByRole('button', { name: 'Sign out' }).click();
    await expect(toast(page, 'Signed out of iPhone 15.')).toBeVisible();
    await expect(page).toHaveURL(/\/security\/devices$/);
    await expect(page.getByRole('link', { name: /^iPhone 15/ })).toHaveCount(0);

    await page.getByRole('link', { name: /^Windows PC/ }).click();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toContainText('Someone signed in on a Windows 11 device in Abuja, Nigeria on');
    await page.getByRole('button', { name: 'No, secure my account' }).click();
    const secure = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(secure).toContainText('We’ll sign out Windows PC now');
    await secure.getByRole('button', { name: 'Sign out and continue' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Password' })).toBeVisible();
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();
    expect(calls(api, 'DELETE', /^\/v1\/auth\/devices\//).map((call) => call.path)).toEqual(['/v1/auth/devices/client-iphone', '/v1/auth/devices/client-windows']);

    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Change password' }).click();
    await confirmCurrent(page, credentials.password);
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    await expect(toast(page, 'Now turn on 2-Step Verification, so this can’t happen again.')).toBeVisible();
  });

  test('sign out all other devices keeps this one', async ({ page }) => {
    const api = await openSecurity(page, 'devices');
    await page.getByRole('button', { name: 'Sign out all other devices' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out all other devices' }).click();
    await expect(toast(page, 'Signed out of 2 other devices.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your devices' }).getByRole('link')).toHaveCount(1);
    expect(calls(api, 'POST', '/v1/auth/sessions/revoke-others')).toHaveLength(1);
  });

  test('a failed read says so and tries again', async ({ page }) => {
    await openSecurity(page, '../linked-apps');
    // Down for longer than the one automatic retry. Added after the mock, so it answers first.
    await page.route('**/api/v1/me/security', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE' } }) }));
    await page.goto(page.url().replace(/linked-apps$/, 'security'));
    await expect(page.getByRole('heading', { name: 'Your security settings couldn’t load' })).toBeVisible();
    await page.unroute('**/api/v1/me/security');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('list', { name: 'How you sign in to Yahel' })).toBeVisible();
  });

  test.describe('keyboard and focus', () => {
    test.skip(({ isMobile }) => isMobile, 'A keyboard is a desktop’s');

    test('Confirm it’s you starts in its field, keeps Tab inside, and Escape gives focus back', async ({ page }) => {
      await openSecurity(page, 'recovery-email');
      await page.getByRole('button', { name: 'Add' }).click();
      await page.getByLabel('New recovery email').fill('amara.backup@mail.example');
      await page.keyboard.press('Enter');
      const confirm = page.getByRole('dialog', { name: 'Confirm it’s you' });
      await expect(confirm.getByLabel('Enter your password')).toBeFocused();
      for (let press = 0; press < 6; press += 1) await page.keyboard.press('Tab');
      expect(await confirm.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(confirm).toBeHidden();
      await expect(page.getByLabel('New recovery email')).toBeFocused();
    });

    test('a title focused on arrival draws no ring, and one press of Tab draws one', async ({ page }) => {
      await openSecurity(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeFocused();
      const outline = (selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).outlineStyle);
      expect(await outline('h1')).toBe('none');
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none');
    });
  });
});

async function confirmCurrent(page: Page, password: string) {
  const dialog = page.getByRole('dialog', { name: 'Confirm it’s you' });
  await dialog.getByLabel('Enter your current password').fill(password);
  await dialog.getByRole('button', { name: 'Change password' }).click();
}

