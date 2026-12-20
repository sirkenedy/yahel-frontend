import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/test';
import type { Locator, Page } from '@playwright/test';
import { accountsScreens, settled } from './support/accounts-screens';
import { openAdminConsole } from './support/admin-console';
import { adminConsoleScreens, directorySettingsLayoutScreens } from './support/admin-console-screens';
import { mockApi, signIn } from './support/api';
import { createWorkspaceTo } from './support/business';
import { linkedAppsScreens } from './support/linked-apps';
import { securityScreens } from './support/security';
import { smallTargets } from './support/touch-targets';

// Every screen is checked in each theme the design system ships.
const themes = [
  { name: 'light', colorScheme: 'light', contrast: 'no-preference' },
  { name: 'dark', colorScheme: 'dark', contrast: 'no-preference' },
  { name: 'light, increased contrast', colorScheme: 'light', contrast: 'more' },
  { name: 'dark, increased contrast', colorScheme: 'dark', contrast: 'more' },
] as const;

const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'home: Yahel Account',
    open: async (page) => {
      await signIn(page);
      await settled(page);
    },
  },
  {
    name: 'home with the account menu open',
    open: async (page) => {
      await signIn(page);
      await page.getByRole('button', { name: /^Account: / }).click();
      await page.getByRole('dialog', { name: 'Accounts' }).waitFor();
      await settled(page);
    },
  },
  {
    name: 'business start with the country list open',
    open: async (page) => {
      await createWorkspaceTo(page, 'start');
      await page.getByRole('combobox', { name: /^Country or region/ }).click();
      await page.getByRole('listbox', { name: 'Country or region' }).waitFor();
      await settled(page);
    },
  },
  ...accountsScreens,
  ...linkedAppsScreens,
  ...securityScreens,
  ...adminConsoleScreens,
];

for (const screen of screens) {
  for (const theme of themes) {
    test(`accessibility: ${screen.name}, ${theme.name}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme.colorScheme, contrast: theme.contrast });
      await mockApi(page);
      await screen.open(page);

      // React Aria's hidden live announcer keeps a reference to the label of a control that has since unmounted.
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('[data-live-announcer]').analyze();

      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }

  test(`layout: ${screen.name} has no sideways scroll and reachable targets`, async ({ page, isMobile }) => {
    await mockApi(page);
    await screen.open(page);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    const minimum = isMobile ? 44 : 28;
    const small = await page.evaluate(smallTargets, minimum);
    expect(small).toEqual([]);
  });
}

test('layout holds at 200% text size', async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  // Wider letter spacing stands in for platforms whose fonts run wider than the development machine's.
  await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Security and sign-in' })).toBeVisible();
  expect(await headerFaults(page)).toEqual([]);
});

test('layout mirrors for right-to-left without overflow', async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const brand = await page.getByRole('link', { name: 'Yahel Account' }).boundingBox();
  const viewport = page.viewportSize()!;
  expect(brand!.x + brand!.width / 2).toBeGreaterThan(viewport.width / 2);
});

/**
 * What the header gets wrong at a large text size, by name: initials that wrap or spill out of their face, and header
 * parts that overlap (the mark running under the avatar). Clipping by `overflow: hidden` counts too, unlike the
 * check on `main`, which skips what is allowed to overflow.
 */
const headerFaults = (page: Page) =>
  page.evaluate(() => {
    const banner = document.querySelector<HTMLElement>('header');
    if (!banner) return [];
    const shown = (el: Element) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
    const faces = [...banner.querySelectorAll<HTMLElement>('.ws-flow-avatar')].filter((face) => shown(face) && !face.querySelector('img, svg'));
    const spilt = faces.filter((face) => face.scrollWidth > face.clientWidth + 1 || face.scrollHeight > face.clientHeight + 1).map((face) => `initials ${face.textContent} spill`);
    const parts = [...banner.querySelectorAll<HTMLElement>(':scope > a, :scope > button, :scope > .ws-flow-menu, .ws-app-header__middle > *')].filter(shown);
    const boxes = parts.map((part) => ({ name: part.getAttribute('aria-label') ?? part.className, box: part.getBoundingClientRect() }));
    const overlaps = boxes.flatMap((one, i) => boxes.slice(i + 1).filter((two) => one.box.right > two.box.left + 1 && two.box.right > one.box.left + 1).map((two) => `${one.name} overlaps ${two.name}`));
    // A part whose content runs past its own box (the mark's words under the avatar) overlaps whatever is there.
    const running = parts.filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).overflowX === 'visible').map((part) => `${part.getAttribute('aria-label') ?? part.className} runs past its box`);
    return [...spilt, ...overlaps, ...running];
  });

// The account flows are checked screen by screen: each step lays out differently and none is behind sign-in.
for (const screen of accountsScreens) {
  test(`layout holds at 200% text size: ${screen.name}`, async ({ page }) => {
    await mockApi(page);
    await screen.open(page);
    await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await headerFaults(page)).toEqual([]);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main button, main a[href]')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
        .map((el) => el.textContent),
    );
    expect(clipped).toEqual([]);
  });

  test(`layout mirrors for right-to-left without overflow: ${screen.name}`, async ({ page }) => {
    await mockApi(page);
    await screen.open(page);
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const viewport = page.viewportSize()!;
    const brand = await page.getByRole('img', { name: 'Yahel' }).boundingBox();
    expect(brand!.x + brand!.width / 2).toBeGreaterThan(viewport.width / 2);
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
    const question = await page.getByRole('main').locator('section').boundingBox();
    expect(Math.abs(heading!.x + heading!.width - (question!.x + question!.width))).toBeLessThan(1);
  });
}

// The account area: a frame with a side menu, so its title sits after the way back and the app's initials.
for (const screen of [...linkedAppsScreens, ...securityScreens]) {
  test(`layout holds at 200% text size: ${screen.name}`, async ({ page }) => {
    await screen.open(page);
    await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await headerFaults(page)).toEqual([]);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main button, main a[href]')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible')
        .map((el) => el.textContent),
    );
    expect(clipped).toEqual([]);
  });

  test(`layout mirrors for right-to-left without overflow: ${screen.name}`, async ({ page }) => {
    await screen.open(page);
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const viewport = page.viewportSize()!;
    const brand = await page.getByRole('img', { name: 'Yahel Account' }).boundingBox();
    expect(brand!.x + brand!.width / 2).toBeGreaterThan(viewport.width / 2);
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
    const page_ = await page.getByRole('main').locator('section').first().boundingBox();
    expect(heading!.x + heading!.width).toBeLessThanOrEqual(page_!.x + page_!.width + 1);
    expect(heading!.x + heading!.width / 2).toBeGreaterThan(page_!.x + page_!.width / 2 - heading!.width);
  });
}

/** What a focused field draws: its own outline, and the ring on the box around it. */
const focusRings = (input: Locator, box: Locator) =>
  Promise.all([
    input.evaluate((el) => {
      const style = getComputedStyle(el);
      return { focusVisible: el.matches(':focus-visible'), inputOutline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 };
    }),
    box.evaluate((el) => {
      const style = getComputedStyle(el);
      return style.boxShadow !== 'none' || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0);
    }),
  ]).then(([input, boxRing]) => ({ ...input, boxRing }));

/** Moves focus away and back with the keyboard, so the field is focused as a keyboard user reaches it. */
const tabBackTo = async (page: Page, input: Locator) => {
  await input.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(input).toBeFocused();
};

// A search or address field draws its focus ring on the box around it; the field inside must not draw a second one.
test.describe('focus: one ring on a field inside a box', () => {
  test('the Users list search', async ({ page }) => {
    await openAdminConsole(page, '/users');
    const input = page.getByRole('searchbox', { name: 'Search people' });
    await tabBackTo(page, input);
    expect(await focusRings(input, page.locator('.ws-console-searchfield').filter({ has: input }))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  test('the console bar search', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The bar hides its search on a narrow screen.');
    await openAdminConsole(page, '/users');
    const input = page.locator('.ws-console-search__input');
    await tabBackTo(page, input);
    expect(await focusRings(input, page.locator('.ws-console-search__field'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  test('Add people: the name and the username', async ({ page }) => {
    await openAdminConsole(page, '/users/add');
    const name = page.getByRole('textbox', { name: 'First name, row 1' });
    await tabBackTo(page, name);
    expect(await focusRings(name, name)).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });

    const username = page.getByRole('textbox', { name: 'Their new address, row 1' });
    await tabBackTo(page, username);
    expect(await focusRings(username, page.locator('.add-people__addr').filter({ has: username }))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  test('a searchable dropdown', async ({ page }) => {
    await mockApi(page);
    await createWorkspaceTo(page, 'start');
    await page.getByRole('combobox', { name: /^Country or region/ }).focus();
    await page.keyboard.press('Enter');
    const input = page.getByRole('textbox', { name: 'Search country' });
    await expect(input).toBeFocused();
    expect(await focusRings(input, page.locator('.ws-flow-search-select__search'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  // The long-list picker's panel renders outside the console page, where the field once kept the browser's own ring inside the pill.
  test('the long-list picker’s search', async ({ page }) => {
    await openAdminConsole(page, '/resources/create', { resources: 'bank' });
    await page.getByRole('button', { name: 'Add features' }).click();
    const input = page.getByRole('dialog', { name: 'Choose features' }).getByRole('searchbox', { name: 'Find a feature' });
    await tabBackTo(page, input);
    await input.pressSequentially('scr');
    expect(await focusRings(input, page.locator('.ws-console-mpk__search'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  // The same picker in Room settings; its ✕ rings on its own, and the pill's ring goes while it does.
  test('the rooms picker’s search and its clear button', async ({ page }) => {
    await openAdminConsole(page, '/resources?tab=settings', { resources: 'bank' });
    await page.getByRole('button', { name: 'Choose rooms' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose rooms that never release' });
    const input = dialog.getByRole('searchbox', { name: 'Find a room or building' });
    const pill = page.locator('.ws-console-mpk__search');
    await tabBackTo(page, input);
    await input.pressSequentially('mar');
    expect(await focusRings(input, pill)).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });

    await page.keyboard.press('Tab');
    const clear = dialog.getByRole('button', { name: 'Clear search' });
    await expect(clear).toBeFocused();
    expect(await focusRings(clear, pill)).toEqual({ focusVisible: true, inputOutline: true, boxRing: false });
    await page.keyboard.press('Enter');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(clear).toHaveCount(0);
  });

  // The console's dialogs sit outside the sign-in flows' wrapper, where the dropdown's search once kept the browser's own box and ring.
  test('a searchable dropdown in a console dialog', async ({ page }) => {
    await openAdminConsole(page, '/resources?tab=buildings&open=building');
    await page.getByRole('combobox', { name: /^Country/ }).focus();
    await page.keyboard.press('Enter');
    const input = page.getByRole('textbox', { name: 'Search countries' });
    await expect(input).toBeFocused();
    expect(await focusRings(input, page.locator('.ws-flow-search-select__search'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });
});

/** Whether the focused element draws an outline. */
const focusedOutline = (page: Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(document.activeElement!);
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  });

// A menu shows focus as the highlight on an item, never as a ring on the list; its button rings for the keyboard only.
test('focus: a row’s ⋯ menu rings for the keyboard, not for the pointer', async ({ page }) => {
  await openAdminConsole(page, '/groups');
  const button = page.getByRole('button', { name: 'Actions for Support' });

  await button.click();
  await expect(page.getByRole('menu')).toBeFocused();
  expect(await focusedOutline(page)).toBe(false);
  await page.getByRole('menuitem', { name: 'Rename' }).hover();
  await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
  expect(await focusedOutline(page)).toBe(false);
  await page.mouse.click(1, 1);
  await expect(button).toBeFocused();
  expect(await focusedOutline(page)).toBe(false);

  await page.keyboard.press('Enter');
  const first = page.getByRole('menuitem').first();
  await expect(first).toBeFocused();
  expect(await focusedOutline(page)).toBe(false);
  await expect(first).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  expect(await focusedOutline(page)).toBe(true);
});

// A row's checkbox rings for the keyboard only.
test('focus: a row’s checkbox rings for the keyboard, not for the pointer', async ({ page }) => {
  await openAdminConsole(page, '/users');
  const box = page.getByRole('checkbox', { name: /^Select / }).nth(1);
  const ring = () => box.evaluate((el) => getComputedStyle(el.closest('.ws-console-select')!).outlineStyle !== 'none');

  await box.click();
  await expect(box).toBeChecked();
  await expect(box).toBeFocused();
  expect(await ring()).toBe(false);

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(box).toBeFocused();
  expect(await ring()).toBe(true);
});

/** What on the page itself (not the console's bar) reaches past the right edge of the screen. */
const pastTheEdge = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('main *')]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 1 && box.right > width + 1;
      })
      .map((el) => `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 40)}`);
  });

// Directory settings is checked screen by screen at 200% text and right to left too: its two columns, the floating
// save bar and the in-place directory form each reflow differently. At 200% the console's own top bar is wider than a
// phone on every page, which widens the phone's layout viewport and the dialogs with it (a follow-up), so the page's
// content is measured rather than the whole document.
for (const screen of directorySettingsLayoutScreens) {
  test(`layout holds at 200% text size: ${screen.name}`, async ({ page }) => {
    await mockApi(page);
    await screen.open(page);
    await page.addStyleTag({ content: '* { letter-spacing: 0.06em !important; }' });
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));

    expect(await pastTheEdge(page)).toEqual([]);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await headerFaults(page)).toEqual([]);
  });

  test(`layout mirrors for right-to-left without overflow: ${screen.name}`, async ({ page }) => {
    await mockApi(page);
    await screen.open(page);
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const viewport = page.viewportSize()!;
    const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
    expect(heading!.x + heading!.width).toBeGreaterThan(viewport.width / 2);
  });
}

test.describe('focus: Directory settings rings for the keyboard', () => {
  const ds = { directorySettings: 'board' } as const;

  test('the unit search, the directory search, the name and the groups field each ring once', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/directory-settings/visibility?unit=64f000000000000000000303', ds);
    if (isMobile) await page.getByRole('button', { name: /^Applies to:/ }).click();
    const units = page.getByRole('searchbox', { name: 'Search units' });
    await tabBackTo(page, units);
    expect(await focusRings(units, page.locator('.ws-console-searchfield').filter({ has: units }))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
    if (isMobile) await page.getByRole('dialog', { name: 'Applies to' }).getByRole('button', { name: 'Close' }).click();

    await page.getByRole('radio', { name: /^Only people in a custom directory/ }).click();
    const search = page.getByRole('searchbox', { name: 'Search directories' });
    await tabBackTo(page, search);
    expect(await focusRings(search, page.locator('.ws-console-picklist__search'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });

    await page.getByRole('button', { name: 'Create new directory' }).click();
    const name = page.getByRole('textbox', { name: 'Name' });
    await tabBackTo(page, name);
    expect(await focusRings(name, name)).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
    const groupsField = page.getByRole('searchbox', { name: 'Groups people can find' });
    await tabBackTo(page, groupsField);
    expect(await focusRings(groupsField, page.locator('.ds-chipfield'))).toEqual({ focusVisible: true, inputOutline: false, boxRing: true });
  });

  test('a priority handle rings for the keyboard, not for the pointer', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/directory-settings/contents?tab=groups', ds);
    if (isMobile) await page.getByRole('button', { name: /^Applies to:/ }).click();
    const handle = page.getByRole('button', { name: /^Reorder Finance/ });
    await handle.click();
    await expect(handle).toBeFocused();
    expect(await focusedOutline(page)).toBe(false);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(handle).toBeFocused();
    expect(await focusedOutline(page)).toBe(true);
  });
});
