import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { signInWithPassword } from './support/accounts';
import { openAdminConsole } from './support/admin-console';
import { mockApi } from './support/api';
import { openAccountPage } from './support/linked-apps';
import { signUpTo } from './support/personal';

// One header and one account menu in every app (F-144): the mark and the app's name; Help; a round avatar, the same
// colour for the same account everywhere, that opens the same menu. No light or dark switch, and no way into Admin
// from the menu.

/** The header's controls, in order, by accessible name, with the avatar's name made general. */
const headerParts = (page: Page) =>
  page
    .getByRole('banner')
    .first()
    .locator('a, button')
    .evaluateAll((controls) =>
      controls
        .filter((control) => (control as HTMLElement).offsetParent !== null && !control.closest('.ws-app-header__middle'))
        .map((control) => (control.getAttribute('aria-label') ?? control.textContent ?? '').replace(/^Account: .*/, 'Account').replace(/menu$/i, 'menu')),
    );

const avatarIsRound = (page: Page) =>
  page
    .getByRole('banner')
    .first()
    .locator('.ws-flow-menu__trigger .ws-flow-avatar')
    .evaluate((face) => {
      const style = getComputedStyle(face);
      return parseFloat(style.borderTopLeftRadius) >= face.getBoundingClientRect().width / 2 && Math.round(face.getBoundingClientRect().width);
    });

/** What the account menu offers besides the accounts themselves. */
const menuActions = async (page: Page) => {
  await page.getByRole('button', { name: /^Account: / }).click();
  const menu = page.getByRole('dialog', { name: 'Accounts' });
  await menu.waitFor();
  return menu.locator('a, button').evaluateAll((controls) =>
    controls.map((control) => control.getAttribute('aria-label')?.replace(/ of .+@.+$/, ' of …').replace(/^(Show|Hide) more accounts$/, 'more accounts') ?? control.textContent?.trim() ?? '').filter((name) => !name.includes('@') && !/^(Switch to|Sign in to)/.test(name)),
  );
};

// The same account everywhere: Amara, owner of Northwind Studio, as Admin's stand-in has her.
const owner = { memberships: { 'amara@northwind.example': { organisation: 'Northwind Studio', role: 'OWNER' as const } } };

const opened: Record<string, (page: Page) => Promise<string>> = {
  shell: async (page) => {
    await openAccountPage(page, '/linked-apps', { ...owner, remembered: [{ email: 'amara@northwind.example', displayName: 'Amara Okafor', kind: 'business', organisation: 'Northwind Studio', role: 'OWNER' }] });
    return 'Yahel Account';
  },
  admin: async (page) => {
    await openAdminConsole(page);
    return 'Yahel Admin';
  },
  accounts: async (page) => {
    await mockApi(page, { remembered: [], ...owner });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
    return 'Yahel Account';
  },
};

test.describe('one header and one account menu', () => {
  test.skip(({ isMobile }) => isMobile, 'Compared at desktop width, where every part shows');

  for (const [app, open] of Object.entries(opened)) {
    test(`in ${app}: mark, Help, a round avatar; no theme switch; the shared menu with no Admin entry`, async ({ page }) => {
      const brand = await open(page);
      const parts = await headerParts(page);
      // Admin and Yahel Account have a side menu, whose toggle comes first.
      const core = parts.filter((part) => !/menu$/i.test(part));
      // Help shows where the build names a help address, always just before the avatar.
      expect(core.filter((part) => part !== 'Help')).toEqual([brand, 'Account']);
      if (core.includes('Help')) expect(core.indexOf('Help')).toBe(core.length - 2);
      expect(parts.some((part) => /mode$/.test(part))).toBe(false);
      expect(await avatarIsRound(page)).toBe(36);
      const actions = await menuActions(page);
      // The same entries, in the same order, in every app.
      expect(actions.filter((name) => !/^Sign out of …$|more accounts$|^(Privacy|Terms)$/.test(name))).toEqual(['Manage your account', 'Sign out', 'Add another account', 'Sign out of all accounts']);
      expect(actions.some((name) => /Admin/.test(name))).toBe(false);
      // No ring around the avatar while the menu is open.
      const face = page.getByRole('banner').first().locator('.ws-flow-menu__trigger .ws-flow-avatar');
      expect(await face.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
      // The line under the name, and the legal links, read the same in every app for the same account.
      await expect(page.locator('.ws-flow-menu__badge')).toHaveText('Admin · Northwind Studio');
    });
  }

  test('the same account has the same face colour in every app, in the header and in the menu', async ({ page }) => {
    const colours: Record<string, string[]> = {};
    for (const [app, open] of Object.entries(opened)) {
      await page.context().clearCookies();
      await open(page);
      const header = page.getByRole('banner').first().locator('.ws-flow-menu__trigger .ws-flow-avatar');
      await page.getByRole('button', { name: /^Account: / }).click();
      const menu = page.getByRole('dialog', { name: 'Accounts' }).locator('.ws-flow-menu__who .ws-flow-avatar');
      colours[app] = await Promise.all([header, menu].map((face) => face.evaluate((el) => `${el.getAttribute('data-tone')} ${getComputedStyle(el).backgroundColor} ${getComputedStyle(el).color}`)));
    }
    const [first] = Object.values(colours);
    expect(first![0]).toMatch(/^\d /);
    for (const faces of Object.values(colours)) expect(faces).toEqual([first![0], first![0]]);
  });
});


test('signed in on a phone, the accounts app keeps "Hide my details" in the header, without sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockApi(page, { remembered: [] });
  await signInWithPassword(page);
  await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
  await signUpTo(page, 'birth');
  const header = page.getByRole('banner').first();
  await expect(header.getByRole('button', { name: /^Account: / })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Hide my details' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
