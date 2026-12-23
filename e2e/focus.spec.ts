import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { signInWithPassword, visit } from './support/accounts';
import { openAdminConsole } from './support/admin-console';
import { mockApi } from './support/api';
import { openChallenge } from './support/confirm';
import { openAccountPage, openApp } from './support/linked-apps';

// One focus system for every app (F-143, design-system/docs/foundations/accessibility.md): a title or main region focused
// by script draws no ring; a mouse press leaves none; the keyboard shows exactly one, on the control it reached.

/** Every element drawing an outline now, by its tag and name. */
const rings = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('*')]
      .filter((el) => {
        const style = getComputedStyle(el);
        return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className} ${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? ''}`),
  );

const checks = async (page: Page, button: () => ReturnType<Page['getByRole']>) => {
  // On arrival nothing draws a ring, and the page's title and main region, focused by script as screen readers need, draw none.
  expect(await rings(page)).toEqual([]);
  for (const target of [page.getByRole('heading', { level: 1 }).first(), page.getByRole('main')]) {
    await target.evaluate((el) => el.focus());
    expect(await rings(page)).toEqual([]);
  }
  // A mouse press leaves no ring; reaching the same control by keyboard shows exactly one, on it.
  await button().click();
  expect(await rings(page)).toEqual([]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(button()).toBeFocused();
  expect(await rings(page)).toHaveLength(1);
};

test.describe('focus rings', () => {
  test.skip(({ isMobile }) => isMobile, 'A keyboard and a mouse are a desktop’s');

  test('in the shell (Yahel Account)', async ({ page }) => {
    await openAccountPage(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Linked apps' })).toBeFocused();
    await checks(page, () => page.getByRole('button', { name: /menu$/ }).first());
  });

  test('in the accounts app, signed in', async ({ page }) => {
    await mockApi(page, { remembered: [] });
    await signInWithPassword(page);
    await page.getByRole('heading', { name: 'Welcome back, Amara.' }).waitFor();
    for (const target of [page.getByRole('heading', { level: 1 }).first(), page.getByRole('main')]) {
      await target.evaluate((el) => el.focus());
      expect(await rings(page)).toEqual([]);
    }
    // The avatar opened with the mouse leaves no ring in the menu; closing it with Escape shows one, on the avatar.
    const avatar = page.getByRole('button', { name: /^Account: / });
    await avatar.click();
    expect(await rings(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(avatar).toBeFocused();
    expect(await rings(page)).toHaveLength(1);
  });

  test('in Admin, on a console page', async ({ page }) => {
    await openAdminConsole(page);
    await checks(page, () => page.getByRole('button', { name: /menu$/ }).first());
  });

  // Titles and main regions focused by script, on arrival, across each app's kinds of page.
  // A step that opens on its first field shows that field's one ring, as a field should; nothing else draws one.
  const quietOnArrival = async (page: Page) => {
    await page.getByRole('heading', { level: 1 }).first().waitFor();
    const onField = await page.evaluate(() => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? ''));
    expect((await rings(page)).length).toBeLessThanOrEqual(onField ? 1 : 0);
    for (const target of [page.getByRole('heading', { level: 1 }).first(), page.getByRole('main')]) {
      await target.evaluate((el) => el.focus());
      expect(await rings(page)).toEqual([]);
    }
  };
  for (const path of ['/personal', '/business', '/nowhere']) {
    test(`no ring on arrival in the accounts app at ${path}`, async ({ page }) => {
      await mockApi(page, { remembered: [] });
      await visit(page, path);
      await quietOnArrival(page);
    });
  }
  for (const path of ['/security', '/security/two-step', '/security/devices']) {
    test(`no ring on arrival in the shell at ${path}`, async ({ page }) => {
      await openAccountPage(page, path);
      await quietOnArrival(page);
    });
  }
  test('no ring on arrival at “Confirm it’s you” in the accounts app (/challenge)', async ({ page }) => {
    await openChallenge(page);
    await quietOnArrival(page);
  });
  test('no ring on an app’s page in the shell', async ({ page }) => {
    await openApp(page, 'Lagos Rides');
    await quietOnArrival(page);
  });
  for (const path of ['/users', '/groups']) {
    test(`no ring on arrival in Admin at ${path}`, async ({ page }) => {
      await openAdminConsole(page, path);
      await quietOnArrival(page);
    });
  }
});
