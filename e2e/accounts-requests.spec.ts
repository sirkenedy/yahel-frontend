import { expect, test } from './support/test';
import { openCodeStep, stubPasskeys } from './support/accounts';
import { mockApi, secondStepCode, twoStepCredentials } from './support/api';
import { openChallenge } from './support/confirm';
import { countApiRequests } from './support/request-count';

// Every API call of "Confirm it's you" and the sign-in second step happens once per page load or action. Run against a
// dev server too: StrictMode only runs its effects twice in development.

test.describe('accounts: each API call happens once', () => {
  for (const [name, options] of [
    ['opening Confirm it’s you on the password', {}],
    ['opening Confirm it’s you on this device’s passkey', { passkeyOnThisDevice: true }],
  ] as const) {
    test(name, async ({ page }) => {
      const requests = countApiRequests(page);
      await openChallenge(page, options);
      await requests.settle();
      requests.expectEachOnce(name);
      expect(requests.reads()).toContain('GET /api/v1/me');
    });
  }

  test('choosing the passkey at the second step asks for one challenge', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { passkeysFor: [twoStepCredentials.email] });
    const requests = countApiRequests(page);
    await openCodeStep(page);
    await requests.settle();
    requests.reset();

    await page.getByRole('button', { name: 'Use a passkey' }).click();
    await requests.settle();
    requests.expectEachOnce('choosing the passkey');
    expect(requests.sent()).toEqual(['POST /api/v1/auth/mfa/challenge/passkey/begin']);
  });

  test('the second step reads this device and the passkeys once to decide on Simplify your sign-in', async ({ page }) => {
    await stubPasskeys(page, 'success');
    await mockApi(page, { passkeyOffer: true });
    const requests = countApiRequests(page);
    await openCodeStep(page);
    await requests.settle();
    requests.reset();

    await page.getByLabel('6-digit code').fill(secondStepCode);
    await expect(page.getByRole('heading', { name: 'Simplify your sign-in.' })).toBeVisible();
    await requests.settle();
    requests.expectEachOnce('the second step and the offer');
    expect(requests.reads()).toEqual(expect.arrayContaining(['GET /api/v1/auth/devices', 'GET /api/v1/auth/passkey/list']));
    expect(requests.reads().filter((name) => name.startsWith('GET /api/v1/me/security'))).toEqual([]);
  });
});
