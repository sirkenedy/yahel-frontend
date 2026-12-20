import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { appCode, boardDevices, credentials, mockApi, newPassword, phoneCode, profile, requestId, takenAddress } from './support/api';
import type { MockApi } from './support/api';
import { stubPasskeys } from './support/accounts';
import { signInTo } from './support/linked-apps';
import { confirmItsYou, openSecurity } from './support/security';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });
// Board dates leave out the year when it is this one; the fixtures are in 2026.
const novemberTwentieth = /20 Nov( 2026)?/;

test.describe('shell: Security and sign-in', () => {
  test('the overview: how you sign in, your devices and your linked apps, nothing from later parts', async ({ page, isMobile }) => {
    await openSecurity(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeFocused();
    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Your Yahel Account' }).getByRole('link', { name: 'Security and sign-in' })).toHaveAttribute('aria-current', 'page');
    const how = page.getByRole('list', { name: 'How you sign in to Yahel' });
    // Amara's passkey is a second step already, as the backend counts it.
    await expect(how.getByRole('link', { name: /^2-Step Verification/ })).toContainText('2-Step Verification is on');
    await expect(how.getByRole('link', { name: /^Password/ })).toContainText(novemberTwentieth);
    await expect(how.getByRole('link', { name: /^Passkeys/ })).toContainText('1 passkey');
    await expect(how.getByRole('link', { name: /^Recovery phone/ })).toContainText('Add a mobile phone number');
    await expect(how.getByRole('link', { name: /^Recovery email/ })).toContainText('Add a recovery email');
    await expect(page.getByRole('link', { name: 'Authenticator app' })).toHaveAttribute('href', /\/security\/two-step$/);

    const devices = page.getByRole('list', { name: 'Your devices' });
    await expect(devices.getByRole('link', { name: /^MacBook Pro/ })).toContainText('This device');
    await expect(devices.getByRole('link', { name: /^iPhone 15/ })).toContainText('iOS 18 · Lagos, Nigeria');
    const manage = devices.getByRole('link', { name: /^Manage all devices/ });
    await expect(manage).toContainText('3');
    // The count stays on the title's line at every width.
    const title = await manage.getByText('Manage all devices').boundingBox();
    const count = await manage.getByText('3', { exact: true }).boundingBox();
    expect(Math.abs(title!.y + title!.height / 2 - (count!.y + count!.height / 2))).toBeLessThan(title!.height / 2);
    await expect(page.getByRole('link', { name: /^See all linked apps/ })).toContainText('6 apps');

    // Recommendations, recent activity and "Find a lost phone" come later (3b, 3c).
    await expect(page.getByText(/security recommendations|Recent security activity|Find a lost phone/)).toHaveCount(0);
  });

  test('the overview says when its devices or linked apps could not load, and tries again', async ({ page }) => {
    const api = await mockApi(page);
    // Down for longer than the one automatic retry. Added after the mock, so they answer first.
    const paths = ['**/api/v1/auth/devices', '**/api/v1/me/linked-apps'];
    for (const path of paths) await page.route(path, (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE' } }) }));
    await signInTo(page, api, '/security');
    await expect(page.getByText('Your devices couldn’t load.')).toBeVisible();
    await expect(page.getByText('Your linked apps couldn’t load.')).toBeVisible();
    for (const path of paths) await page.unroute(path);
    await page.getByRole('button', { name: 'Try again' }).first().click();
    await expect(page.getByRole('list', { name: 'Your devices' }).getByRole('link', { name: /^iPhone 15/ })).toBeVisible();
    await expect(page.getByText('Your devices couldn’t load.')).toHaveCount(0);
  });

  test('change password, keeping this device signed in and, once ticked, signing out the others', async ({ page }) => {
    const api = await openSecurity(page);
    await page.getByRole('link', { name: /^Password/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Password' })).toBeFocused();
    await expect(page.getByText(/^Choose a strong password you don’t use anywhere else\. Last changed 20 Nov( 2026)?\.$/)).toBeVisible();
    await expect(page.getByText('8 characters or more. A short phrase like “sunny mango river 42” is easy to remember and hard to guess.')).toBeVisible();

    // By length alone, the same scale as the accounts app and Admin.
    await page.getByLabel('New password', { exact: true }).fill('short');
    await expect(page.getByText('Strength: Too weak')).toBeVisible();
    await page.getByLabel('New password', { exact: true }).fill('Ab1!efgh');
    await expect(page.getByText('Strength: Fair')).toBeVisible();
    await page.getByLabel('New password', { exact: true }).fill('abcdefghijkl');
    await expect(page.getByText('Strength: Good')).toBeVisible();
    // A long password holding the first name stays at Good.
    await page.getByLabel('New password', { exact: true }).fill('Amara loves Lekki 94!');
    await expect(page.getByText('Strength: Good')).toBeVisible();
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

    // Laid out as every other "Confirm it's you": the account's face, name and address above the field.
    const dialog = page.getByRole('dialog', { name: 'Confirm it’s you' });
    await expect(dialog.getByText(credentials.email)).toBeVisible();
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

  test('a passphrase is taken; only a refusal of the password rule is told at the field; any other says so in the dialog; too many tries say to wait', async ({ page }) => {
    const api = await openSecurity(page, 'password');
    const change = async (password: string) => {
      await page.getByLabel('New password', { exact: true }).fill(password);
      await page.getByLabel('Confirm new password').fill(password);
      await page.getByRole('button', { name: 'Change password' }).click();
    };

    await page.route('**/api/v1/me/password', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Validation failed' }, meta: { requestId, validationErrors: ['newPassword must be between 8 and 128 characters'] } }) }), { times: 1 });
    await change(newPassword);
    await confirmCurrent(page, credentials.password);
    await expect(page.getByText('Use between 8 and 128 characters.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    api.failNext('/v1/me/password', 400, 'BAD_REQUEST');
    await change(newPassword);
    await confirmCurrent(page, credentials.password);
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(/That didn’t go through/);
    await page.keyboard.press('Escape');

    api.failNext('/v1/me/password', 429, 'TOO_MANY_REQUESTS');
    await change(newPassword);
    await confirmCurrent(page, credentials.password);
    await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(/Too many tries\. Wait a few minutes, then try again\./);
    await page.keyboard.press('Escape');

    // The server's rule is length only: a phrase of plain words, with no capital or symbol, is taken.
    await change('sunny mango river 42');
    await confirmCurrent(page, credentials.password);
    await expect(toast(page, 'Password changed.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/password').at(-1)?.body).toEqual({ currentPassword: credentials.password, newPassword: 'sunny mango river 42', revokeOtherSessions: false });
  });

  test('2-Step Verification: confirm it’s you, the authenticator app, backup codes, on, then new codes and off', async ({ page }) => {
    const api = await openSecurity(page, '', { withoutPasskey: true });
    await page.getByRole('link', { name: /^2-Step Verification/ }).click();
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    // Trusted devices aren't built, so the page doesn't promise them.
    await expect(page.getByText(/devices you trust/)).toHaveCount(0);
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
    // Typing again clears what the last try said, and nothing claims the connection failed.
    await page.getByLabel('Enter the 6-digit code from the app').fill('2468');
    await expect(page.getByText('That code didn’t work.', { exact: false })).toHaveCount(0);
    await expect(page.getByText(/That didn’t go through/)).toHaveCount(0);
    await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await page.getByRole('button', { name: 'Next' }).click();

    // The backend turned it on with the right code: the step says so, and finishes with Done.
    await expect(page.getByText('2-Step Verification is now on. Save your backup codes to finish.')).toBeVisible();
    const codes = page.getByRole('list', { name: 'Backup codes' }).getByRole('listitem');
    await expect(codes).toHaveCount(10);
    const download = page.waitForEvent('download');
    // By keyboard: a press where Confirm it's you's actions were, just after it closed, is dropped as half a double press.
    await page.getByRole('button', { name: 'Download' }).press('Enter');
    expect((await download).suggestedFilename()).toBe('yahel-backup-codes.txt');
    await expect(page.getByRole('button', { name: 'Turn on 2-Step Verification' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Tick the box once you’ve saved your codes somewhere safe.')).toBeVisible();
    // By keyboard: a press where the dialog's actions were, within half a second of it closing, is taken for the second
    // half of a double press and dropped (AccountDialog), and this test moves faster than that.
    await page.getByRole('checkbox', { name: 'I’ve saved my backup codes' }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('heading', { name: '2-Step Verification is on' })).toBeVisible();
    await expect(page.getByText('Next time you sign in on a new device, we’ll use: Authenticator app.')).toBeVisible();
    // Nothing of the set-up's secret or codes is left in the page's memory of requests.
    expect(await page.evaluate(() => document.body.innerText.includes('jbsw'))).toBe(false);
    await page.getByRole('link', { name: 'Done' }).click();
    await expect(page.getByRole('link', { name: /^2-Step Verification/ })).toContainText('2-Step Verification is on');

    await page.getByRole('link', { name: /^2-Step Verification/ }).click();
    await expect(page.getByText('Backup', { exact: true })).toBeVisible();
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
    api.failNext('/v1/me/mfa/totp', 429, 'TOO_MANY_REQUESTS');
    await off.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await off.getByRole('button', { name: 'Turn off' }).click();
    await expect(off.getByRole('alert')).toHaveText(/Too many tries\. Wait a few minutes, then try again\./);
    await off.getByRole('button', { name: 'Try again' }).click();
    await expect(toast(page, '2-Step Verification is off. Your account is now easier to break into.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/me/mfa/totp').map((call) => call.body)).toEqual([{ code: '000000' }, { code: appCode }, { code: appCode }]);
  });

  test('a double press on the set-up’s Next, at each step, sends once', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', { withoutPasskey: true });
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).dblclick();
    await expect(page.getByRole('heading', { name: 'How should we check it’s you?' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/confirm')).toHaveLength(1);

    await page.getByRole('button', { name: 'Next' }).dblclick();
    await expect(page.getByRole('heading', { name: 'Check it works' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/totp/enrol')).toHaveLength(1);

    await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await page.getByRole('button', { name: 'Next' }).dblclick();
    await expect(page.getByRole('heading', { name: 'Save your backup codes' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/totp/confirm')).toHaveLength(1);
  });

  test('Back and Forward move through the set-up; a reload starts it again, and one on the backup codes says they were lost and offers new ones', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', { withoutPasskey: true });
    const heading = (name: string) => page.getByRole('heading', { name });
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(heading('How should we check it’s you?')).toBeVisible();
    await expect(page).toHaveURL(/two-step\?step=choose$/);

    // Back goes a step back, not out of the page; Forward never skips the step it would have to redo.
    await page.goBack();
    await expect(page.getByLabel('Enter your password')).toBeVisible();
    await page.goBack();
    await expect(heading('Protect your account with a second step')).toBeVisible();
    await page.goForward();
    await expect(heading('Protect your account with a second step')).toBeVisible();
    await expect(page).toHaveURL(/two-step$/);

    // A reload in the middle starts the set-up again at Confirm it's you.
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(heading('Check it works')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Enter your password')).toBeVisible();
    await expect(page).toHaveURL(/two-step\?step=confirm$/);

    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(heading('Save your backup codes')).toBeVisible();
    // On the codes, Back keeps them on screen: they can't be shown again.
    await page.goBack();
    await expect(heading('Save your backup codes')).toBeVisible();
    await expect(page.getByText('Save your backup codes before you leave: they can’t be shown again.')).toBeVisible();

    // A reload on the codes, before they were saved, says so and offers new ones.
    await page.reload();
    await expect(page.getByText('The page was reloaded before your backup codes were saved, so they can’t be shown again. Get new ones and keep them somewhere safe.')).toBeVisible();
    await expect(page).toHaveURL(/two-step$/);
    await page.getByRole('status').getByRole('button', { name: 'Get new backup codes' }).or(page.getByRole('alert').getByRole('button', { name: 'Get new backup codes' })).click();
    const fresh = page.getByRole('dialog', { name: 'Get new backup codes' });
    await fresh.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await fresh.getByRole('button', { name: 'Get codes' }).click();
    await expect(heading('Save your backup codes')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/mfa/backup-codes/regenerate')).toHaveLength(1);
  });

  test('once the set-up has finished, Back leaves for the overview rather than into the set-up', async ({ page }) => {
    await openSecurity(page, 'two-step', { withoutPasskey: true });
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByLabel('Enter your password').fill(credentials.password);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Enter the 6-digit code from the app').fill(appCode);
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('checkbox', { name: 'I’ve saved my backup codes' }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('heading', { name: '2-Step Verification is on' })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeVisible();
  });

  test('a passkey-only second step opens on managing it, with a way to add the authenticator app', async ({ page }) => {
    await openSecurity(page, 'two-step');
    await expect(page.getByText(/Your second step:\s*Passkey/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Turn off' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Add an authenticator app' }).click();
    await expect(page.getByLabel('Enter your password')).toBeVisible();
    await page.goBack();
    await expect(page.getByText(/Your second step:\s*Passkey/)).toBeVisible();
  });

  test('add a passkey on this device, confirming it’s you first, then remove it', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await openSecurity(page, 'passkeys');
    await expect(page.getByText('Yahel still asks for your password. A passkey replaces the second step, so you don’t need codes.')).toBeVisible();
    // The challenge is fetched when the page opens; this one needs Confirm it's you first.
    await expect.poll(() => calls(api, 'POST', '/v1/auth/passkey/register/begin').length).toBe(1);
    await page.getByRole('button', { name: 'Create a passkey' }).click();
    await confirmItsYou(page);
    // The device's prompt opens only inside a press, so the next press makes the passkey with the challenge fetched after the confirm.
    await expect(page.getByText('You’re confirmed. Select Create a passkey again to make it.')).toBeVisible();
    await page.getByRole('button', { name: 'Create a passkey' }).dblclick();
    await expect(toast(page, 'Passkey created.')).toBeVisible();
    // Two unnamed passkeys are told apart.
    await expect(page.getByRole('button', { name: 'Remove Passkey 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Passkey 2' })).toBeVisible();
    expect(calls(api, 'POST', '/v1/auth/passkey/register/finish')).toHaveLength(1);

    await page.getByRole('button', { name: 'Remove Passkey 2' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await expect(dialog).not.toContainText('2-Step Verification turns off');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await expect(toast(page, 'Passkey removed. You can still sign in with your password.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Passkeys' })).toBeFocused();
  });

  test('the last passkey: with a password, the dialog warns it turns 2-Step Verification off; a refusal from the server is told', async ({ page }) => {
    const api = await openSecurity(page, 'passkeys');
    // The first removal is refused as the server refuses an account's last way in; other requests pass to the mock.
    let refused = false;
    await page.route('**/api/v1/auth/passkey/*', (route) => {
      if (refused || route.request().method() !== 'DELETE') return route.fallback();
      refused = true;
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'PASSKEY_LAST_SIGN_IN_METHOD', message: 'Last' } }) });
    });
    await page.getByRole('button', { name: 'Remove Passkey' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove this passkey?' });
    await expect(dialog).toContainText('It’s your last passkey, so 2-Step Verification turns off.');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(/This passkey is how you sign in\. Add another passkey or set a password first\./);
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Passkey removed. You can still sign in with your password.')).toBeVisible();
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByRole('link', { name: /^2-Step Verification/ })).toContainText('2-Step Verification is off');
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//).length).toBeGreaterThanOrEqual(2);
  });

  test('an account without a password confirms it’s it with a passkey, and can’t remove its last one', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await openSecurity(page, 'recovery-email', { passwordless: [credentials.email] });
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByLabel('New recovery email').fill('amara.backup@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();
    // With no field to fill, it is a question: an alert dialog. Its challenge was fetched when it opened.
    const confirm = page.getByRole('alertdialog', { name: 'Confirm it’s you' });
    await expect(confirm.getByLabel('Enter your password')).toHaveCount(0);
    await expect.poll(() => calls(api, 'POST', '/v1/me/confirm/passkey/begin').length).toBe(1);
    await confirm.getByRole('button', { name: 'Use your passkey' }).click();
    await expect(toast(page, 'Recovery email saved. You can use it in 7 days.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/confirm/passkey/begin')).toHaveLength(1);
    expect(calls(api, 'POST', '/v1/me/confirm/passkey/finish')).toHaveLength(1);

    await page.getByRole('link', { name: 'Back' }).click();
    await page.getByRole('link', { name: /^Passkeys/ }).click();
    await expect(page.getByText('You sign in with a passkey instead of a password. Keep more than one, in case you lose a device.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Passkey' })).toBeDisabled();
    await expect(page.getByText(/Add another passkey or set a password first\./)).toBeVisible();
  });

  test('a passwordless account’s Confirm it’s you turns to the passkey when the server says there is no password', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passwordless: [credentials.email] });
    // The summary never arrives on this page, so the dialog can't know there is no password.
    await page.route('**/api/v1/me/security', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE' } }) }));
    await signInTo(page, api, '/security/devices');
    await page.getByRole('button', { name: 'Sign out all other devices' }).click();
    await page.getByRole('alertdialog', { name: 'Sign out all other devices?' }).getByRole('button', { name: 'Sign out all other devices' }).click();
    await confirmItsYou(page, 'anything');
    const confirm = page.getByRole('alertdialog', { name: 'Confirm it’s you' });
    await confirm.getByRole('button', { name: 'Use your passkey' }).click();
    await expect(toast(page, 'Signed out of 2 other devices.')).toBeVisible();
  });

  test('closing Confirm it’s you leaves things as they were, and the same action asks again; too many wrong passwords say to wait', async ({ page }) => {
    const api = await openSecurity(page, 'passkeys');
    await page.getByRole('button', { name: /^Remove/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm it’s you' });
    // One try at a time, as a person types: a press while the last is still being checked is dropped.
    const answered = () => page.waitForResponse((response) => response.url().endsWith('/api/v1/me/confirm'));
    for (let attempt = 0; attempt < 5; attempt += 1) await Promise.all([answered(), confirmItsYou(page, `wrong ${attempt}`)]);
    await expect(confirm.getByText('That password isn’t right. Check it and try again.')).toBeVisible();
    await Promise.all([answered(), confirmItsYou(page, 'wrong again')]);
    await expect(confirm.getByRole('alert')).toHaveText(/Too many tries\. Wait a few minutes, then try again\./);
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(page.getByRole('alertdialog', { name: 'Remove this passkey?' })).toBeVisible();
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//)).toHaveLength(1);

    // The same action again opens the dialog again, fresh, and goes through once confirmed.
    await page.getByRole('alertdialog', { name: 'Remove this passkey?' }).getByRole('button', { name: 'Remove' }).click();
    await expect(confirm).toBeVisible();
    await expect(confirm.getByLabel('Enter your password')).toHaveValue('');
    await expect(confirm.getByRole('alert')).toHaveCount(0);
  });

  test('cancelling Confirm it’s you, then trying the same change again, makes it once confirmed', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-email');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByLabel('New recovery email').fill('amara.backup@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm it’s you' });
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByText(/That didn’t go through/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Next' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Recovery email saved. You can use it in 7 days.')).toBeVisible();
    expect(calls(api, 'PATCH', '/v1/me/recovery/email')).toHaveLength(3);
  });

  test('two changes waiting on Confirm it’s you at once are both made after one confirm', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await openSecurity(page, 'passkeys');
    await expect.poll(() => calls(api, 'POST', '/v1/auth/passkey/register/begin').length).toBe(1);
    // A slow challenge: the passkey's request is still waiting when the removal asks too.
    await page.route('**/api/v1/auth/passkey/register/begin', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.fallback();
    });
    await page.getByRole('button', { name: 'Create a passkey' }).click();
    await page.getByRole('button', { name: 'Remove Passkey' }).click();
    const asked = page.waitForResponse((response) => response.url().endsWith('/passkey/register/begin') && response.status() === 403);
    await page.getByRole('alertdialog', { name: 'Remove this passkey?' }).getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('dialog', { name: 'Confirm it’s you' }).waitFor();
    await asked;
    await page.unroute('**/api/v1/auth/passkey/register/begin');
    await confirmItsYou(page);
    await expect(toast(page, 'Passkey removed. You can still sign in with your password.')).toBeVisible();
    await expect(page.getByText('You’re confirmed. Select Create a passkey again to make it.')).toBeVisible();
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//)).toHaveLength(2);
  });

  test('another account taking the tab ends what was waiting on Confirm it’s you; nothing is sent for the new account', async ({ page }) => {
    const api = await mockApi(page, { remembered: [{ email: credentials.email, displayName: profile.displayName }, { email: takenAddress, displayName: 'Kemi Adeyemi' }] });
    api.signInAs(takenAddress);
    await signInTo(page, api, '/security/recovery-email');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByLabel('New recovery email').fill('amara.backup@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm it’s you' });
    await expect(confirm).toContainText(credentials.email);
    await page.evaluate(() => {
      window.history.pushState({}, '', '/u/1/security/recovery-email');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page).toHaveURL(/\/u\/1\/security\/recovery-email$/);
    await expect(confirm).toBeHidden();
    await expect(page.getByLabel('New recovery email')).toHaveCount(0);
    expect(calls(api, 'PATCH', '/v1/me/recovery/email')).toHaveLength(1);
  });

  test('recovery email: a change waits 7 days and says from when; a refused address, once retyped, says nothing of the connection', async ({ page }) => {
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

    // The server turns an address down; typing again clears that, and nothing claims the connection failed.
    await page.getByRole('button', { name: 'Change' }).click();
    api.failNext('/v1/me/recovery/email', 422, 'VALIDATION_ERROR');
    await page.getByLabel('New recovery email').fill('amara@example.org');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Enter an email address, like name@example.com.')).toBeVisible();
    await page.getByLabel('New recovery email').fill('amara.other@mail.example');
    await expect(page.getByText('Enter an email address, like name@example.com.')).toHaveCount(0);
    await expect(page.getByText(/That didn’t go through/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(toast(page, 'Recovery email saved. You can use it in 7 days.')).toBeVisible();
    expect(calls(api, 'PATCH', '/v1/me/recovery/email').at(-1)?.body).toEqual({ recoveryEmail: 'amara.other@mail.example' });
  });

  test.describe('recovery phone', () => {
    test.use({ locale: 'en-GB', timezoneId: 'Europe/London' });

    test('a change is checked by a texted code, then waits 7 days; the browser’s own country comes first; one primary action', async ({ page }) => {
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
      // Written as it is once +44 is in front: without the leading 0.
      await expect(page.getByText('+44 7700 900123')).toBeVisible();
      expect(calls(api, 'PATCH', '/v1/me/recovery/phone').at(-1)?.body).toEqual({ phone: '+447700900123' });
      await page.getByLabel('Code').fill('Z9Z9Z9');
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(page.getByText('That code isn’t right. Check the latest text and try again.')).toBeVisible();
      // Typing again clears what the last try said, and nothing claims the connection failed.
      await page.getByLabel('Code').fill('K9');
      await expect(page.getByText('That code isn’t right.', { exact: false })).toHaveCount(0);
      await expect(page.getByText(/That didn’t go through/)).toHaveCount(0);
      await page.getByLabel('Code').fill(phoneCode);
      await page.getByRole('button', { name: 'Verify' }).click();
      await expect(toast(page, 'Recovery phone added. You can use it in 7 days.')).toBeVisible();
      await expect(page.getByText(/Usable from .+\. For your safety, a new recovery phone waits 7 days\./)).toBeVisible();
    });

    test('while a new number waits for its code, Done is not a second primary action', async ({ page }) => {
      await openSecurity(page, 'recovery-phone');
      await page.getByRole('button', { name: 'Add a phone number' }).click();
      await page.getByLabel('Mobile number').fill('07700 900123');
      await page.getByRole('button', { name: 'Send code' }).click();
      await confirmItsYou(page);
      await page.getByRole('heading', { name: 'Check your phone' }).waitFor();
      await page.getByRole('button', { name: 'Back' }).last().click();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.getByRole('button', { name: 'Enter the code' })).toBeVisible();
      await expect(page.locator('main .ws-flow-button--primary')).toHaveCount(1);
    });
  });

  test('devices: sign one out, confirming it’s you; “No, secure my account” signs it out, opens the password with signing out others ticked, then suggests 2-Step Verification', async ({ page }) => {
    // With no passkey, 2-Step Verification is off, so it is suggested at the end. A tablet stays signed in, to be signed out with the password.
    const tablet = { clientId: 'client-tablet', deviceName: 'Galaxy Tab', os: 'Android 15', firstSeenAt: '2026-01-05T10:00:00.000Z', lastSeenAt: '2026-11-30T10:00:00.000Z', lastKnownLocation: { city: 'Lagos', country: 'NG' }, current: false };
    const api = await openSecurity(page, 'devices', { withoutPasskey: true, devices: [...boardDevices(), tablet] });
    await expect(page.getByRole('link', { name: /^Windows PC/ })).toContainText('Check');
    await expect(page.getByRole('link', { name: /^Windows PC/ })).toContainText(/Last active \d+ \w{3}/);
    await expect(page.getByRole('link', { name: /^iPhone 15/ })).toContainText('Last active 2 hours ago');
    await page.getByRole('link', { name: /^iPhone 15/ }).click();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('alertdialog', { name: 'Sign out of iPhone 15?' }).getByRole('button', { name: 'Sign out' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Signed out of iPhone 15.')).toBeVisible();
    await expect(page).toHaveURL(/\/security\/devices$/);
    await expect(page.getByRole('link', { name: /^iPhone 15/ })).toHaveCount(0);
    // No moment of "this device isn't signed in" on the way out.
    await expect(page.getByText('This device isn’t signed in to your account')).toHaveCount(0);

    await page.getByRole('link', { name: /^Windows PC/ }).click();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toContainText('Someone signed in on a Windows 11 device in Abuja, Nigeria on');
    await page.getByRole('button', { name: 'No, secure my account' }).click();
    const secure = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(secure).toContainText('We’ll sign out Windows PC now');
    await expect(secure).toContainText('Then you’ll change your password');
    await secure.getByRole('button', { name: 'Sign out and continue' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Password' })).toBeVisible();
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();
    expect(calls(api, 'DELETE', /^\/v1\/auth\/devices\//).map((call) => call.path)).toEqual(['/v1/auth/devices/client-iphone', '/v1/auth/devices/client-iphone', '/v1/auth/devices/client-windows']);

    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    const others = page.getByRole('checkbox', { name: /Sign out of 1 other device/ });
    await expect(others).toBeChecked();
    await page.getByRole('button', { name: 'Change password' }).click();
    await confirmCurrent(page, credentials.password);
    await expect(page.getByRole('heading', { name: 'Protect your account with a second step' })).toBeVisible();
    await expect(toast(page, 'Now turn on 2-Step Verification, so this can’t happen again.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/password').at(-1)?.body).toMatchObject({ revokeOtherSessions: true });
  });

  test('“No, secure my account” for an account without a password goes on to its passkeys', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await openSecurity(page, 'devices/client-windows', { passwordless: [credentials.email] });
    await page.getByRole('button', { name: 'No, secure my account' }).click();
    const secure = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(secure).toContainText('Then you’ll check your passkeys and remove any you don’t recognise');
    await expect(secure).not.toContainText('password');
    await secure.getByRole('button', { name: 'Sign out and continue' }).click();
    await page.getByRole('alertdialog', { name: 'Confirm it’s you' }).getByRole('button', { name: 'Use your passkey' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Passkeys' })).toBeVisible();
    await expect(toast(page, 'We signed out Windows PC. Now check your passkeys.')).toBeVisible();
  });

  test('sign out all other devices keeps this one, confirming it’s you first', async ({ page }) => {
    const api = await openSecurity(page, 'devices');
    await page.getByRole('button', { name: 'Sign out all other devices' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out all other devices' }).click();
    await confirmItsYou(page);
    await expect(toast(page, 'Signed out of 2 other devices.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your devices' }).getByRole('link')).toHaveCount(1);
    expect(calls(api, 'POST', '/v1/auth/sessions/revoke-others')).toHaveLength(2);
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
