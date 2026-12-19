import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { boardLinkedApps, credentials, mockApi, profile, takenAddress } from './support/api';
import type { MockApi } from './support/api';
import { openAccountPage, openApp, signInTo } from './support/linked-apps';

const removals = (api: MockApi) => api.calls.filter((call) => call.method === 'DELETE' && call.path.startsWith('/v1/me/linked-apps/')).map((call) => call.path);
const row = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) });

test.describe('shell: Yahel Account, linked apps', () => {
  test('the shell opens on Yahel Account’s Linked apps, each tab with its count', async ({ page, isMobile }) => {
    await openAccountPage(page, '/');
    await expect(page).toHaveURL(/\/u\/\d\/linked-apps$/);
    await expect(page.getByRole('link', { name: 'Yahel', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeFocused();
    // The menu lists only the sections that exist. On a phone it is out of view until opened.
    if (!isMobile) await expect(page.getByRole('navigation', { name: 'Your Yahel Account' }).getByRole('listitem')).toHaveText(['Linked apps']);
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (6)' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Access to your data (3)' })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Linked accounts/ })).toHaveCount(0);
    await expect(row(page, 'Kanban Cloud')).toContainText('Last used today');
    await expect(row(page, 'Lagos Rides')).toContainText('Last used yesterday');
    await expect(row(page, 'Market Ledger')).toContainText('Last used 4 months ago');
    await expect(row(page, 'Market Ledger')).toContainText('Reads email');
    // An app's logo is never loaded: it would tell the developer who is looking.
    expect(await page.locator('img').count()).toBe(0);

    await page.getByRole('searchbox', { name: 'Search linked apps' }).fill('rides');
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveText([/Lagos Rides/]);
    await page.getByRole('searchbox', { name: 'Search linked apps' }).fill('nothing like it');
    await expect(page.getByText('No apps match.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveCount(6);
  });

  test('access to your data narrows by product', async ({ page }) => {
    await openAccountPage(page);
    await page.getByRole('tab', { name: 'Access to your data (3)' }).click();
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveCount(3);
    await expect(row(page, 'Kanban Cloud')).toContainText('Access to Calendar');
    await page.getByRole('button', { name: 'Mail', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Mail', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('tabpanel').getByRole('link')).toHaveText([/Market Ledger/]);
  });

  test('tabs move with the arrow keys', async ({ page }) => {
    await openAccountPage(page);
    await page.getByRole('tab', { name: /^Sign in with Yahel/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: /^Access to your data/ })).toBeFocused();
    await expect(page.getByRole('tab', { name: /^Access to your data/ })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab', { name: /^Sign in with Yahel/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('an unverified app that reads email is flagged, with what it can do and who makes it', async ({ page }) => {
    await openApp(page, 'Market Ledger');
    await expect(page.getByRole('region', { name: 'This app can read all your email' })).toContainText('Market Ledger hasn’t been verified by Yahel and hasn’t been used for 4 months. If you don’t need it, remove its access.');
    await expect(page.getByText('Read all your email', { exact: true })).toBeVisible();
    await expect(page.getByText('Restricted')).toBeVisible();
    await expect(page.getByText('developers@marketledger.example')).toBeVisible();
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveAttribute('href', 'https://marketledger.example/privacy');
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByRole('button', { name: /Report/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Keep access' }).click();
    await expect(page.getByRole('region', { name: 'This app can read all your email' })).toHaveCount(0);
    await expect(page.getByText('Market Ledger keeps its access.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Market Ledger' })).toBeFocused();
  });

  test('a link the app gave that is not a web address is not a link', async ({ page }) => {
    const apps = boardLinkedApps();
    apps[0]!.about = { ...apps[0]!.about, privacyPolicyUrl: 'javascript:alert(1)' };
    await openAccountPage(page, '/linked-apps/kanban-cloud', { linkedApps: apps });
    await expect(page.getByRole('heading', { level: 1, name: 'Kanban Cloud' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Privacy policy/ })).toHaveCount(0);
  });

  test('stopping Sign in with Yahel removes it at once and says so; focus goes to the page title', async ({ page }) => {
    const api = await openApp(page, 'Market Ledger');
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Stop using Sign in with Yahel?' });
    await expect(dialog).toHaveAccessibleDescription(/You won’t be able to sign in to Market Ledger with Yahel\./);
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Stop using' }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText('You no longer sign in to Market Ledger with Yahel.')).toBeVisible();
    expect(removals(api)).toEqual(['/v1/me/linked-apps/market-ledger']);
    await expect(page.getByRole('heading', { name: 'Sign in with Yahel', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Market Ledger' })).toBeFocused();

    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (5)' })).toBeVisible();
    await page.getByRole('tab', { name: /^Access to your data/ }).click();
    await expect(row(page, 'Market Ledger')).toBeVisible();
  });

  for (const [app, opener, confirm, part] of [
    ['Lagos Rides', 'Stop using Sign in with Yahel', 'Stop using', 'signIn'],
    ['Market Ledger', 'Remove access', 'Remove access', 'data'],
    ['Kanban Cloud', 'Remove all connections', 'Remove all', 'all'],
  ] as const) {
    test(`a double press on “${confirm}” sends one removal and lands on nothing underneath`, async ({ page, isMobile }) => {
      await page.clock.install();
      const api = await openApp(page, app);
      await page.getByRole('button', { name: opener }).last().click();
      const button = page.getByRole('alertdialog').getByRole('button', { name: confirm });
      if (isMobile) {
        const box = (await button.boundingBox())!;
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      } else {
        await button.dblclick();
      }
      await expect(page.getByRole('alertdialog')).toBeHidden();
      await page.clock.runFor(600);
      expect(removals(api)).toEqual([`/v1/me/linked-apps/${app.toLowerCase().replace(/ /g, '-')}`]);
      expect(api.calls.filter((call) => call.method === 'DELETE').map((call) => call.path)).toHaveLength(1);
      // Market Ledger keeps Sign in with Yahel, so its page stays; the others have nothing left and the list shows.
      await expect(page.getByRole('heading', { level: 1, name: part === 'data' ? app : 'Linked apps' })).toBeVisible();
    });
  }

  test('removing all connections leaves the app, and the list no longer has it', async ({ page }) => {
    const api = await openApp(page, 'Kanban Cloud');
    await page.getByRole('button', { name: 'Remove all connections' }).click();
    await page.getByRole('alertdialog', { name: 'Remove all connections to Kanban Cloud?' }).getByRole('button', { name: 'Remove all' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    await expect(row(page, 'Kanban Cloud')).toHaveCount(0);
    expect(removals(api)).toEqual(['/v1/me/linked-apps/kanban-cloud']);
    // The list took the app page's place in the history, so Back never shows the app as still linked.
    await page.goBack();
    await expect(row(page, 'Kanban Cloud')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove all connections' })).toHaveCount(0);
  });

  test('two removals in a row each go once, to their own app', async ({ page }) => {
    const api = await openApp(page, 'Lagos Rides');
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop using' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    await row(page, 'Jollof Kitchen').click();
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Stop using' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    expect(removals(api)).toEqual(['/v1/me/linked-apps/lagos-rides', '/v1/me/linked-apps/jollof-kitchen']);
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (4)' })).toBeVisible();
  });

  test('a removal that fails stays in the dialog with Try again, and nothing changes', async ({ page }) => {
    const api = await openApp(page, 'Lagos Rides');
    api.failNext('/v1/me/linked-apps/lagos-rides', 500);
    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Stop using Sign in with Yahel?' });
    await dialog.getByRole('button', { name: 'Stop using' }).click();

    await expect(dialog.getByRole('alert')).toHaveText('That didn’t go through, so Lagos Rides still has what it had. Check your connection and try again.');
    await expect(page.getByRole('heading', { name: 'Sign in with Yahel', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
    expect(removals(api)).toEqual(['/v1/me/linked-apps/lagos-rides', '/v1/me/linked-apps/lagos-rides']);
  });

  test('a long app name wraps on the list and on its page without sideways scroll', async ({ page }) => {
    const name = 'Extraordinarily Long Application Name For Testing How Everything Wraps Incorporated';
    const apps = boardLinkedApps();
    apps[3] = { ...apps[3]!, name, about: { ...apps[3]!.about, developerEmail: 'a.very.long.developer.contact.address.for.support@extraordinarily-long-application-name.example' } };
    await openAccountPage(page, '/linked-apps', { linkedApps: apps });
    await expect(row(page, 'Extraordinarily')).toContainText('Reads email');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await row(page, 'Extraordinarily').click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByText('a.very.long.developer.contact.address.for.support@extraordinarily-long-application-name.example')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('with nothing linked, says so', async ({ page }) => {
    await openAccountPage(page, '/linked-apps', { linkedApps: [] });
    await expect(page.getByRole('heading', { name: 'You haven’t linked any apps yet' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
  });

  test('a list that fails to load can be tried again', async ({ page }) => {
    const api = await mockApi(page);
    let failing = true;
    await page.route('**/api/v1/me/linked-apps', (route) => (failing ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false,"error":{"code":"SERVICE_UNAVAILABLE"}}' }) : route.fallback()));
    await signInTo(page, api);
    await expect(page.getByRole('heading', { name: 'Your linked apps couldn’t load' })).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(row(page, 'Kanban Cloud')).toBeVisible();
  });

  test('an app that isn’t linked leads back to the list', async ({ page }) => {
    await openAccountPage(page, '/linked-apps/not-an-app');
    await expect(page.getByRole('heading', { name: 'This app isn’t linked to your account' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to Linked apps' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
  });

  test('dialogs keep focus inside and close with Escape', async ({ page }) => {
    await openApp(page, 'Lagos Rides');
    const opener = page.getByRole('button', { name: 'Stop using Sign in with Yahel' });
    await opener.click();
    const dialog = page.getByRole('alertdialog', { name: 'Stop using Sign in with Yahel?' });
    for (let i = 0; i < 4; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    // A press outside is not an answer.
    await page.mouse.click(4, 4);
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
});

test.describe('shell: Yahel Account frame', () => {
  test('on a phone the menu slides in and closes with Escape; on a wide screen it narrows to icons', async ({ page, isMobile }) => {
    await openAccountPage(page);
    if (isMobile) {
      const nav = page.getByRole('dialog', { name: 'Your Yahel Account' });
      await expect(nav).toBeHidden();
      await page.getByRole('button', { name: 'Show menu' }).click();
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Linked apps' })).toHaveAttribute('aria-current', 'page');
      await page.keyboard.press('Escape');
      await expect(nav).toBeHidden();
      await page.getByRole('button', { name: 'Show menu' }).click();
      await nav.getByRole('link', { name: 'Linked apps' }).click();
      await expect(nav).toBeHidden();
    } else {
      const nav = page.getByRole('navigation', { name: 'Your Yahel Account' });
      await page.getByRole('button', { name: 'Collapse menu' }).click();
      await expect(nav.getByText('Your account')).toBeHidden();
      await expect(nav.getByRole('link', { name: 'Linked apps' })).toBeVisible();
      await expect(nav.getByTitle('Linked apps')).toBeVisible();
      await page.getByRole('button', { name: 'Expand menu' }).click();
      await expect(nav.getByText('Your account')).toBeVisible();
    }
  });

  test('one focus ring at a time: the search bar’s own, and none after a mouse press', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A keyboard and a mouse are a desktop’s');
    await openAccountPage(page);
    const outlineOf = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).outlineStyle);
    const ringOf = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).boxShadow);

    await page.getByRole('searchbox', { name: 'Search linked apps' }).click();
    expect(await outlineOf('.ws-acct-search input')).toBe('none');
    expect(await outlineOf('.ws-acct-search')).toBe('none');
    // The bar's own ring: its hairline and the wider ring around it.
    expect((await ringOf('.ws-acct-search')).match(/rgba?\(/g)).toHaveLength(2);

    const tab = page.getByRole('tab', { name: /^Access to your data/ });
    await tab.click();
    expect(await tab.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
    await page.keyboard.press('ArrowLeft');
    expect(await page.getByRole('tab', { name: /^Sign in with Yahel/ }).evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
  });

  test('the account menu opened with the mouse shows no ring on its first link; opened from the keyboard it does', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A keyboard and a mouse are a desktop’s');
    await openAccountPage(page);
    const trigger = page.getByRole('button', { name: /^Account: / });
    const manage = page.getByRole('link', { name: 'Manage your account' });
    await trigger.click();
    await expect(manage).toBeFocused();
    expect(await manage.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(manage).toBeFocused();
    expect(await manage.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
  });

  test('the page title takes focus without a ring, on arrival and after a removal made from the keyboard', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A keyboard is a desktop’s');
    await openApp(page, 'Market Ledger');
    const title = page.getByRole('heading', { level: 1, name: 'Market Ledger' });
    await expect(title).toBeFocused();
    expect(await title.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');

    await page.getByRole('button', { name: 'Stop using Sign in with Yahel' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(title).toBeFocused();
    expect(await title.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none');
  });

  test('another account picked from the area’s menu opens its own Linked apps, never the first account’s', async ({ page }) => {
    const api = await mockApi(page, {
      remembered: [
        { email: credentials.email, displayName: profile.displayName },
        { email: takenAddress, displayName: 'Kemi Adeyemi' },
      ],
      linkedAppsByAccount: { [takenAddress]: boardLinkedApps().filter((app) => app.clientId === 'studyhub') },
    });
    api.signInAs(takenAddress);
    await signInTo(page, api);
    await expect(page.getByRole('link', { name: /^Kanban Cloud/ })).toBeVisible();

    await page.getByRole('button', { name: /^Account: / }).click();
    await page.getByRole('button', { name: new RegExp(`^Switch to.*${takenAddress}`) }).click();
    await expect(page).toHaveURL(/\/u\/1\/linked-apps$/);
    await expect(page.getByRole('tab', { name: 'Sign in with Yahel (1)' })).toBeVisible();
    await expect(page.getByRole('link', { name: /^StudyHub/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Kanban Cloud/ })).toHaveCount(0);
  });

  test('the old bare /account address lands on Linked apps', async ({ page }) => {
    const api = await mockApi(page);
    await signInTo(page, api, '/account');
    await expect(page).toHaveURL(/\/u\/0\/linked-apps$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
  });

  test('an address that names no page says so inside Yahel Account, with a way back', async ({ page }) => {
    const api = await mockApi(page);
    await signInTo(page, api, '/nowhere');
    await expect(page.getByRole('heading', { level: 1, name: 'This page isn’t here' })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('link', { name: 'Yahel Account' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to Yahel Account' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeVisible();
  });

  test('an old address under /account lands on the same page', async ({ page }) => {
    const api = await mockApi(page);
    await signInTo(page, api, '/account/linked-apps/kanban-cloud');
    await expect(page).toHaveURL(/\/u\/0\/linked-apps\/kanban-cloud$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Kanban Cloud' })).toBeVisible();
  });

  for (const width of [375, 1440]) {
    test(`“Manage your account” stays on one line beside “Sign out” at ${width} wide, with a long name and address`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const long = 'Oluwadamilare Adebayo-Okonkwo Fitzgerald-Nwachukwu';
      const api = await mockApi(page, { remembered: [{ email: credentials.email, displayName: long }] });
      await page.route('**/api/v1/me', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, data: { ...profile, displayName: long } }) }));
      api.signInAs(credentials.email);
      await page.goto('/u/0/');
      await page.getByRole('button', { name: /^Account: / }).click();
      const manage = (await page.getByRole('dialog', { name: 'Accounts' }).getByRole('link', { name: 'Manage your account' }).boundingBox())!;
      const signOut = (await page.getByRole('dialog', { name: 'Accounts' }).getByRole('button', { name: 'Sign out', exact: true }).boundingBox())!;
      expect(Math.abs(manage.height - signOut.height)).toBeLessThan(1);
      expect(Math.abs(manage.y - signOut.y)).toBeLessThan(manage.height / 2);
    });
  }
});
