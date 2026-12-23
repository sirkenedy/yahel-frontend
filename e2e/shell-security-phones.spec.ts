import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { credentials } from './support/api';
import type { MockApi } from './support/api';
import { emailedCode } from './support/security-api';
import { openSecurity, passConfirm } from './support/security';
import { boardPhones, openAddPhone, openAddRecoveryPhone, pickCountry, unverifiedEmail, withPhones } from './support/security-screens/phones';

const calls = (api: MockApi, method: string, path: string | RegExp) => api.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const toast = (page: Page, text: string) => page.getByText(text, { exact: true });

test.describe('shell: 2-Step Verification phones', () => {
  test.use({ timezoneId: 'Africa/Lagos' });

  test('with none, a phone is added: confirm it’s you, the country (the browser’s first), the number, confirm it, saved with no code', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/phones');
    await expect(page.getByText('Add phone numbers to get sign-in codes and security alerts by text.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add phone number' }).click();
    const sentTo = await passConfirm(page, api);
    expect(sentTo.searchParams.get('do')).toBe('phone-add');

    const dialog = page.getByRole('dialog', { name: 'Add a phone number' });
    await expect(dialog).toContainText('A phone number can be used to check it’s you when you sign in, and to get alerts if there’s unusual activity.');
    await expect(dialog.getByRole('combobox', { name: /^Country/ })).toContainText('+234');
    await expect(dialog.getByText(/voice call/)).toHaveCount(0);
    await dialog.getByRole('combobox', { name: /^Country/ }).click();
    await expect(dialog.getByRole('option').first()).toContainText('Nigeria');
    await expect(dialog.getByRole('option').nth(1)).toContainText('Canada');
    await page.keyboard.press('Escape');

    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByText('Enter a valid phone number.')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('0803 555 0142');
    const confirm = page.getByRole('dialog', { name: 'Confirm your phone number' });
    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText('Make sure +234 803 555 0142 is the number you want to save. When you need it to sign in, we’ll send codes by text message.');
    await confirm.getByRole('button', { name: 'Back' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Phone number' })).toHaveValue('0803 555 0142');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await confirm.getByRole('button', { name: 'Save' }).click();

    await expect(toast(page, '+234 803 555 0142 added.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/two-step/phones').map((call) => call.body)).toEqual([{ phone: '+2348035550142' }]);
    await expect(page.getByRole('heading', { name: 'Yahel will use this number first' })).toBeVisible();
    await expect(page.getByText(/^To keep your account safe, there’s a security delay before you can use a new phone for 2-Step Verification\. Ready from /)).toBeVisible();
    await expect(page.getByText('Turn on 2-Step Verification', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage recovery phone' })).toHaveAttribute('href', '/u/0/security/recovery-phone');
  });

  test('a number already on the list goes back to the number, saying so', async ({ page }) => {
    await openAddPhone(page, withPhones());
    const dialog = page.getByRole('dialog', { name: 'Add a phone number' });
    await pickCountry(page, 'nigeria', /Nigeria/);
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('803 555 0142');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('dialog', { name: 'Confirm your phone number' }).getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('That number is already on your list.')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('803 555 0199');
    await expect(dialog.getByText('That number is already on your list.')).toBeHidden();
  });

  test('a sixth phone is refused, saying how many a person can have', async ({ page }) => {
    const fivePhones = ['0142', '2233', '3344', '4455', '5566'].map((last, index) => ({ ...boardPhones()[0]!, id: `ph-${index}`, number: `+234803555${last}`, first: index === 0 }));
    const api = await openAddPhone(page, withPhones({ phones: fivePhones }));
    const dialog = page.getByRole('dialog', { name: 'Add a phone number' });
    await pickCountry(page, 'nigeria', /Nigeria/);
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('803 555 0199');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('dialog', { name: 'Confirm your phone number' }).getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByText('You can have up to 5 phones. Remove one to add another.')).toBeVisible();
    expect(calls(api, 'POST', '/v1/me/two-step/phones')).toHaveLength(1);
  });

  test('the first and backup numbers: use one first and remove one, each with a second step while 2-Step is on', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/phones', { ...withPhones({ twoStepOn: true }), withoutPasskey: true });
    await expect(page.getByText('Turn on 2-Step Verification', { exact: true })).toBeHidden();
    await expect(page.getByText('Codes by text message')).toHaveCount(2);
    await expect(page.getByText(/^To keep your account safe/)).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Use +234 *** *** 0142 first' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Use +234 *** *** 2233 first' }).click();
    await passConfirm(page, api);
    expect(calls(api, 'POST', '/v1/me/confirm/challenges').at(-1)?.body).toEqual({ returnPath: expect.stringMatching(/^\/u\/0\/security\/two-step\/phones\?confirmed=[\w-]{16,}$/), secondStep: true });
    await expect(toast(page, '+234 *** *** 2233 is now used first.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use +234 *** *** 0142 first' })).toBeVisible();

    await page.getByRole('button', { name: 'Remove +234 *** *** 0142' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Remove +234 *** *** 0142?' });
    await expect(remove).toContainText('We won’t send sign-in codes to this number any more. It stays your recovery phone if you set it up as one.');
    await expect(remove).toContainText('This is your only second step, so 2-Step Verification will turn off.');
    await remove.getByRole('button', { name: 'Remove' }).click();
    await expect(toast(page, 'Phone number removed. 2-Step Verification is now off.')).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/me/two-step/phones/ph-first')).toHaveLength(1);
    await expect(page.getByText('Turn on 2-Step Verification', { exact: true })).toBeVisible();
  });

  test('turning on from the banner confirms it’s you, then turns it on', async ({ page }) => {
    const api = await openSecurity(page, 'two-step/phones', withPhones());
    await page.getByRole('button', { name: 'Turn on', exact: true }).click();
    expect((await passConfirm(page, api)).searchParams.get('do')).toBe('two-step-on');
    await expect(toast(page, '2-Step Verification is on.')).toBeVisible();
    await expect(page.getByText('Turn on 2-Step Verification', { exact: true })).toBeHidden();
  });
});

test.describe('shell: recovery phone', () => {
  test.use({ timezoneId: 'Europe/London' });

  test('with none, one is added from any country, saved straight away with no code', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-phone');
    await expect(page.getByText('Your recovery phone is used to reach you if we notice unusual activity in your account, or if you get locked out. We don’t use it for adverts.')).toBeVisible();
    await page.getByRole('button', { name: 'Add recovery phone' }).click();
    expect((await passConfirm(page, api)).searchParams.get('do')).toBe('recovery-phone');
    const dialog = page.getByRole('dialog', { name: 'Add recovery phone' });
    await expect(dialog).toContainText('We’ll only use it for your account’s security. Charges from your network may apply.');
    await expect(dialog.getByRole('combobox', { name: /^Country/ })).toContainText('+44');
    await pickCountry(page, 'gha', /Ghana/);
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('024 123 4567');
    await dialog.getByRole('button', { name: 'Next' }).click();
    const confirm = page.getByRole('dialog', { name: 'Confirm your phone number' });
    await expect(confirm).toContainText('Make sure +233 24 123 4567 is the number you want to save. We’ll use it to reach you if you get locked out or we notice unusual activity.');
    await confirm.getByRole('button', { name: 'Save' }).click();

    await expect(toast(page, 'Recovery phone added.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/recovery/phone').map((call) => call.body)).toEqual([{ phone: '+233241234567' }]);
    expect(calls(api, 'PATCH', /recovery/)).toHaveLength(0);
    await expect(page.getByRole('heading', { name: 'Your recovery phone' })).toBeVisible();
    await expect(page.getByText('Added just now')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add it as a 2-Step Verification phone' })).toHaveAttribute('href', '/u/0/security/two-step/phones');
  });

  test('a confirm that ran out before Save goes to confirm again and opens the dialog on the way back', async ({ page }) => {
    const api = await openAddRecoveryPhone(page);
    await page.getByRole('textbox', { name: 'Phone number' }).fill('7700 900123');
    await page.getByRole('button', { name: 'Next' }).click();
    api.security.forgetConfirm(credentials.email);
    await page.getByRole('button', { name: 'Save' }).click();
    await passConfirm(page, api);
    await expect(page.getByRole('dialog', { name: 'Add recovery phone' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Phone number' })).toHaveValue('');
  });

  test('a recovery phone is changed and removed', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-phone', withPhones({ phones: [], recoveryPhone: '+2348035550142' }));
    await expect(page.getByText('***0142')).toBeVisible();
    await expect(page.getByText('Added 20 Nov')).toBeVisible();
    await page.getByRole('button', { name: 'Change recovery phone' }).click();
    await passConfirm(page, api);
    const dialog = page.getByRole('dialog', { name: 'Update recovery phone' });
    await dialog.getByRole('textbox', { name: 'Phone number' }).fill('7700 900123');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(toast(page, 'Recovery phone updated.')).toBeVisible();
    expect(calls(api, 'PUT', '/v1/me/recovery/phone').map((call) => call.body)).toEqual([{ phone: '+447700900123' }]);

    await page.getByRole('button', { name: 'Remove recovery phone' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Remove your recovery phone?' });
    await expect(remove).toContainText('If you get locked out, we won’t be able to text you a code. You’ll need your recovery email or backup codes instead.');
    await remove.getByRole('button', { name: 'Remove' }).click();
    await expect(toast(page, 'Recovery phone removed.')).toBeVisible();
    expect(calls(api, 'DELETE', '/v1/me/recovery/phone')).toHaveLength(1);
    await expect(page.getByRole('button', { name: 'Add recovery phone' })).toBeVisible();
  });
});

test.describe('shell: recovery email', () => {
  test('an unverified address is verified with the emailed code, the wrong code told first', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-email', unverifiedEmail);
    await expect(page.getByText('a***@mail.example')).toBeVisible();
    await expect(page.getByText('Not verified yet. We can’t use it until you confirm it’s yours.')).toBeVisible();
    await expect(page.getByText('Send a code to check you can get email there.')).toBeVisible();
    await page.getByRole('button', { name: 'Send code' }).click();
    expect((await passConfirm(page, api)).searchParams.get('do')).toBe('recovery-email');

    const field = page.getByRole('textbox', { name: 'Recovery email' });
    await expect(field).toBeFocused();
    await field.fill('amara.o@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();
    const dialog = page.getByRole('dialog', { name: 'Enter the code' });
    await expect(dialog).toContainText('We sent a 6-digit code to a***@mail.example. It can take a minute to arrive.');
    expect(calls(api, 'POST', '/v1/me/recovery/email/send-code').map((call) => call.body)).toEqual([{ email: 'amara.o@mail.example' }]);
    await expect(dialog.getByRole('button', { name: /^Send a new code in \d+ s$/ })).toBeDisabled();
    await page.keyboard.type('111111');
    await expect(dialog.getByText('That code isn’t right. Check the newest email and try again.')).toBeVisible();
    await dialog.getByLabel('6-digit code').fill(emailedCode);
    await dialog.getByRole('button', { name: 'Verify' }).click();
    await expect(toast(page, 'Recovery email verified.')).toBeVisible();
    await expect(page.getByText('Verified', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send code' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/u/0/security');
  });

  test('with none, an address is checked before it is sent, and too many wrong codes ask for a new one', async ({ page }) => {
    const api = await openSecurity(page, 'recovery-email');
    await page.getByRole('button', { name: 'Add recovery email' }).click();
    await passConfirm(page, api);
    const field = page.getByRole('textbox', { name: 'New recovery email' });
    await field.fill('amara');
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Enter a full email address.')).toBeVisible();
    await field.fill(credentials.email);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Use an email outside Yahel, so it still works if you lose this account.')).toBeVisible();
    await field.fill('amara.o@mail.example');
    await page.getByRole('button', { name: 'Next' }).click();

    const dialog = page.getByRole('dialog', { name: 'Enter the code' });
    await dialog.getByRole('button', { name: 'Verify' }).click();
    await expect(dialog.getByText('Enter all 6 digits.')).toBeVisible();
    api.failNext('/v1/me/recovery/email/verify', 429, 'TOKEN_MAX_ATTEMPTS');
    // A whole code is sent as soon as it is typed.
    await dialog.getByLabel('6-digit code').fill('222222');
    await expect(dialog.getByText('Too many wrong tries. Send a new code.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('No recovery email yet')).toBeVisible();
  });
});
