import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { signInWithPassword } from './support/accounts';
import { openAdminConsole } from './support/admin-console';
import { mockApi } from './support/api';
import { openAccountPage } from './support/linked-apps';

// One header and one account menu in every app (F-144): the mark and the app's name; Help; a round avatar that opens the
// same menu. No light or dark switch, and no way into Admin from the menu.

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

const opened: Record<string, (page: Page) => Promise<string>> = {
  shell: async (page) => {
    await openAccountPage(page);
    return 'Yahel Account';
  },
  admin: async (page) => {
    await openAdminConsole(page);
    return 'Yahel Admin';
  },
  accounts: async (page) => {
    await mockApi(page, { remembered: [] });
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
    });
  }
});
