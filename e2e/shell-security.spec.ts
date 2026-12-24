import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { credentials, shellAccountsUrl, signInCredentialId } from './support/api';
import type { MockApi } from './support/api';
import { openSecurity, passConfirm } from './support/security';
import { boardAccount } from './support/security-screens/overview';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });
const withTwoStepOn = { security: { [credentials.email]: { twoStepOn: true, authenticator: true, backupCodes: 8 } } };

test.describe('shell: Security and sign-in overview', () => {
  test('shows the recommendations, recent activity, how you sign in, devices by kind and linked apps, as board 19 draws them', async ({ page, isMobile }) => {
    await openSecurity(page, '', boardAccount);
    await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeFocused();
    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Your Yahel Account' }).getByRole('link', { name: /^Security and sign-in.*6 recommendations$/ })).toHaveAttribute('aria-current', 'page');

    await expect(page.getByRole('link', { name: /^You have security recommendations/ })).toContainText('6 recommended actions found in the security checkup');
    await expect(page.getByRole('link', { name: /^You have security recommendations/ })).toHaveAttribute('href', '/u/0/security/checkup');

    const activity = page.getByRole('list', { name: 'Recent security activity' });
    await expect(activity.getByRole('link')).toHaveCount(4);
    await expect(activity.getByRole('link', { name: /^New sign-in on Windows PC/ })).toContainText('Abuja, Nigeria');
    await expect(activity.getByRole('link', { name: /^New sign-in on Windows PC/ })).toContainText('Check this');
    await expect(activity.getByRole('link', { name: /^New sign-in on iPhone 15/ })).not.toContainText('Check this');
    await expect(activity.getByRole('link', { name: /^Review security activity/ })).toContainText('1 event not opened yet');

    const how = page.getByRole('list', { name: 'How you sign in to Yahel' });
    await expect(how.getByRole('link')).toHaveText([
      /^2-Step Verification\s*Off/,
      /^Passkeys and security keys\s*Use your fingerprint/,
      /^Password\s*Last changed 20 Nov/,
      /^Yahel prompt\s*Sign in on a phone to get prompts/,
      /^Authenticator\s*Add authenticator app/,
      /^2-Step Verification phones\s*Add a phone number/,
      /^Backup codes\s*Get backup codes/,
      /^Recovery phone\s*Add a mobile phone number/,
      /^Recovery email\s*Verify a\*\*\*@mail\.example/,
    ]);

    const devices = page.getByRole('list', { name: 'Your devices' });
    await expect(devices.getByRole('link', { name: /session/ })).toHaveText([/on Mac computer\s*macOS/, /on Windows computer\s*Windows 11\s*Check this/, /on iPhone\(s\)\s*iPhone 15, iPhone 15/, /on Android phone\s*Galaxy A12/]);
    await expect(devices.getByRole('link', { name: 'Find a lost device' })).toHaveAttribute('href', '/u/0/security/find');
    await expect(devices.getByRole('link', { name: /^Manage all devices/ })).toContainText('5');

    const apps = page.getByRole('list', { name: 'Your linked apps' });
    await expect(apps.getByRole('link')).toHaveText([/Kanban Cloud/, /Lagos Rides/, /Afro Notes/, /See all linked apps\s*6/]);
  });

  test('a read that fails says so with a way to try again, and the rest of the page stays', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', boardAccount);
    // The shell asks once more before it says a read failed.
    api.failNext('/v1/auth/devices', 503, undefined, undefined, 2);
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page.getByText('Your devices couldn’t load.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'How you sign in to Yahel' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('list', { name: 'Your devices' }).getByRole('link', { name: /on Mac computer/ })).toBeVisible();
  });
});

test.describe('shell: Confirm it’s you in the accounts app', () => {
  test('changing the password asks first, in the accounts app as this account, then the form changes it and goes back', async ({ page }) => {
    const api = await openSecurity(page, 'password', boardAccount);
    const sentTo = await passConfirm(page, api);
    expect(sentTo.origin).toBe(shellAccountsUrl);
    expect(Object.fromEntries(sentTo.searchParams)).toMatchObject({ account: 'handle-0-amara', do: 'password', return: expect.stringMatching(/^http:\/\/localhost:\d+\/$/) });
    expect(calls(api, 'POST', '/v1/me/confirm/challenges').map((call) => call.body)).toEqual([{ returnPath: expect.stringMatching(/^\/u\/0\/security\/password\?confirmed=[\w-]{16,}$/) }]);
    // Back from confirming, the address is clean again, so a reload doesn't pretend to be confirmed.
    await expect(page).toHaveURL(/\/u\/0\/security\/password$/);

    await expect(page.getByRole('heading', { level: 1, name: 'Password' })).toBeVisible();
    await expect(page.getByText('Choose a strong password and don’t reuse it for other accounts. Last changed 20 Nov.')).toBeVisible();
    await page.getByLabel('New password', { exact: true }).fill('sunny mango river 42');
    await expect(page.getByText('Password strength: Strong')).toBeVisible();
    await page.getByLabel('Confirm new password').fill('sunny mango river 4');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('These passwords don’t match. Try again.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/password')).toHaveLength(0);

    await page.getByLabel('Confirm new password').fill('sunny mango river 42');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(toast(page, 'Password changed.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security$/);
    expect(calls(api, 'PUT', '/v1/me/password').map((call) => call.body)).toEqual([{ newPassword: 'sunny mango river 42' }]);
  });

  test('says where you’ll stay signed in, with no tick-box to sign other devices out', async ({ page }) => {
    const api = await openSecurity(page, 'password', boardAccount);
    await passConfirm(page, api);
    await expect(page.getByText('You may be signed out of your account on some devices.')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Where you’ll stay signed in' }).click();
    const dialog = page.getByRole('dialog', { name: 'You’ll stay signed in on these devices after changing your password' });
    await expect(dialog.getByRole('listitem')).toHaveText(['Devices you use to sign in to your Yahel Account, like this one', /^Some devices where you connected your account to other apps\. To sign them out, remove the app’s access$/, 'Phones with Yahel apps you’ve used in the last 28 days']);
    await expect(dialog.getByRole('link', { name: 'remove the app’s access' })).toHaveAttribute('href', '/u/0/linked-apps');
    await expect(dialog.getByRole('link', { name: 'Your devices' })).toHaveAttribute('href', '/u/0/security/devices');
    await dialog.getByRole('button', { name: 'Close' }).last().click();
    await expect(dialog).toBeHidden();
  });

  test('a challenge that can’t start says so on the page, with a way to try again', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', boardAccount);
    api.failNext('/v1/me/confirm/challenges', 429, 'TOO_MANY_REQUESTS');
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await page.getByRole('link', { name: /^Password/ }).click();
    await expect(page.getByText('Too many tries. Wait a few minutes, then try again.')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await passConfirm(page, api);
    await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
  });
});

test.describe('shell: 2-Step Verification', () => {
  test('with no second step, turning on asks for one first, each leading to its page', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', boardAccount);
    await expect(page.getByText('On devices you trust, we won’t ask every time.')).toBeVisible();
    const steps = page.getByRole('list', { name: 'Second steps' });
    await expect(steps.getByRole('link')).toHaveText([/Add a passkey/, /Sign in on a phone to get prompts/, /Add authenticator app/, /Add a phone number/, /Get backup codes/]);
    await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
    const need = page.getByRole('dialog', { name: 'Add a second step first' });
    await expect(need.getByRole('link')).toHaveText([/^Passkey/, /^Authenticator app/, /^Phone number\s*A code by text message$/]);
    await expect(need.getByRole('link', { name: /^Authenticator app/ })).toHaveAttribute('href', '/u/0/security/two-step/authenticator');
    await need.getByRole('button', { name: 'Not now' }).click();
    await expect(need).toBeHidden();
    expect(calls(api, 'POST', '/v1/me/two-step/on')).toHaveLength(0);
  });

  test('turning on confirms it’s you, then finishes by itself and suggests backup codes', async ({ page }) => {
    const api = await openSecurity(page, 'two-step');
    await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
    const sentTo = await passConfirm(page, api);
    expect(sentTo.searchParams.get('do')).toBe('two-step-on');
    const on = page.getByRole('dialog', { name: '2-Step Verification is on' });
    await expect(on).toContainText('Get backup codes too, so you can still get in if you lose your phone.');
    await expect(on.getByRole('link', { name: 'Get backup codes' })).toHaveAttribute('href', '/u/0/security/two-step/backup-codes');
    await on.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('On since today. We ask for a second step when you sign in on a new device.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/two-step/on')).toHaveLength(2);
  });

  test('turning off asks first, then confirms it’s you with a second step and says what changed', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', withTwoStepOn);
    await page.getByRole('button', { name: 'Turn off' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Turn off 2-Step Verification?' });
    await expect(dialog).toContainText('Anyone who learns your password could get into your account.');
    await dialog.getByRole('button', { name: 'Turn off' }).click();
    await passConfirm(page, api);
    expect(calls(api, 'POST', '/v1/me/confirm/challenges').at(-1)?.body).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\?confirmed=[\w-]{16,}$/), secondStep: true });
    await expect(toast(page, '2-Step Verification is off. Your account is now easier to break into.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Turn on 2-Step Verification' })).toBeVisible();
  });

  test('turning off when the organisation requires it confirms it’s you first, then is refused, and the page says why', async ({ page }) => {
    const api = await openSecurity(page, 'two-step', { security: { [credentials.email]: { ...withTwoStepOn.security[credentials.email], twoStepRequiredByOrganisation: true } } });
    await page.getByRole('button', { name: 'Turn off' }).click();
    await page.getByRole('alertdialog', { name: 'Turn off 2-Step Verification?' }).getByRole('button', { name: 'Turn off' }).click();
    // As the backend: the recent-confirm guard answers before the organisation's rule.
    await passConfirm(page, api);
    await expect(page.getByText('Your organisation requires 2-Step Verification, so it can’t be turned off.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/confirm/challenges')).toHaveLength(1);
    expect(calls(api, 'POST', '/v1/me/two-step/off')).toHaveLength(2);
    await expect(page.getByRole('button', { name: 'Turn off' })).toBeVisible();
  });
});

test.describe('shell: a crafted way back', () => {
  const forged = 'Zk9yZ2VkLW5vbmNlLTEyMzQ1';

  test('opening a resume address directly finishes no change, whatever it names, and the address is cleaned', async ({ page }) => {
    const api = await openSecurity(page, '', withTwoStepOn);
    for (const address of [
      `/u/0/security/passkeys?confirmed=${forged}&resume=passkey-remove&target=${signInCredentialId}`,
      `/u/0/security/passkeys?confirmed=1&resume=passkey-remove&target=${signInCredentialId}`,
      `/u/0/security/two-step?confirmed=${forged}&resume=two-step-off`,
    ]) {
      await page.goto(address);
      await expect(page).toHaveURL(new RegExp(`${address.split('?')[0]!.replace(/\//g, '\\/')}$`));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
    expect(calls(api, 'DELETE', /^\/v1\/auth\/passkey\//)).toHaveLength(0);
    expect(calls(api, 'POST', '/v1/me/two-step/off')).toHaveLength(0);
    expect(calls(api, 'POST', '/v1/me/confirm/challenges')).toHaveLength(0);
  });

  test('a forged confirmed mark doesn’t skip Confirm it’s you before the password, phone and recovery forms', async ({ page }) => {
    const api = await openSecurity(page, '', { withoutPasskey: true });
    await page.goto(`/u/0/security/password?confirmed=${forged}`);
    await page.waitForURL(`${shellAccountsUrl}/challenge?**`);
    expect(new URL(page.url()).searchParams.get('do')).toBe('password');

    for (const [path, button, change] of [
      ['two-step/phones', 'Add phone number', 'phone-add'],
      ['recovery-phone', 'Add recovery phone', 'recovery-phone'],
      ['recovery-email', 'Add recovery email', 'recovery-email'],
    ] as const) {
      await page.goto(`/u/0/security/${path}?confirmed=${forged}`);
      await page.getByRole('button', { name: button }).click();
      await page.waitForURL(`${shellAccountsUrl}/challenge?**`);
      expect(new URL(page.url()).searchParams.get('do')).toBe(change);
    }
    expect(calls(api, 'POST', '/v1/me/confirm/challenges')).toHaveLength(4);
  });
});
