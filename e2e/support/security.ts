import type { Page } from '@playwright/test';
import { settled } from './accounts-screens';
import type { Screen } from './accounts-screens';
import { shellAccountsUrl } from './api';
import type { MockApi, MockApiOptions } from './api';
import { openAccountPage } from './linked-apps';
import { authenticatorScreens } from './security-screens/authenticator';
import { devicesScreens } from './security-screens/devices';
import { overviewScreens } from './security-screens/overview';
import { phonesScreens } from './security-screens/phones';
import { searchScreens } from './security-screens/search';

/** A screen of Security and sign-in, named by its board on the "Yahel Account" canvas (for the screenshots). */
export type SecurityScreen = Screen & { board: string };

/**
 * Opens `path` of Security and sign-in (the shell), signed in to Amara's account. Resolves the mock. The accounts app's
 * "Confirm it's you" is stood in for by a blank page: `passConfirm` answers it.
 */
export async function openSecurity(page: Page, path = '', options: MockApiOptions = {}) {
  await page.route(`${shellAccountsUrl}/challenge**`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Confirm it’s you</title><h1>Confirm it’s you</h1>' }));
  return openAccountPage(page, `/security${path ? `/${path}` : ''}`, options);
}

/**
 * Waits for the shell to send the person to the accounts app's "Confirm it's you", answers the challenge as the
 * accounts app would and comes back where the challenge says. Resolves the address the shell sent them to.
 */
export async function passConfirm(page: Page, api: MockApi) {
  await page.waitForURL(`${shellAccountsUrl}/challenge?**`);
  const sentTo = new URL(page.url());
  await page.goto(api.security.passChallenge(sentTo.searchParams.get('c') ?? ''));
  return sentTo;
}

/** Every screen of Security and sign-in, for the accessibility and layout checks and the screenshots. */
export const securityPages: SecurityScreen[] = [...overviewScreens, ...authenticatorScreens, ...phonesScreens, ...devicesScreens, ...searchScreens];

export const securityScreens: Screen[] = securityPages.map(({ name, open }) => ({
  name,
  open: async (page) => {
    await open(page);
    await settled(page);
  },
}));
