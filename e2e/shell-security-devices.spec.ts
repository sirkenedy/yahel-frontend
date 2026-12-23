import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { credentials } from './support/api';
import type { MockApi } from './support/api';
import { openSecurity, passConfirm } from './support/security';
import { boardEvents } from './support/security-api';
import type { MockEvent } from './support/security-api';
import { allProtected, openCheckup, openDevice, openPhone, passkeyEvent, withMoreEvents } from './support/security-screens/devices';
import { boardAccount } from './support/security-screens/overview';
import { boardPhones } from './support/security-screens/phones';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });
const confirmedFor = (sentTo: URL) => sentTo.searchParams.get('do');

test.describe('shell: Your devices', () => {
  test('groups the devices by kind, with where, when and with what each was used, and what to check (board 36)', async ({ page }) => {
    await openSecurity(page, 'devices', boardAccount);
    await expect(page.getByRole('heading', { level: 1, name: 'Your devices' })).toBeFocused();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['1 session on Mac computer', '1 session on Windows computer', '3 sessions on iPhone(s)', '1 session on Android phone']);
    await expect(page.getByRole('link', { name: /^MacBook Pro/ })).toContainText('Lagos, NigeriaChromeYour current session');
    await expect(page.getByRole('link', { name: /^Windows PC/ })).toContainText('New sign-in. Was this you?');
    await expect(page.getByRole('link', { name: /^Galaxy A12/ })).toContainText('Inactive for more than 270 days');
    await expect(page.getByRole('link', { name: /^iPhone 15/ }).first()).toContainText('16 minutes agoYahel Mail, Yahel Drive');
    await expect(page.getByRole('link', { name: /^Windows PC/ })).toHaveAttribute('href', '/u/0/security/devices/client-windows');

    const question = page.getByRole('button', { name: 'What’s a session?' }).first();
    await question.click();
    await expect(question).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('A session starts each time you sign in on a browser or app, and lasts until you sign out.', { exact: false })).toBeVisible();
  });

  test('a new sign-in asks "Was this you?", and Yes takes the question away', async ({ page }) => {
    const api = await openDevice(page, 'client-windows');
    await expect(page.getByRole('heading', { level: 1, name: 'Windows PC' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toContainText(/Someone signed in on a Windows 11 device in Abuja, Nigeria on \d+ \w+\./);
    await expect(page.getByText('Model: Windows PC')).toBeVisible();
    await page.getByRole('button', { name: 'Yes, it was me' }).click();
    await expect(toast(page, 'Thanks. We’ll remember this device.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Was this you?' })).toBeHidden();
    expect(calls(api, 'POST', '/v1/auth/devices/client-windows/recognise')).toHaveLength(1);
  });

  test('"No, secure my account" signs the device out after Confirm it’s you, then goes to change the password', async ({ page }) => {
    const api = await openDevice(page, 'client-windows');
    await page.getByRole('button', { name: 'No, secure my account' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(dialog.getByRole('listitem')).toHaveText(['We’ll sign out Windows PC now', 'Then you’ll change your password', 'Turn on 2-Step Verification after, so this can’t happen again']);
    await dialog.getByRole('button', { name: 'Sign out and continue' }).click();
    const sentTo = await passConfirm(page, api);
    expect(confirmedFor(sentTo)).toBe('secure-account');
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/password$/);
    expect(calls(api, 'DELETE', '/v1/auth/devices/client-windows')).toHaveLength(2);
  });

  test('"Don’t recognise something?" offers the same; Sign out asks, confirms it’s you and goes back to the list', async ({ page }) => {
    const api = await openDevice(page, 'client-iphone-old');
    await page.getByRole('button', { name: 'Don’t recognise something?' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Let’s secure your account' })).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Sign out of iPhone 15?' });
    await expect(dialog).toContainText('All Yahel apps on this device will sign out within an hour.');
    await dialog.getByRole('button', { name: 'Sign out' }).click();
    expect(confirmedFor(await passConfirm(page, api))).toBe('device-sign-out');
    await expect(toast(page, 'Signed out of iPhone 15.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/devices$/);
    await expect(page.getByRole('heading', { level: 2, name: '2 sessions on iPhone(s)' })).toBeVisible();
  });

  test('a phone with several apps lists them, its recent activity and the way to find it (board 38)', async ({ page }) => {
    await openDevice(page, 'client-iphone');
    await expect(page.getByRole('list').filter({ hasText: 'Yahel Mail' }).getByRole('listitem')).toHaveText(['YMYahel Mail', 'YDYahel Drive']);
    await expect(page.getByText('Model: iPhone 15')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Find device' })).toHaveAttribute('href', '/u/0/security/find/client-iphone');
    await expect(page.getByRole('link', { name: 'Lagos, Nigeria' })).toHaveAttribute('href', '/u/0/security/activity/ev-iphone');
    await page.getByRole('button', { name: 'How locations and times are worked out' }).click();
    await expect(page.getByText('Locations are approximate, based on the device’s internet address.', { exact: false })).toBeVisible();
  });

  test('this device can’t be signed out here, and a device that isn’t signed in says so', async ({ page }) => {
    await openDevice(page, 'client-macbook');
    await expect(page.getByText('This is the device you’re using now. To sign out here, use the menu under your profile picture.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toHaveCount(0);
    await page.goto('/u/0/security/devices/client-gone');
    await expect(page.getByRole('heading', { name: 'This device isn’t signed in to your account' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Your devices' })).toHaveAttribute('href', '/u/0/security/devices');
  });
});

test.describe('shell: Find your phone', () => {
  test('lists the phones and tablets, each opening its steps (board 40)', async ({ page }) => {
    await openSecurity(page, 'find', boardAccount);
    const phones = page.getByRole('list', { name: 'Select a phone or tablet' }).getByRole('link');
    await expect(phones).toHaveText([/^iPhone 15\s*Lagos, Nigeria · 16 minutes ago/, /^iPhone 15\s*Lagos, Nigeria · /, /^Galaxy A12\s*Ibadan, Nigeria · last seen/]);
    await phones.first().click();
    await expect(page).toHaveURL(/\/u\/0\/security\/find\/client-iphone$/);
    await expect(page.getByText('Last synced: Today (16 minutes ago)')).toBeVisible();
  });

  test('walks through the five steps; Yahel can’t lock the phone, but signs it out after Confirm it’s you', async ({ page }) => {
    const api = await openPhone(page);
    const step = (name: RegExp) => page.getByRole('button', { name });
    await expect(step(/Check recent security activity/)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('link', { name: 'Review events' })).toHaveAttribute('href', '/u/0/security/activity');
    await page.getByRole('button', { name: 'No, thanks' }).click();

    await expect(step(/Find and lock your iPhone/)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Yahel can’t lock an iPhone for you. Use Find My on iCloud.com', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: /Open iCloud\.com/ })).toHaveAttribute('href', 'https://www.icloud.com/find');
    await expect(step(/Check recent security activity.*\(done\)/)).toBeVisible();
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.getByText('Call your number from another phone.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Next step' }).click();

    await expect(page.getByText('on your lost phone, so no one else can get into it.', { exact: false })).toContainText(credentials.email);
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    expect(confirmedFor(await passConfirm(page, api))).toBe('device-sign-out');
    await expect(toast(page, 'Signed out of iPhone 15.')).toBeVisible();
    await expect(page.getByText('Signed out of your Yahel Account')).toBeVisible();
    await expect(page.getByText('You’re signed out on iPhone 15. Change your password if you think someone saw it.')).toBeVisible();
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.getByText('Your mobile network can block your SIM', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(toast(page, 'Good work. If your phone turns up, just sign in again.')).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/auth/devices/client-iphone')).toHaveLength(2);
  });

  test('an Android phone is sent to its maker’s service, which the step says plainly', async ({ page }) => {
    await openPhone(page, 'Find and lock your phone', 'client-android');
    await expect(page.getByText('Yahel can’t ring, find or lock your phone yet.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: /Open Find My Device/ })).toHaveAttribute('href', 'https://www.google.com/android/find');
  });

  test('with no phone signed in, says how to get one here', async ({ page }) => {
    await openSecurity(page, 'find', { ...boardAccount, security: { [credentials.email]: { devices: [] } } });
    await expect(page.getByRole('heading', { name: 'No phones found' })).toBeVisible();
  });
});

test.describe('shell: Security events', () => {
  test('a new sign-in says what it means and where it came from; Yes, it was me answers it (boards 27 and 31)', async ({ page }) => {
    const api = await openSecurity(page, 'activity/ev-windows', boardAccount);
    await expect(page.getByRole('heading', { level: 1, name: 'New sign-in on Windows PC' })).toBeFocused();
    await expect(page.getByText('If this wasn’t you, someone else may know your password. We’ll help you sign this device out.')).toBeVisible();
    await expect(page.getByText('Windows 11', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage devices' })).toHaveAttribute('href', '/u/0/security/devices');
    await page.getByRole('button', { name: 'Yes, it was me' }).click();
    await expect(toast(page, 'Thanks for confirming.')).toBeVisible();
    await expect(page.getByText('You confirmed this was you. Thanks for checking.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/security/events/ev-windows/recognise')).toHaveLength(1);
  });

  test('"No, secure account" for another device signs it out after Confirm it’s you, then the password (board 28)', async ({ page }) => {
    const api = await openSecurity(page, 'activity/ev-windows', boardAccount);
    await page.getByRole('button', { name: 'No, secure account' }).click();
    await page.getByRole('alertdialog', { name: 'Let’s secure your account' }).getByRole('button', { name: 'Sign out and continue' }).click();
    expect(confirmedFor(await passConfirm(page, api))).toBe('secure-account');
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/password$/);
    expect(calls(api, 'POST', '/v1/me/security/events/ev-windows/secure')).toHaveLength(2);
  });

  test('on this device, Yes is refused and says why; securing signs out everywhere else and undoes the passkey (boards 29 and 30)', async ({ page }) => {
    const api = await openSecurity(page, 'activity/ev-passkey', withMoreEvents);
    await expect(page.getByRole('heading', { level: 1, name: 'New passkey added to your account' })).toBeVisible();
    await expect(page.getByText('This device', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Yes, it was me' }).click();
    await expect(page.getByText('This happened on the device you’re using now, so it can’t vouch for itself.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'No, secure account' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(dialog.getByRole('listitem')).toHaveText(['Sign you out everywhere else', 'Ask you to change your password', 'Undo the change: remove the new passkey']);
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'Signed out everywhere else. Now change your password.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/password$/);
  });

  test('an account without a password keeps its last passkey, goes to its passkeys and is told so', async ({ page }) => {
    const options = { passwordless: [credentials.email], security: { [credentials.email]: { events: [{ ...passkeyEvent, added: 'AQID' }, ...boardEvents()] } } };
    const api = await openSecurity(page, 'activity/ev-passkey', options);
    await page.getByRole('button', { name: 'No, secure account' }).click();
    await expect(page.getByRole('alertdialog').getByRole('listitem')).toHaveText(['Sign you out everywhere else', 'Ask you to check your passkeys', 'Undo the change: remove the new passkey']);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Continue' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'Signed out everywhere else. Now check your passkeys. We kept your passkey, as it’s how you sign in.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/passkeys$/);
  });

  test('securing a 2-Step phone added from another device says it will remove the phone, and removes it', async ({ page }) => {
    const phoneAdded: MockEvent = { id: 'ev-phone', kind: 'two_step_phone_added', createdAt: new Date(Date.now() - 3_600_000).toISOString(), clientId: 'client-windows', isNew: true, state: 'open', ref: 'twoStepPhone', added: 'ph-backup' };
    const api = await openSecurity(page, 'activity/ev-phone', { security: { [credentials.email]: { phones: boardPhones(), events: [phoneAdded, ...boardEvents()] } } });
    await page.getByRole('button', { name: 'No, secure account' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Let’s secure your account' });
    await expect(dialog.getByRole('listitem')).toHaveText(['We’ll sign out Windows PC now', 'We’ll undo the change: remove the new phone number', 'Then you’ll change your password', 'Turn on 2-Step Verification after, so this can’t happen again']);
    await dialog.getByRole('button', { name: 'Sign out and continue' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();

    await page.goto('/u/0/security/two-step/phones');
    await expect(page.getByRole('heading', { name: 'Yahel will use this number first' })).toBeVisible();
    await expect(page.getByText('+234 *** *** 0142')).toBeVisible();
    await expect(page.getByText('+234 *** *** 2233')).toHaveCount(0);
  });

  test('an event older than 28 days, or not this account’s, isn’t here', async ({ page }) => {
    await openSecurity(page, 'activity/ev-nothing', boardAccount);
    await expect(page.getByRole('heading', { name: 'This activity isn’t here' })).toBeVisible();
  });
});

test.describe('shell: Recent security activity', () => {
  test('lists the last 28 days by day, with what is new and what to check (board 25)', async ({ page }) => {
    await openSecurity(page, 'activity', withMoreEvents);
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/^Today · \d+ \w+ \d{4}$/);
    const windows = page.getByRole('link', { name: /New sign-in on Windows PC/ });
    await expect(windows).toContainText('NewCheck this');
    await expect(windows).toContainText('Abuja, NigeriaWindows 11');
    await expect(page.getByRole('link', { name: /Sign-in step added: Passkey/ })).toContainText('New');
    await windows.click();
    await expect(page).toHaveURL(/\/u\/0\/security\/activity\/ev-windows$/);
  });

  test('"See unfamiliar activity?" leads to the checkup with its devices open (board 26)', async ({ page }) => {
    await openSecurity(page, 'activity', boardAccount);
    await page.getByRole('button', { name: 'See unfamiliar activity?' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'See something you don’t recognise?' });
    await expect(dialog.getByRole('listitem')).toHaveText(['Sign out of devices you don’t know', 'Change your password', 'Check your recovery details and second steps']);
    await dialog.getByRole('button', { name: 'Secure your account' }).click();
    await expect(page).toHaveURL(/\/u\/0\/security\/checkup\?open=devices$/);
    await expect(page.getByRole('button', { name: /^Your devices/ })).toHaveAttribute('aria-expanded', 'true');
  });

  test('shows more activity a page at a time', async ({ page }) => {
    const many: MockEvent[] = Array.from({ length: 23 }, (_, index) => ({ id: `ev-${index}`, kind: 'password_changed', createdAt: new Date(Date.now() - (index + 1) * 3_600_000).toISOString(), clientId: 'client-macbook', isNew: false, state: 'open', ref: null }));
    await openSecurity(page, 'activity', { ...boardAccount, security: { [credentials.email]: { events: many } } });
    await expect(page.getByRole('link', { name: /Password changed/ })).toHaveCount(20);
    await page.getByRole('button', { name: 'Show more activity' }).click();
    await expect(page.getByRole('link', { name: /Password changed/ })).toHaveCount(23);
    await expect(page.getByRole('button', { name: 'Show more activity' })).toBeHidden();
  });

  test('with nothing in 28 days, says all is quiet', async ({ page }) => {
    await openSecurity(page, 'activity', { ...boardAccount, security: { [credentials.email]: { events: [] } } });
    await expect(page.getByRole('heading', { name: 'All quiet' })).toBeVisible();
  });
});

test.describe('shell: Security checkup', () => {
  test('counts what to do and opens the first section, whose actions lead to their pages (board 20)', async ({ page }) => {
    await openCheckup(page);
    await expect(page.getByRole('heading', { level: 1, name: 'You have 6 recommended actions' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/Sign-in & recovery\s*Complete 4 recommended actions/, /Your devices\s*1 new sign-in to check/, /Recent security activity\s*1 event to check/, /Your linked apps\s*1 app has risky access/]);
    await expect(page.getByRole('button', { name: /^Sign-in & recovery/ })).toHaveAttribute('aria-expanded', 'true');
    const tiles = page.getByRole('group', { name: 'Sign-in & recovery' });
    await expect(tiles.getByRole('link')).toHaveText(['Verify', 'Add phone', 'Turn on', 'Add passkey']);
    await expect(tiles.getByRole('link', { name: 'Add phone' })).toHaveAttribute('href', '/u/0/security/recovery-phone');
    await expect(page.getByRole('link', { name: 'Continue to your Yahel Account' })).toHaveAttribute('href', '/u/0/');
  });

  test('devices: Yes remembers one, Sign out confirms it’s you and comes back to the devices (board 21)', async ({ page }) => {
    const api = await openCheckup(page, 'Your devices');
    await page.getByRole('button', { name: 'What’s a session?' }).click();
    await expect(page.getByText('One phone can have a session in each Yahel app.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(toast(page, 'Thanks. We’ll remember Windows PC.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /^Your devices/ })).toContainText('6 sessions on 4 kinds of device');

    await page.getByRole('button', { name: 'Sign out', exact: true }).first().click();
    await page.getByRole('alertdialog', { name: 'Sign out of iPhone 15?' }).getByRole('button', { name: 'Sign out' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'Signed out of iPhone 15.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Your devices/ })).toHaveAttribute('aria-expanded', 'true');
  });

  test('devices: "No, sign out" secures the account as from the device’s page', async ({ page }) => {
    const api = await openCheckup(page, 'Your devices');
    await page.getByRole('button', { name: 'No, sign out' }).click();
    await page.getByRole('alertdialog', { name: 'Let’s secure your account' }).getByRole('button', { name: 'Sign out and continue' }).click();
    await passConfirm(page, api);
    await expect(toast(page, 'We signed out Windows PC. Now change your password.')).toBeVisible();
    await expect(page).toHaveURL(/\/u\/0\/security\/password$/);
  });

  test('activity: the newest events open their pages; unfamiliar activity opens the devices in place (board 22)', async ({ page }) => {
    await openCheckup(page, 'Recent security activity');
    const events = page.getByRole('list', { name: 'Recent security activity' }).getByRole('link');
    await expect(events).toHaveText([/^New sign-in on Windows PC.*Abuja, Nigeria/, /^New sign-in on iPhone 15/, /^Recovery email changed/]);
    await expect(page.getByRole('link', { name: 'See all activity' })).toHaveAttribute('href', '/u/0/security/activity');
    await page.getByRole('button', { name: 'See unfamiliar activity?' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Secure your account' }).click();
    await expect(page.getByRole('button', { name: /^Your devices/ })).toHaveAttribute('aria-expanded', 'true');
  });

  test('linked apps: Looks fine marks one reviewed; Remove access asks, then removes it (board 23)', async ({ page }) => {
    const api = await openCheckup(page, 'Your linked apps');
    const apps = page.getByRole('group', { name: 'Your linked apps' });
    await expect(apps.getByText('Can read all your email')).toHaveCount(1);
    await expect(apps.getByRole('link', { name: 'About Kanban Cloud' })).toHaveAttribute('href', '/u/0/linked-apps/kanban-cloud');
    await apps.getByRole('button', { name: 'Looks fine' }).first().click();
    await expect(toast(page, 'Kanban Cloud keeps its access.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/linked-apps/kanban-cloud/reviewed')).toHaveLength(1);

    await apps.getByRole('button', { name: 'Remove access' }).last().click();
    await page.getByRole('alertdialog', { name: 'Remove Market Ledger’s access?' }).getByRole('button', { name: 'Remove access' }).click();
    await expect(toast(page, 'Market Ledger can no longer use your data.')).toBeVisible();
    await expect(apps.getByText('Market Ledger')).toHaveCount(0);
  });

  test('with nothing to do, says no issues were found (board 24)', async ({ page }) => {
    await openSecurity(page, 'checkup', allProtected);
    await expect(page.getByRole('heading', { level: 1, name: 'No issues found' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/Your recovery details and second steps are set/, /\d+ sessions? on \d+ kinds? of device/, /No activity in the last 28 days/, /No apps have access to your data/]);
    await expect(page.getByRole('list', { name: 'Security checkup' }).getByRole('button', { expanded: true })).toHaveCount(0);
  });
});
