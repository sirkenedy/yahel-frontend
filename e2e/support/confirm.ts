import type { Page } from '@playwright/test';
import { appUrl, stubApp, stubPasskeys, visit } from './accounts';
import type { PasskeyOutcome } from './accounts';
import { credentials, mockApi } from './api';
import type { MockApiOptions, MockPhone } from './api';

export interface ChallengeOptions extends MockApiOptions {
  /** Whose challenge: Amara's unless said. */
  email?: string;
  /** The change Yahel Account names (`do`). */
  change?: string;
  /** Where Yahel Account continues once it is answered. */
  returnPath?: string;
  /** Started for a 2-Step change: the password is no answer while 2-Step is on. */
  secondStep?: boolean;
  /** What the device's passkey prompt does. */
  passkeys?: PasskeyOutcome;
  /** The account isn't signed in in this browser any more. */
  signedOut?: boolean;
}

const readyPhone: MockPhone = { id: 'phone-1', number: '+2348031230142', first: true, addedAt: '2026-11-01T09:00:00.000Z', usableAt: '2026-11-02T09:00:00.000Z' };
/** Amara with every way set up: a passkey, her password, an authenticator app, a ready 2-Step phone and backup codes. */
export const everyWay: MockApiOptions = { security: { [credentials.email]: { authenticator: true, backupCodes: 3, phones: [readyPhone] } } };

let started = 0;

/**
 * Opens "Confirm it's you" as Yahel Account sends people there: the account signed in in this browser, a challenge
 * started for it, and the accounts app opened at `/challenge` with the challenge, the account's handle, the change and
 * Yahel Account's home to come back to. Resolves the mock and the challenge.
 */
export async function openChallenge(page: Page, options: ChallengeOptions = {}) {
  const { email = credentials.email, change = 'password', secondStep = false, passkeys = 'success', signedOut = false } = options;
  await stubPasskeys(page, passkeys);
  await stubApp(page);
  const api = await mockApi(page, options);
  const slot = signedOut ? api.remembered().find((known) => known.email === email)!.slot : api.signInAs(email);
  const handle = api.remembered().find((known) => known.email === email)!.handle;
  const id = `challenge-e2e-${++started}`;
  const returnPath = options.returnPath ?? `/u/${slot}/security/password`;
  api.security.challenges.set(id, { email, returnPath, secondStep, passkeyToken: null, texted: false });
  const home = `${appUrl}u/${slot}/`;
  await visit(page, `/challenge?c=${id}&account=${handle}&do=${change}&return=${encodeURIComponent(home)}`);
  return { api, id, slot, handle, home, returnTo: new URL(returnPath, appUrl).href };
}
