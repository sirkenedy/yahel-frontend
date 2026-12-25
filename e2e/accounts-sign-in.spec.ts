import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { accountsUrl, at, openChangePasswordStep, openCodeStep, openEmailStep, openHelpStep, openNewPasswordStep, openPasswordStep, openBrokenStep, openRecoverCodeStep, openRecoverStep, passkeysOffered, signInWithPassword, stubApp, stubPasskeys, visit } from './support/accounts';
import { backupCode, credentials, emailCode, mockApi, oauthRequest, pendingEmail, pendingPassword, resetCode, secondStepCode, temporaryCredentials, textedCode, twoStepCredentials } from './support/api';
import type { MockPhone } from './support/api';

const readyPhone: MockPhone = { id: 'phone-1', number: '+2348031230142', first: true, addedAt: '2026-11-01T09:00:00.000Z', usableAt: '2026-11-02T09:00:00.000Z' };

const newPassword = 'Sunrise over Lekki 94!';
const password = (page: Page) => page.getByLabel('Password', { exact: true });
const loginCalls = (api: Awaited<ReturnType<typeof mockApi>>) => api.calls.filter((call) => call.path === '/v1/auth/login');

test.describe('accounts: sign in with a password', () => {
  test('email, then password, then signed in', async ({ page }) => {
    const api = await mockApi(page);
    await signInWithPassword(page);

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/done'));
    await expect(page.getByText(credentials.email, { exact: true })).toBeVisible();
    expect(loginCalls(api)).toHaveLength(1);
    expect(loginCalls(api)[0]!.body).toMatchObject({ email: credentials.email, password: credentials.password });
  });

  test('a wrong password reads the same as an unknown address, and keeps what was typed', async ({ page }) => {
    await mockApi(page);
    const messages: string[] = [];
    for (const email of [credentials.email, 'nobody@nowhere.example']) {
      await openPasswordStep(page, email);
      await password(page).fill('not the password');
      await page.getByRole('button', { name: 'Sign in' }).click();
      // Said beside the field it is about, which is marked invalid and takes focus.
      await expect(password(page)).toHaveAccessibleDescription(/don’t match/);
      await expect(password(page)).toHaveAttribute('aria-invalid', 'true');
      await expect(password(page)).toBeFocused();
      messages.push((await password(page).evaluate((field) => document.getElementById(field.getAttribute('aria-describedby')?.split(' ')[0] ?? '')?.textContent)) ?? '');
      await expect(password(page)).toHaveValue('not the password');
      await expect(page).toHaveURL(at('/signin/password'));
    }
    expect(messages[0]).toBe(messages[1]);
  });

  test('an empty email or password is explained beside the field and sends nothing', async ({ page }) => {
    const api = await mockApi(page);
    await openEmailStep(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Enter your email.')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();

    await page.getByLabel('Email').fill('not-an-email');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('That doesn’t look like an email address.')).toBeVisible();

    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Enter your password.', { exact: true }).last()).toBeVisible();
    await expect(password(page)).toBeFocused();
    expect(loginCalls(api)).toHaveLength(0);
  });

  test('a lost connection is reported plainly and the attempt can be repeated', async ({ page }) => {
    const api = await mockApi(page, { offline: true });
    await signInWithPassword(page);

    // No answer while the browser says it is online: told on the step, which stays as it was.
    await expect(page.getByRole('alert').filter({ hasText: 'We can’t reach Yahel right now' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Enter your password.' })).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => loginCalls(api).length).toBe(2);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    await expect(password(page)).toHaveValue(credentials.password);
  });

  test('too many attempts is reported plainly', async ({ page }) => {
    await mockApi(page, { rateLimited: true });
    await signInWithPassword(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Sign-in is paused for a while.' })).toBeFocused();
    await expect(page.getByRole('main')).toContainText('we’ve paused sign-in for a while');
    await expect(page.getByRole('main')).not.toContainText(`for ${credentials.email}`);
  });

  test('pressing Sign in twice sends one request', async ({ page }) => {
    const api = await mockApi(page);
    await openPasswordStep(page);
    await password(page).fill(credentials.password);

    await page.getByRole('button', { name: 'Sign in' }).dblclick();

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    expect(loginCalls(api)).toHaveLength(1);
  });

  test('the password can be shown and hidden, and is hidden again on submit', async ({ page }) => {
    await mockApi(page);
    await openPasswordStep(page);
    await password(page).fill('not the password');

    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password(page)).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(password(page)).toHaveAccessibleDescription(/don’t match/);
    await expect(password(page)).toHaveAttribute('type', 'password');
    await expect(password(page)).toHaveValue('not the password');
  });

  test('nothing sensitive reaches the address bar or web storage', async ({ page }) => {
    await mockApi(page);
    const seen: string[] = [];
    page.on('framenavigated', (frame) => seen.push(frame.url()));
    await openCodeStep(page);
    await page.getByLabel('6-digit code').fill(secondStepCode);
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();

    const addresses = seen.join(' ');
    for (const secret of [twoStepCredentials.password, encodeURIComponent(twoStepCredentials.password), secondStepCode, twoStepCredentials.email, encodeURIComponent(twoStepCredentials.email), 'challenge-']) {
      expect(addresses).not.toContain(secret);
    }
    const stored = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
    for (const secret of [twoStepCredentials.password, secondStepCode, 'access-', 'challenge-', 'refresh', 'handle-']) expect(stored).not.toContain(secret);
    // Only which of this browser's accounts the tab uses, so a reload returns to it, and when "Not now" was pressed on
    // "Simplify your sign-in", by a hash of the account's handle: no token of any kind.
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => !/^yahel\.passkey-offer\.[0-9a-f]{8}$/.test(key)))).toEqual([]);
    expect(await page.evaluate(() => ({ ...sessionStorage }))).toEqual({ 'yahel.slot': '2' });
  });

  test('says it is showing demo data while stand-ins are on', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/signin');

    await expect(page.getByRole('note')).toHaveText('Demo data');
    await signInWithPassword(page);
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    await expect(page.getByRole('note')).toHaveText('Demo data');
  });
});

test.describe('accounts: a new password an administrator asked for', () => {
  const changeCalls = (api: Awaited<ReturnType<typeof mockApi>>) => api.calls.filter((call) => call.path === '/v1/auth/password-change-required');
  const field = (page: Page) => page.getByLabel('New password', { exact: true });

  test('the temporary password leads to choosing a new one, which signs in', async ({ page }) => {
    const api = await mockApi(page);
    await openChangePasswordStep(page);

    await expect(page).toHaveURL(at('/signin/change-password'));
    await expect(page.getByText('Your administrator asked for a new one.', { exact: false })).toBeVisible();
    await expect(page.getByLabel('6-character code')).toHaveCount(0);
    await expect(field(page)).toHaveAttribute('autocomplete', 'new-password');
    await field(page).fill('sunrise');
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(field(page)).toHaveAccessibleDescription(/Use 8 or more characters\./);
    expect(changeCalls(api)).toHaveLength(0);

    await field(page).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Efe.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/done'));
    expect(changeCalls(api).map((call) => call.body)).toEqual([{ passwordChangeToken: 'password-change-1', newPassword }]);
    // Nothing sent the person to Forgot password.
    expect(api.calls.filter((call) => call.path === '/v1/auth/forgot-password')).toHaveLength(0);
  });

  test('the temporary password again is turned down beside the field, and another can be tried', async ({ page }) => {
    const api = await mockApi(page);
    await openChangePasswordStep(page);

    await field(page).fill(temporaryCredentials.password);
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(field(page)).toHaveAccessibleDescription(/Choose a password that’s different from your temporary one\./);
    await expect(field(page)).toBeFocused();

    await field(page).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page).toHaveURL(at('/signin/done'));
    expect(changeCalls(api)).toHaveLength(2);
  });

  test('a token that ran out sends the person back to sign in again, saying why', async ({ page }) => {
    const api = await mockApi(page);
    await openChangePasswordStep(page);
    api.failNext('/v1/auth/password-change-required', 401, 'INVALID_TOKEN');

    await field(page).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText('Sign in again, then choose your new password.')).toBeVisible();

    await password(page).fill(temporaryCredentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a new password.' })).toBeVisible();
  });

  test('a temporary password that ran out offers a reset instead', async ({ page }) => {
    const api = await mockApi(page);
    await openChangePasswordStep(page);
    api.failNext('/v1/auth/password-change-required', 401, 'TEMPORARY_PASSWORD_EXPIRED');

    await field(page).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page.getByText('Your temporary password has run out')).toBeVisible();
    await page.getByRole('link', { name: 'Reset your password' }).click();
    await expect(page).toHaveURL(at('/signin/recover'));
  });

  test('the step cannot be opened without a sign-in that asked for it', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/signin/change-password');
    await expect(page).not.toHaveURL(at('/signin/change-password'));
  });
});

test.describe('accounts: two-step sign-in', () => {
  test('a code from the authenticator app completes sign-in', async ({ page }) => {
    const api = await mockApi(page);
    await openCodeStep(page);
    await expect(page).toHaveURL(at('/signin/code'));

    await page.getByLabel('6-digit code').fill(secondStepCode);

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    const challenge = api.calls.find((call) => call.path === '/v1/auth/mfa/challenge');
    expect(challenge!.body).toMatchObject({ challengeToken: 'challenge-1', code: secondStepCode, trustDevice: false });
  });

  test('an incomplete or wrong code is explained, and spaces in a code are ignored', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);
    const code = page.getByLabel('6-digit code');
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code');

    await code.fill('4829');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByText('Enter all 6 digits.')).toBeVisible();

    // Typed or pasted with spaces, the code still lands as six digits.
    await code.fill('000 000');
    await expect(code).toHaveValue('000000');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(code).toHaveAccessibleDescription(/That code didn’t work/);
    await expect(code).toBeFocused();
    await expect(page).toHaveURL(at('/signin/code'));
  });

  test('sign-in by a code texted to a ready 2-Step phone', async ({ page }) => {
    const api = await mockApi(page, { security: { [twoStepCredentials.email]: { authenticator: true, twoStepOn: true, backupCodes: 10, phones: [readyPhone] } } });
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Text me a code instead' }).click();
    await expect(page.getByText('Enter the 6-digit code we texted to ***0142.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Send a new code in 0:/ })).toBeVisible();

    await page.getByLabel('6-digit code').fill(textedCode);
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(api.calls.find((call) => call.path === '/v1/auth/mfa/challenge')!.body).toMatchObject({ code: textedCode, method: 'sms' });
  });

  test('without a ready 2-Step phone no text is offered', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);
    await expect(page.getByRole('button', { name: 'Use a backup code' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Text me a code instead' })).toHaveCount(0);
  });

  test('sign-in with a passkey as the second step', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passkeysFor: [twoStepCredentials.email] });
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await page.getByRole('button', { name: 'Use your passkey' }).click();

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(api.calls.find((call) => call.path === '/v1/auth/mfa/challenge/passkey/begin')!.body).toEqual({ challengeToken: 'challenge-1' });
    // The email step may fetch the public challenge ahead, for a passkey sign-in; the second step never uses it.
    const afterPassword = api.calls.slice(api.calls.findIndex((call) => call.path === '/v1/auth/login'));
    expect(afterPassword.some((call) => call.path === '/v1/auth/passkey/authenticate/begin')).toBe(false);
    expect(api.calls.find((call) => call.path === '/v1/auth/mfa/challenge')!.body).toMatchObject({ challengeToken: 'challenge-1', passkeyChallengeToken: expect.stringMatching(/^webauthn-authentication-/), passkeyResponse: { id: 'AQID' } });
  });

  test("the second step's passkey prompt offers only this account's passkeys", async ({ page }) => {
    await stubPasskeys(page, 'waiting');
    await mockApi(page, { passkeysFor: [twoStepCredentials.email], morePasskeys: { [credentials.email]: ['BAUG'] } });
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await page.getByRole('button', { name: 'Use your passkey' }).click();

    await expect.poll(() => passkeysOffered(page)).toEqual([['AQID']]);
  });

  test('signing in with the app code while a passkey is offered never begins a passkey check', async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passkeysFor: [twoStepCredentials.email] });
    await openCodeStep(page);
    await expect(page.getByRole('button', { name: 'Use a passkey' })).toBeVisible();

    await page.getByLabel('6-digit code').fill(secondStepCode);

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(api.calls.some((call) => call.path === '/v1/auth/mfa/challenge/passkey/begin')).toBe(false);
  });

  // The step fetches the passkey challenge once the passkey is chosen, and again from the press when that one failed: both are refused.
  const passkeyBegin = '/v1/auth/mfa/challenge/passkey/begin';

  test("a second step that ran out by the passkey's begin sends the person back to sign in again", async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passkeysFor: [twoStepCredentials.email] });
    api.failNext(passkeyBegin, 401, 'INVALID_TOKEN', undefined, 2);
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await page.getByRole('button', { name: 'Use your passkey' }).click();

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('That took too long');
    expect(await passkeysOffered(page)).toEqual([]);
    expect(api.calls.some((call) => call.path === '/v1/auth/mfa/challenge')).toBe(false);
  });

  test("a second step with its tries used up says at the passkey's begin to sign in again", async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passkeysFor: [twoStepCredentials.email], secondStepTriesUsedUp: true });
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await page.getByRole('button', { name: 'Use your passkey' }).click();

    await expect(page.getByRole('alert')).toContainText('This code no longer works');
    await expect(page.getByRole('alert')).toContainText('Sign in again to use a new one.');
    expect(await passkeysOffered(page)).toEqual([]);
    expect(api.calls.some((call) => call.path === '/v1/auth/mfa/challenge')).toBe(false);
    await page.getByRole('alert').getByRole('link', { name: 'Sign in again' }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
  });

  test("an account with no passkey left at the passkey's begin is told so, and can still sign in another way", async ({ page }) => {
    await stubPasskeys(page, 'success');
    const api = await mockApi(page, { passkeysFor: [twoStepCredentials.email] });
    api.failNext(passkeyBegin, 404, 'PASSKEY_NOT_FOUND', undefined, 2);
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await page.getByRole('button', { name: 'Use your passkey' }).click();

    await expect(page.getByRole('alert')).toContainText('This account has no passkey to use. Use another way to finish signing in.');
    expect(await passkeysOffered(page)).toEqual([]);
    await expect(page.getByRole('button', { name: 'Use your passkey' })).toBeDisabled();
    await page.getByRole('button', { name: 'Use your authenticator app' }).click();
    await page.getByLabel('6-digit code').fill(secondStepCode);

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
  });

  test('with no authenticator app, the second step opens on a passkey, and a text is there too', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { passkeysFor: [twoStepCredentials.email], security: { [twoStepCredentials.email]: { twoStepOn: true, backupCodes: 0, phones: [readyPhone] } } });
    await openCodeStep(page);

    await expect(page.getByText('Use your passkey: your fingerprint, face or screen lock.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Text me a code instead' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Use a backup code|Use your authenticator app/ })).toHaveCount(0);
  });

  test('a complete code is sent on its own, once, and an incomplete one waits for Verify', async ({ page }) => {
    const api = await mockApi(page);
    await openCodeStep(page);
    const challenges = () => api.calls.filter((call) => call.path === '/v1/auth/mfa/challenge');

    await page.getByLabel('6-digit code').fill(secondStepCode.slice(0, 5));
    await expect(page.getByRole('button', { name: 'Verify' })).toBeVisible();
    expect(challenges()).toHaveLength(0);

    await page.getByLabel('6-digit code').fill(secondStepCode);
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(challenges()).toHaveLength(1);
  });

  test('sign-in by a backup code', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);

    await page.getByRole('button', { name: 'Use a backup code' }).click();
    await page.getByLabel('Backup code').fill(backupCode);
    await page.getByRole('button', { name: 'Verify' }).click();

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
  });

  test('too many wrong codes ends the attempt with a way forward', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await page.getByLabel('6-digit code').clear();
      await page.getByLabel('6-digit code').fill(`00000${attempt}`);
      await expect(attempt < 4 ? page.getByLabel('6-digit code') : page.getByRole('alert')).toBeVisible();
      if (attempt < 4) await expect(page.getByLabel('6-digit code')).toHaveAccessibleDescription(/That code didn’t work/);
    }

    await expect(page.getByRole('alert')).toContainText('This code no longer works');
    await expect(page.getByRole('alert')).toContainText('Sign in again to use a new one.');
    await page.getByRole('alert').getByRole('link', { name: 'Sign in again' }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
  });
});

test.describe('accounts: sign in with a passkey', () => {
  test('the device confirms and the person is signed in', async ({ page }) => {
    await mockApi(page);
    await stubPasskeys(page, 'success');
    await openEmailStep(page);

    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
    await expect(page.getByRole('heading', { name: 'Confirm it’s you.' })).toBeVisible();
    await expect(page.getByText('Waiting for this device')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/done'));
  });

  test('closing the prompt is not an error: try again or use the password', async ({ page }) => {
    await mockApi(page);
    await stubPasskeys(page, 'cancelled');
    await openEmailStep(page);
    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();

    await expect(page.getByText('The passkey prompt was closed before it finished.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();

    await page.getByRole('link', { name: 'Use my password instead' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('a device without passkeys is never offered one', async ({ page }) => {
    await mockApi(page);
    await stubPasskeys(page, 'unsupported');
    await openPasswordStep(page);

    await expect(page.getByRole('button', { name: 'Use a passkey' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toHaveCount(0);

    await visit(page, '/signin/passkey');
    await expect(page).toHaveURL(at('/signin/choose'));
  });

  test('a passkey can be used from the password step, for the account already named', async ({ page }) => {
    await mockApi(page);
    await stubPasskeys(page, 'success');
    await openPasswordStep(page);

    await page.getByRole('button', { name: 'Use a passkey' }).click();

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
  });
});

test.describe('accounts: account chooser', () => {
  const chooser = (page: Page) => page.getByRole('list', { name: 'Accounts on this device' });

  test('lists the accounts on this device; a signed-out one asks for its password with the address filled in', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/signin');
    await expect(page).toHaveURL(at('/signin/choose'));

    await expect(chooser(page).getByRole('listitem')).toHaveCount(3);
    await expect(chooser(page).getByRole('listitem').first()).toContainText('Signed out');

    await page.getByRole('button', { name: new RegExp(`^Sign in to.*${credentials.email}`) }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText(credentials.email)).toBeVisible();
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
  });

  test('a brand-new browser starts at the email step, with no chooser to go back to', async ({ page }) => {
    await mockApi(page, { remembered: [] });
    await visit(page, '/signin');

    await expect(page).toHaveURL(at('/signin/email'));
    await expect(page.getByRole('link', { name: 'Back' })).toHaveCount(0);
  });

  test('a signed-in account opens at once, without a password, and says so', async ({ page }) => {
    const api = await mockApi(page, { remembered: [{ email: twoStepCredentials.email, displayName: 'Kofi Mensah', signedIn: true }] });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();

    await page.getByRole('button', { name: 'Use another account' }).click();
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    // Choosing another account signs nobody out.
    expect(api.calls.some((call) => call.path === '/v1/auth/logout')).toBe(false);
    await page.getByRole('button', { name: new RegExp(`^Switch to.*${twoStepCredentials.email}`) }).click();

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    await expect(page.getByText(`Switched to ${twoStepCredentials.email}.`)).toBeVisible();
    expect(loginCalls(api)).toHaveLength(1);
    expect(api.calls.filter((call) => call.path === '/v1/auth/refresh').map((call) => call.body)).toEqual([{ slot: 0 }]);
  });

  test('an account can be removed from this device; removing the last leads to the email step', async ({ page }) => {
    const api = await mockApi(page);
    await visit(page, '/signin');
    await page.getByRole('button', { name: 'Remove an account' }).click();

    await page.getByRole('button', { name: `Remove ${credentials.email} from this device` }).click();
    await expect(page.getByText(`${credentials.email} removed from this device.`)).toBeVisible();
    await expect(chooser(page).getByRole('listitem')).toHaveCount(2);
    expect(api.calls.find((call) => call.method === 'DELETE')?.path).toMatch(/^\/v1\/auth\/accounts\/handle-0-/);

    await page.getByRole('button', { name: /^Remove amara\.okafor/ }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/email'));
    await expect(page.getByRole('link', { name: 'Back' })).toHaveCount(0);
    expect(api.remembered()).toEqual([]);
  });

  test('a device with ten accounts says so, and leads to removing one', async ({ page }) => {
    const remembered = Array.from({ length: 10 }, (_, index) => ({ email: `person${index}@yahel.example`, displayName: `Person ${index}` }));
    await mockApi(page, { remembered });
    await openPasswordStep(page);
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('alert')).toContainText('This device is full');
    await page.getByRole('button', { name: 'Remove an account' }).click();
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove person0@yahel.example from this device' })).toBeVisible();
  });

  test('says when the accounts cannot be read, and reads them again on request', async ({ page }) => {
    await mockApi(page);
    let broken = true;
    await page.route('**/api/v1/auth/accounts', (route) => (broken ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR' } }) }) : route.fallback()));
    await visit(page, '/signin');

    await expect(page.getByRole('alert')).toContainText('We couldn’t load your accounts');
    broken = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(chooser(page).getByRole('listitem')).toHaveCount(3);
  });
});

test.describe('accounts: reading the accounts on this device', () => {
  const listCalls = (api: Awaited<ReturnType<typeof mockApi>>) => api.calls.filter((call) => call.path === '/v1/auth/accounts' && call.method === 'GET');
  const watchAborted = (page: Page) => {
    const aborted: string[] = [];
    page.on('requestfailed', (request) => {
      if (request.url().includes('/v1/auth/accounts')) aborted.push(request.url());
    });
    return aborted;
  };
  const settle = (page: Page) => page.waitForLoadState('networkidle');

  test('opening the chooser asks once, and nothing is cancelled', async ({ page }) => {
    const api = await mockApi(page);
    const aborted = watchAborted(page);
    await visit(page, '/signin');
    await expect(page.getByRole('list', { name: 'Accounts on this device' }).getByRole('listitem')).toHaveCount(3);
    await settle(page);
    expect(listCalls(api)).toHaveLength(1);
    expect(aborted).toEqual([]);
  });

  test('signing in reads the list once after the first read, and switching reads it once, with nothing cancelled', async ({ page }) => {
    const api = await mockApi(page, { remembered: [] });
    const aborted = watchAborted(page);
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
    await settle(page);
    const afterSignIn = listCalls(api).length;
    expect(afterSignIn).toBe(2);

    await page.getByRole('button', { name: `Account: ${credentials.email}` }).click();
    await page.getByRole('dialog', { name: 'Accounts' }).getByRole('button', { name: 'Add another account' }).click();
    await page.getByLabel('Email').fill(twoStepCredentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await password(page).fill(twoStepCredentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByLabel('6-digit code').fill(secondStepCode);
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    await settle(page);
    const beforeSwitch = listCalls(api).length;

    await page.getByRole('button', { name: `Account: ${twoStepCredentials.email}` }).click();
    await page.getByRole('dialog', { name: 'Accounts' }).getByRole('button', { name: new RegExp(`^Switch to.*${credentials.email}`) }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    await settle(page);
    expect(listCalls(api).length - beforeSwitch).toBe(1);
    expect(aborted).toEqual([]);
  });
});

test.describe('accounts: account menu', () => {
  const avatar = (page: Page, email = credentials.email) => page.getByRole('button', { name: `Account: ${email}` });
  const menu = (page: Page) => page.getByRole('dialog', { name: 'Accounts' });

  test('opens from the avatar on Done, shows the account in use and the others, and closes with Escape', async ({ page }) => {
    await mockApi(page, { remembered: [{ email: credentials.email, displayName: 'Amara Okafor', kind: 'business', organisation: 'Northwind Studio', role: 'ADMIN' }, { email: 'tunde@yahel.example', displayName: 'Tunde Bakare' }] });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();

    await avatar(page).click();
    await expect(menu(page).getByRole('link', { name: 'Manage your account' })).toBeFocused();
    await expect(menu(page).getByRole('link', { name: 'Manage your account' })).toHaveAttribute('href', 'http://localhost:5173/u/0/');
    await expect(menu(page).getByRole('region', { name: 'Signed in as' })).toContainText('Admin · Northwind Studio');
    await expect(menu(page).getByRole('button', { name: new RegExp(`^Sign in to.*tunde@yahel\\.example`) })).toContainText('Signed out');
    await menu(page).getByRole('button', { name: 'Hide more accounts' }).click();
    await expect(menu(page).getByRole('list', { name: 'Other accounts on this device' })).toHaveCount(0);
    await menu(page).getByRole('button', { name: 'Show more accounts' }).click();
    await expect(menu(page).getByRole('list', { name: 'Other accounts on this device' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0);
    await expect(avatar(page)).toBeFocused();

    // On a phone the panel spans the screen, so the press lands in the gutter beside it rather than on the page's heading.
    await avatar(page).click();
    const panel = (await menu(page).boundingBox())!;
    await page.mouse.click(panel.x / 2, panel.y + panel.height / 2);
    await expect(menu(page)).toHaveCount(0);
  });

  test('switches to another signed-in account, signs one out in place, and signs out to the next one', async ({ page }) => {
    const api = await mockApi(page, { remembered: [] });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
    // A second account in the same browser, added from the menu.
    await avatar(page).click();
    await menu(page).getByRole('button', { name: 'Add another account' }).click();
    await expect(page.getByLabel('Email')).toHaveValue('');
    await page.getByLabel('Email').fill(twoStepCredentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await password(page).fill(twoStepCredentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByLabel('6-digit code').fill(secondStepCode);
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(api.remembered().map(({ slot, signedIn }) => [slot, signedIn])).toEqual([[0, true], [1, true]]);

    await avatar(page, twoStepCredentials.email).click();
    await menu(page).getByRole('button', { name: new RegExp(`^Switch to.*${credentials.email}`) }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    await expect(page.getByText(`Switched to ${credentials.email}.`)).toBeVisible();

    await avatar(page).click();
    await menu(page).getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page.getByText(`Signed out of ${credentials.email}. Switched to ${twoStepCredentials.email}.`)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/logout').map((call) => call.body)).toEqual([{ slot: 0 }]);

    await avatar(page, twoStepCredentials.email).click();
    await menu(page).getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page.getByText('Signed out. Your account stays on this device.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Accounts on this device' }).getByRole('listitem')).toHaveCount(3);
  });

  test('signs every account in this browser out, keeping them listed', async ({ page }) => {
    const api = await mockApi(page, { remembered: [{ email: 'tunde@yahel.example', displayName: 'Tunde Bakare', signedIn: true }] });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
    await avatar(page).click();
    await menu(page).getByRole('button', { name: 'Sign out of tunde@yahel.example' }).click();
    await expect(page.getByText('Signed out of tunde@yahel.example.')).toBeVisible();
    await expect(menu(page).getByRole('button', { name: new RegExp(`^Sign in to.*tunde@yahel\\.example`) })).toBeVisible();

    await menu(page).getByRole('button', { name: 'Sign out of all accounts' }).click();

    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    await expect(page.getByText('Signed out of all accounts on this device.')).toBeVisible();
    expect(api.calls.some((call) => call.path === '/v1/auth/logout-browser')).toBe(true);
    expect(api.remembered().every((account) => !account.signedIn)).toBe(true);
  });

  test('a signed-out account in the menu leads to its password, with the address filled in', async ({ page }) => {
    await mockApi(page);
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();

    await avatar(page).click();
    await menu(page).getByRole('button', { name: new RegExp(`^Sign in to.*amara\\.okafor@yahel\\.example`) }).click();

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText('amara.okafor@yahel.example')).toBeVisible();
  });
});

test.describe('accounts: recovery', () => {
  test('email, code, new password, signed in', async ({ page }) => {
    const api = await mockApi(page);
    await openRecoverStep(page);
    await expect(page.getByRole('radio', { name: 'Email a•••@northwind.example' })).toBeVisible();
    await expect(page.getByText('Yahel will never ask for your password')).toBeVisible();

    await page.getByRole('radio', { name: /^Email/ }).check();
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the code.' })).toBeVisible();
    expect(api.calls.find((call) => call.path === '/v1/auth/forgot-password')!.body).toEqual({ email: credentials.email });

    await page.getByLabel('6-character code').fill(resetCode);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await expect(page.getByText(/Strong · 22 characters/)).toBeVisible();
    await page.getByRole('button', { name: 'Save and sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    expect(api.calls.find((call) => call.path === '/v1/auth/reset-password')!.body).toEqual({ email: credentials.email, token: resetCode, password: newPassword });
    expect(loginCalls(api).at(-1)!.body).toMatchObject({ email: credentials.email, password: newPassword });
  });

  test('recovery answers the same for an address with no account', async ({ page }) => {
    await mockApi(page);
    await openPasswordStep(page, 'nobody@nowhere.example');
    await page.getByRole('link', { name: 'Forgot password?' }).click();

    await expect(page.getByRole('radio', { name: 'Email n•••@nowhere.example' })).toBeVisible();
    await expect(page.getByRole('radio', { name: /^Text \+234/ })).toBeVisible();
    await page.getByRole('radio', { name: /^Email/ }).check();
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the code.' })).toBeVisible();
  });

  test('a wrong code is caught when the password is saved, and a new one can be sent', async ({ page }) => {
    const api = await mockApi(page);
    await page.clock.install();
    await openRecoverCodeStep(page);
    await page.getByLabel('6-character code').fill('WRONG1');
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Enter the code.' })).toBeVisible();
    await expect(page.getByLabel('6-character code')).toHaveAccessibleDescription(/That code didn’t work or has expired/);
    await expect(page.getByLabel('6-character code')).toBeFocused();
    expect(loginCalls(api)).toHaveLength(0);

    // A code has just been sent, so another can be asked for only after the pause.
    await expect(page.getByRole('button', { name: /^Send a new code in 0:\d\d$/ })).toHaveAttribute('aria-disabled', 'true');
    await page.clock.fastForward(31_000);
    await page.getByRole('button', { name: 'Send a new code', exact: true }).click();
    await expect(page.getByText('New code sent. Older codes no longer work.')).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/forgot-password')).toHaveLength(2);
  });

  test('a new password that breaks the rule is explained before anything is sent', async ({ page }) => {
    const api = await mockApi(page);
    await openNewPasswordStep(page);

    await expect(page.getByText('8 characters or more. A short phrase like “sunny mango river 42” is easy to remember and hard to guess.')).toBeVisible();
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page.getByText('Create a password.')).toBeVisible();

    await page.getByLabel('New password', { exact: true }).fill('short');
    await expect(page.getByText('Use 8 or more characters.')).toBeVisible();

    await page.getByLabel('New password', { exact: true }).fill('a'.repeat(129));
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(page.getByText('Use 128 characters or fewer.')).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/reset-password')).toHaveLength(0);
  });
});

test.describe('accounts: help', () => {
  test('someone who forgot their email can ask for help and return to sign-in', async ({ page }) => {
    await mockApi(page);
    await openHelpStep(page);

    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByText('Enter an email or phone number.')).toBeVisible();

    await page.getByLabel('Email or phone we can reach you on').fill('amara@personal.example');
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('heading', { name: 'We’re on it.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/help-sent'));

    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  });

  test('help is reachable from recovery when neither destination can be used', async ({ page }) => {
    await mockApi(page);
    await openRecoverStep(page);

    await page.getByRole('link', { name: 'I can’t use either of these' }).click();

    await expect(page.getByRole('heading', { name: 'Let’s find your account.' })).toBeVisible();
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Let’s get you back in.' })).toBeVisible();
  });
});

test.describe('accounts: addresses, history and reload', () => {
  test('every step has its own address and Back and Forward move between them', async ({ page }) => {
    await mockApi(page);
    await openPasswordStep(page);
    await expect(page).toHaveURL(at('/signin/password'));

    await page.goBack();
    await expect(page).toHaveURL(at('/signin/email'));
    await expect(page.getByLabel('Email')).toHaveValue(credentials.email);

    await page.goForward();
    await expect(page).toHaveURL(at('/signin/password'));
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();

    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page).toHaveURL(at('/signin/email'));
  });

  test('a reload mid-flow lands on the first step, never on one whose data is gone', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);

    await page.reload();

    await expect(page).toHaveURL(at('/signin/choose'));
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
  });

  for (const step of ['password', 'code', 'passkey', 'recover', 'recover-code', 'new-password', 'help-sent', 'done']) {
    test(`opening /signin/${step} directly goes to a step that can be shown`, async ({ page }) => {
      await mockApi(page);
      await visit(page, `/signin/${step}`);

      await expect(page).toHaveURL(at(step === 'help-sent' ? '/signin/help' : '/signin/choose'));
    });
  }

  test('once signed in, a reload stays on Done for that account, and sign-in stays open to add another', async ({ page }) => {
    const api = await mockApi(page);
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/refresh').map((call) => call.body)).toEqual([{ slot: 0 }]);

    await visit(page, '/signin');
    await expect(page.getByRole('button', { name: new RegExp(`^Switch to.*${credentials.email}`) })).toBeVisible();
    await visit(page, '/signin/done');
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
  });

  test('the root address and unknown addresses are handled', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/');
    await expect(page).toHaveURL(at('/signin/choose'));

    await visit(page, '/nowhere');
    await expect(page.getByRole('heading', { name: 'That page isn’t here.' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
  });

  test('focus moves into each new step', async ({ page, isMobile }) => {
    await mockApi(page);
    await visit(page, '/signin');
    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeFocused();

    await page.getByRole('button', { name: 'Use another account' }).click();
    // A keyboard is likely on desktop, so typing can start at once; on touch the heading takes focus.
    await expect(isMobile ? page.getByRole('heading', { name: 'Welcome back.' }) : page.getByLabel('Email')).toBeFocused();

    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(isMobile ? page.getByRole('heading', { name: 'Enter your password.' }) : password(page)).toBeFocused();
  });
});

test.describe('accounts: signing in for Admin', () => {
  // The demo build has no Admin address, so Admin's place is taken by the app: what is tested is who may leave.
  const appUrl = 'http://localhost:5173/';
  const forAdmin = `?return=${encodeURIComponent(appUrl)}&for=admin`;
  const notice = (page: Page) => page.getByRole('status').filter({ hasText: 'Sign in with an administrator account.' });
  const admin = { email: twoStepCredentials.email, displayName: 'Kofi Mensah', kind: 'business' as const, organisation: 'Northwind Studio', role: 'ADMIN' as const, signedIn: true };
  const personal = { email: 'amara.okafor@yahel.example', displayName: 'Amara Okafor', signedIn: true };
  const leaveForApp = (page: Page) => page.route(`${appUrl}**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>App</title>' }));

  test('the chooser asks for an administrator account; a personal account stays, saying why; an administrator goes on', async ({ page }) => {
    const api = await mockApi(page, { remembered: [admin, personal] });
    await leaveForApp(page);
    await visit(page, `/signin${forAdmin}`);

    await expect(page).toHaveURL(/\/signin\/choose\?.*for=admin/);
    await expect(notice(page)).toContainText('To sign in to Admin, use an administrator account for a Yahel workspace.');
    await expect(page.getByText('to continue to Admin')).toBeVisible();

    await page.getByRole('button', { name: new RegExp(`^Switch to.*${personal.email}`) }).click();
    await expect(page.getByRole('alert')).toHaveText(`${personal.email} isn’t an administrator of a workspace.`);
    await expect(page.getByRole('button', { name: new RegExp(`^Switch to.*${personal.email}`) })).toHaveAccessibleDescription(`${personal.email} isn’t an administrator of a workspace.`);
    await expect(page).toHaveURL(/\/signin\/choose/);
    expect(api.calls.filter((call) => call.path === '/v1/auth/refresh')).toHaveLength(0);

    await page.getByRole('button', { name: new RegExp(`^Switch to.*${admin.email}`) }).click();
    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(page.url()).toBe(`${appUrl}u/0/`);
  });

  test('signing in with another account that is not an administrator comes back to the chooser, saying so', async ({ page }) => {
    await mockApi(page, { remembered: [admin] });
    await visit(page, `/signin${forAdmin}`);
    await page.getByRole('button', { name: 'Use another account' }).click();
    await expect(page).toHaveURL(/\/signin\/email\?.*for=admin/);
    await expect(notice(page)).toBeVisible();

    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    await expect(notice(page)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText(`${credentials.email} isn’t an administrator of a workspace.`);
  });

  test('signing in with an administrator account goes straight on, as that account', async ({ page }) => {
    await mockApi(page, { remembered: [], memberships: { [credentials.email]: { organisation: 'Northwind Studio', role: 'OWNER' } } });
    await leaveForApp(page);
    await visit(page, `/signin${forAdmin}`);
    await expect(page).toHaveURL(/\/signin\/email/);
    await expect(notice(page)).toBeVisible();

    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(page.url()).toBe(`${appUrl}u/0/`);
  });

  test('says nothing of Admin for any other request, and never shows what the address asked', async ({ page }) => {
    await mockApi(page);
    await visit(page, `/signin?for=${encodeURIComponent('<b>Admin now</b>')}`);

    await expect(page).toHaveURL(/\/signin\/choose/);
    await expect(page.getByText('Sign in with an administrator account.')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText('Admin now');
  });
});

test.describe('accounts: signing in for an app', () => {
  const forApp = (id: string) => `/signin?for=oauth&request=${id}`;
  const amara = { email: credentials.email, displayName: 'Amara Okafor', kind: 'business' as const, organisation: 'Northwind Studio', role: 'MEMBER' as const, signedIn: true };

  test('names the app, and the account picked lets it in and goes to the address the server gives', async ({ page }) => {
    const api = await mockApi(page, { remembered: [amara] });
    await stubApp(page);
    await visit(page, forApp(oauthRequest.id));

    await expect(page).toHaveURL(/\/signin\/choose\?.*for=oauth/);
    await expect(page.getByText('to continue to Yahel Mail')).toBeVisible();

    await page.getByRole('button', { name: new RegExp(`^Switch to.*${amara.email}`) }).click();
    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(page.url()).toBe(oauthRequest.redirectTo);
    const approvals = api.calls.filter((call) => call.path === `/v1/oauth2/requests/${oauthRequest.id}/approve`);
    expect(approvals).toHaveLength(1);
    expect(approvals[0]!.authorization).toMatch(/^Bearer /);
  });

  test('a request that expires before the account is picked says so, and stays here', async ({ page }) => {
    const api = await mockApi(page, { remembered: [amara] });
    await stubApp(page);
    await visit(page, forApp(oauthRequest.id));
    await expect(page.getByText('to continue to Yahel Mail')).toBeVisible();
    api.failNext(`/v1/oauth2/requests/${oauthRequest.id}/approve`, 404, 'OAUTH_REQUEST_EXPIRED');

    await page.getByRole('button', { name: new RegExp(`^Switch to.*${amara.email}`) }).click();
    await expect(page.getByText('This sign-in link has expired. Go back to the app and try again.')).toBeVisible();
    expect(page.url().startsWith(accountsUrl)).toBe(true);
  });

  test('an address that is not a web address is not followed', async ({ page }) => {
    const api = await mockApi(page, { remembered: [amara], oauthRedirectTo: 'javascript:alert(document.domain)' });
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    await visit(page, forApp(oauthRequest.id));
    await page.getByRole('button', { name: new RegExp(`^Switch to.*${amara.email}`) }).click();

    await expect(page.getByText('Something went wrong on our side')).toBeVisible();
    expect(api.calls.filter((call) => call.path.endsWith('/approve'))).toHaveLength(1);
    expect(dialogs).toEqual([]);
    expect(page.url().startsWith(accountsUrl)).toBe(true);
  });

  test('an expired request says so, and signing in stays here without letting anything in', async ({ page }) => {
    const api = await mockApi(page, { remembered: [] });
    await visit(page, forApp('e'.repeat(64)));

    await expect(page.getByText('This sign-in link has expired. Go back to the app and try again.')).toBeVisible();
    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    // A request that could not be read is never approved here: the consent screens read it again and say it has expired.
    await expect(page.getByRole('heading', { name: 'This sign-in link has expired' })).toBeVisible();
    expect(api.calls.filter((call) => call.path.endsWith('/approve'))).toHaveLength(0);
    expect(page.url().startsWith(accountsUrl)).toBe(true);
  });
});

test.describe('accounts: where sign-in leads', () => {
  const appUrl = 'http://localhost:5173/';

  const finish = async (page: Page, query: string) => {
    await mockApi(page);
    await page.route(`${appUrl}**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>App</title>' }));
    await page.route('https://evil.example/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Evil</title>' }));
    await signInWithPassword(page, credentials, query);
    // Sent here with somewhere to go back to, the person goes back once signed in; otherwise Done offers the way.
    if (!query.includes('return=')) {
      await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
      await page.getByRole('button', { name: 'Continue to Yahel' }).click();
    }
    await page.waitForURL((url) => url.origin !== accountsUrl);
    return page.url();
  };

  test('goes to the app as the account just signed in to, its slot in the address, when no address was asked for', async ({ page }) => {
    expect(await finish(page, '')).toBe(`${appUrl}u/0/`);
  });

  test('returns to an allowed address, carried through every step', async ({ page }) => {
    const wanted = `${appUrl}account?tab=security`;
    expect(await finish(page, `?return=${encodeURIComponent(wanted)}`)).toBe(wanted);
  });

  test('the app’s own home, as the app asks for it, opens as the account just signed in to', async ({ page }) => {
    expect(await finish(page, `?return=${encodeURIComponent(appUrl)}`)).toBe(`${appUrl}u/0/`);
  });

  test('the app asks for a signed-out account by its handle: its password, filled in from this browser’s list, then back to its slot', async ({ page }) => {
    const api = await mockApi(page, { remembered: [{ email: 'tunde@yahel.example', displayName: 'Tunde Bakare' }, { email: credentials.email, displayName: 'Amara Okafor' }] });
    await page.route(`${appUrl}**`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>App</title>' }));
    const handle = api.remembered().find((account) => account.email === credentials.email)!.handle;

    await visit(page, `/signin?account=${handle}&return=${encodeURIComponent(appUrl)}`);
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText(credentials.email, { exact: true })).toBeVisible();
    // The handle was used and dropped; only where to go back to is kept.
    expect(page.url()).toBe(at(`/signin/password?return=${encodeURIComponent(appUrl)}`));

    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(page.url()).toBe(`${appUrl}u/1/`);
  });

  for (const [name, account] of [
    ['this browser does not know', 'handle-9-nobody'],
    ['is not a handle at all', encodeURIComponent('nobody@nowhere.example')],
  ]) {
    test(`a handle that ${name} opens the chooser and is not shown`, async ({ page }) => {
      await mockApi(page);
      await visit(page, `/signin?account=${account}`);

      await expect(page).toHaveURL(at('/signin/choose'));
      await expect(page.getByRole('main')).not.toContainText(decodeURIComponent(account!));
    });
  }

  for (const [name, address] of [
    ['another site', 'https://evil.example/steal'],
    ['a look-alike of the app', 'http://localhost:5173.evil.example/'],
    ['credentials before the host', 'http://localhost:5173@evil.example/'],
    ['a script address', 'javascript:alert(document.domain)'],
    ['a protocol-relative address', '//evil.example/'],
    ['backslashes', 'https:\\\\evil.example'],
  ]) {
    test(`ignores a return address that is ${name}`, async ({ page }) => {
      expect(await finish(page, `?return=${encodeURIComponent(address!)}`)).toBe(`${appUrl}u/0/`);
    });
  }
});

test.describe('accounts: keyboard only', () => {
  test('sign in with a password and a second step without touching the mouse', async ({ page, isMobile }) => {
    test.skip(isMobile, 'hardware keyboard flow is a desktop scenario');
    await mockApi(page);
    await visit(page, '/signin');
    await page.getByRole('heading', { name: 'Choose an account.' }).waitFor();

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Use another account' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByLabel('Email')).toBeFocused();
    await page.keyboard.type(twoStepCredentials.email);
    await page.keyboard.press('Enter');

    await expect(password(page)).toBeFocused();
    await page.keyboard.type(twoStepCredentials.password);
    await page.keyboard.press('Enter');

    await expect(page.getByLabel('6-digit code')).toBeFocused();
    await page.keyboard.type(secondStepCode);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'Welcome back, Kofi.' })).toBeFocused();
  });

  test('recovery from the password step to signed in without touching the mouse', async ({ page, isMobile }) => {
    test.skip(isMobile, 'hardware keyboard flow is a desktop scenario');
    await mockApi(page);
    await openPasswordStep(page);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Forgot password?' })).toBeFocused();
    await page.keyboard.press('Enter');

    // The destinations arrive after the step does, so focus starts on the heading and Tab reaches the choices.
    await expect(page.getByRole('heading', { name: 'Let’s get you back in.' })).toBeFocused();
    await page.getByRole('radiogroup', { name: 'Where to send the code' }).waitFor();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('radio', { name: /^Text/ })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /^Email/ })).toBeChecked();
    await page.keyboard.press('Enter');

    await expect(page.getByLabel('6-character code')).toBeFocused();
    await page.keyboard.type(resetCode);
    await page.keyboard.press('Enter');

    await expect(page.getByLabel('New password', { exact: true })).toBeFocused();
    await page.keyboard.type(newPassword);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
  });

  test('every control shows a visible focus ring', async ({ page, isMobile }) => {
    test.skip(isMobile, 'hardware keyboard flow is a desktop scenario');
    await mockApi(page);
    await openPasswordStep(page);

    const ringOfFocused = () =>
      page.evaluate(() => {
        const style = getComputedStyle(document.activeElement!);
        return { name: document.activeElement!.textContent, style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth), colour: style.outlineColor };
      });
    await expect(password(page)).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    const rings = [await ringOfFocused()];
    await page.keyboard.press('Tab');
    for (let stop = 0; stop < 3; stop += 1) {
      await page.keyboard.press('Tab');
      rings.push(await ringOfFocused());
    }

    expect(rings.map((ring) => ring.name)).toEqual(['Back', 'Show', 'Sign in', 'Forgot password?']);
    for (const ring of rings) {
      expect(ring.style).toBe('solid');
      expect(ring.width).toBeGreaterThanOrEqual(2);
      expect(ring.colour).not.toMatch(/rgba\(.*, 0\)|transparent/);
    }

    await password(page).focus();
    const frame = await password(page).evaluate((el) => getComputedStyle(el.parentElement!).boxShadow);
    expect(frame).not.toBe('none');
  });
});

test.describe('accounts: leaving a step while its request is running', () => {
  /** The first request to `path` hangs for a moment and then drops; later ones reach the mock. */
  const dropFirstSlowly = async (page: Page, path: string) => {
    let first = true;
    await page.route(`**/api${path}`, async (route) => {
      if (!first) return route.fallback();
      first = false;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.abort('internetdisconnected');
    });
  };

  test('Sign in still works after going back mid-request and returning', async ({ page }) => {
    await mockApi(page);
    await dropFirstSlowly(page, '/v1/auth/login');
    await openPasswordStep(page);
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('button', { name: 'Signing in…' })).toBeVisible();

    await page.getByRole('link', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();

    // The dropped request belongs to the visit that was left, so its failure is not shown here.
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await password(page).fill(credentials.password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
  });

  test('Send code still works after going back mid-request and returning', async ({ page }) => {
    const api = await mockApi(page);
    await dropFirstSlowly(page, '/v1/auth/forgot-password');
    await openRecoverStep(page);
    await page.getByRole('radio', { name: /^Email/ }).check();
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('button', { name: 'Sending…' })).toBeVisible();

    await page.getByRole('link', { name: 'Back' }).click();
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('button', { name: 'Send code' })).toBeVisible();

    await page.getByRole('radio', { name: /^Email/ }).check();
    await page.getByRole('button', { name: 'Send code' }).click();
    await expect(page.getByRole('heading', { name: 'Enter the code.' })).toBeVisible();
    // The dropped request never reached the backend; the one after the return did.
    expect(api.calls.filter((call) => call.path === '/v1/auth/forgot-password')).toHaveLength(1);
  });
});

test.describe('accounts: when things go wrong after the hard part', () => {
  test('a reset that worked is not undone by a sign-in that failed', async ({ page }) => {
    const api = await mockApi(page);
    await openNewPasswordStep(page);
    let dropped = false;
    await page.route('**/api/v1/auth/login', (route) => {
      if (dropped) return route.fallback();
      dropped = true;
      return route.abort('internetdisconnected');
    });
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Save and sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Your new password is saved');
    await expect(page).toHaveURL(at('/signin/password'));

    await password(page).fill(newPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Welcome back, Amara.' })).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/auth/reset-password')).toHaveLength(1);

    // The spent code is gone with the reset: Back cannot reach the new password again.
    await page.goBack();
    await expect(page).not.toHaveURL(/\/signin\/(new-password|recover-code)$/);
  });

  test('an expired second step sends the person to sign in again, with the reason', async ({ page }) => {
    await mockApi(page);
    await openCodeStep(page);
    await page.route('**/api/v1/auth/mfa/challenge', (route) =>
      route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, code: 'INVALID_TOKEN', message: 'Invalid or expired token', meta: { requestId: 'e2e' } }) }),
    );

    await page.getByLabel('6-digit code').fill(secondStepCode);

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('That took too long');
    await page.goForward();
    await expect(page).toHaveURL(at('/signin/password'));
  });
});

test.describe('accounts: page furniture', () => {
  test('each step names itself in the page title', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/signin');
    await expect(page).toHaveTitle('Choose an account · Yahel');

    await page.getByRole('button', { name: 'Use another account' }).click();
    await expect(page).toHaveTitle('Welcome back · Yahel');

    await page.getByLabel('Email').fill(credentials.email);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveTitle('Enter your password · Yahel');
  });

  test('the browser chrome colour follows the system theme, and there is no theme switch', async ({ page }) => {
    await mockApi(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await visit(page, '/signin');
    const themeColour = page.locator('meta[name="theme-color"]');
    const canvas = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ws-color-daylight-canvas').trim());

    await expect(themeColour).toHaveAttribute('content', await canvas());
    const light = await themeColour.getAttribute('content');
    await expect(page.getByRole('button', { name: /^Switch to (dark|light) mode$/ })).toHaveCount(0);

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(themeColour).not.toHaveAttribute('content', light!);
    await expect(themeColour).toHaveAttribute('content', await canvas());
  });

  test('the brand link returns to the start without reloading the page', async ({ page }) => {
    await mockApi(page);
    await openPasswordStep(page);
    await page.evaluate(() => ((window as unknown as { stillHere: boolean }).stillHere = true));

    await page.getByRole('link', { name: 'Yahel sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { stillHere?: boolean }).stillHere)).toBe(true);
  });

  test('a passkey is offered wherever the browser supports them, built-in authenticator or not', async ({ page }) => {
    await mockApi(page);
    // A browser that has WebAuthn but no fingerprint or face reader of its own: the passkey may be on a
    // phone or a security key. It is described here rather than taken from the test browser, because not
    // every engine's test build exposes WebAuthn at all.
    await page.addInitScript(() => {
      class PublicKeyCredential {
        static isUserVerifyingPlatformAuthenticatorAvailable = async () => false;
      }
      Object.defineProperty(window, 'PublicKeyCredential', { configurable: true, value: PublicKeyCredential });
      Object.defineProperty(navigator, 'credentials', { configurable: true, value: { get: async () => null } });
    });
    await openEmailStep(page);

    expect(await page.evaluate(() => (window.PublicKeyCredential as unknown as { isUserVerifyingPlatformAuthenticatorAvailable(): Promise<boolean> }).isUserVerifyingPlatformAuthenticatorAvailable())).toBe(false);
    await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
  });

  test('focus moves to the next row after an account is removed', async ({ page }) => {
    await mockApi(page);
    await visit(page, '/signin');
    await page.getByRole('button', { name: 'Remove an account' }).click();

    await page.getByRole('button', { name: /^Remove amara\.okafor/ }).click();

    await expect(page.getByRole('list', { name: 'Accounts on this device' }).getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('button', { name: `Remove ${credentials.email} from this device` })).toBeFocused();
  });
});

test.describe('accounts: when a screen fails', () => {
  test('a step that fails to show is replaced by a styled message, and Try again brings the step back', async ({ page }) => {
    await mockApi(page);
    const logged: string[] = [];
    page.on('console', (message) => void (message.type() === 'error' ? logged.push(message.text()) : null));
    await openBrokenStep(page);

    await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong on our side.' })).toBeFocused();
    await expect(page.getByText('If you contact us, quote this')).toBeVisible();
    await expect(page.getByRole('term')).toHaveText('Time');
    await expect(page.getByRole('img', { name: 'Yahel' })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('Your data stays in Africa.');
    await expect(page.getByRole('main')).not.toContainText('A step failed while it was being shown');
    expect(logged.join(' ')).toContain('A step failed while it was being shown');

    await page.getByRole('button', { name: 'Try again' }).click();

    await expect(page.getByRole('heading', { name: 'Enter your password.' })).toBeVisible();
    await expect(page.getByText(credentials.email)).toBeVisible();
  });

  test('the way back from a failed step leads to the start of sign in', async ({ page }) => {
    await mockApi(page);
    await openBrokenStep(page);

    await page.getByRole('link', { name: 'Back to sign in' }).click();

    await expect(page.getByRole('heading', { name: 'Choose an account.' })).toBeVisible();
  });
});

test.describe('accounts: confirming an email at sign-in', () => {
  const signInUnconfirmed = async (page: Page) => {
    const api = await mockApi(page);
    await signInWithPassword(page, { email: pendingEmail, password: pendingPassword });
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm your email.' })).toBeVisible();
    return api;
  };
  const codeBoxes = (page: Page) => page.getByLabel('6-character code');
  const sent = (api: Awaited<ReturnType<typeof mockApi>>, path: string) => api.calls.filter((call) => call.path === path);

  test('a right password for an unconfirmed address leads to the emailed code, which finishes signing in', async ({ page }) => {
    const api = await signInUnconfirmed(page);
    await expect(page).toHaveURL(at('/signin/confirm-email'));
    await expect(page.getByRole('main')).toContainText(`Enter the 6-character code we just sent to ${pendingEmail}`);
    // Arriving asks for a fresh code, so the link to ask again waits.
    expect(sent(api, '/v1/auth/verify-email/resend')).toHaveLength(1);
    await expect(page.getByRole('button', { name: /^Send a new code in 0:\d{2}$/ })).toHaveAttribute('aria-disabled', 'true');

    await codeBoxes(page).fill('WRONG1');
    await expect(codeBoxes(page)).toHaveAccessibleDescription(/That code didn’t work or has expired\./);
    await expect(codeBoxes(page)).toBeFocused();

    await codeBoxes(page).clear();
    await codeBoxes(page).fill(emailCode);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back, Ngozi.' })).toBeVisible();
    expect(sent(api, '/v1/auth/verify-email').at(-1)?.body).toEqual({ email: pendingEmail, token: emailCode });
    expect(loginCalls(api)).toHaveLength(2);
  });

  test('a wrong password for an unconfirmed address is told like any other, and no code is asked for', async ({ page }) => {
    const api = await mockApi(page);
    await signInWithPassword(page, { email: pendingEmail, password: 'not the password' });

    await expect(password(page)).toHaveAccessibleDescription(/don’t match/);
    expect(sent(api, '/v1/auth/verify-email/resend')).toHaveLength(0);
  });

  test('the code step exists only while the password it proved is held: Back, Forward and reload return to signing in', async ({ page }) => {
    const api = await signInUnconfirmed(page);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Enter your password.' })).toBeVisible();
    await page.goForward();
    await expect(page.getByRole('heading', { level: 1, name: 'Enter your password.' })).toBeVisible();
    await expect(page).toHaveURL(at('/signin/password'));

    await password(page).fill(pendingPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm your email.' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Choose an account\.|Welcome back\./);
    expect(sent(api, '/v1/auth/verify-email')).toHaveLength(0);
    expect(page.url()).not.toContain(pendingEmail);
  });

  /** Holds the first sign-in's answer until the test lets it through. */
  const holdFirstLogin = async (page: Page) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    await page.route('**/api/v1/auth/login', async (route) => {
      if (!first) return route.fallback();
      first = false;
      await gate;
      await route.fallback();
    });
    return release;
  };

  test('pressing Forgot password? while signing in: the answer does not pull the person back to the code step', async ({ page }) => {
    const api = await mockApi(page);
    const release = await holdFirstLogin(page);
    await signInWithPassword(page, { email: pendingEmail, password: pendingPassword });
    await expect(page.getByRole('button', { name: 'Signing in…' })).toBeVisible();

    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(at('/signin/recover'));
    release();

    await expect.poll(() => loginCalls(api).length).toBe(1);
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(at('/signin/recover'));
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm your email.' })).toHaveCount(0);
    expect(sent(api, '/v1/auth/verify-email')).toHaveLength(0);
  });

  test('going Back and on to create an account while signing in: the answer leaves the person where they went', async ({ page }) => {
    const api = await mockApi(page);
    const release = await holdFirstLogin(page);
    // Sign-up's screens arrive slowly, so the answer comes while the way out is still loading.
    let loaded: () => void = () => undefined;
    const personalLoaded = new Promise<void>((resolve) => (loaded = resolve));
    await page.route(/\/assets\/personal-steps[^/]*\.js$/, async (route) => {
      await personalLoaded;
      await route.fallback();
    });
    await signInWithPassword(page, { email: pendingEmail, password: pendingPassword });
    await expect(page.getByRole('button', { name: 'Signing in…' })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    await page.getByRole('link', { name: 'Create an account' }).click();
    release();
    await expect.poll(() => loginCalls(api).length).toBe(1);
    await page.waitForTimeout(500);
    loaded();

    await expect(page).toHaveURL(/\/personal/);
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm your email.' })).toHaveCount(0);
    expect(sent(api, '/v1/auth/verify-email')).toHaveLength(0);
  });

  test('the code step can be completed with the keyboard alone', async ({ page }) => {
    await signInUnconfirmed(page);
    await codeBoxes(page).focus();
    await page.keyboard.type(emailCode);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back, Ngozi.' })).toBeVisible();
  });
});
