import type { Download, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { adminConsoleUrl, mockAdminConsole, openAdminConsole } from './support/admin-console';
import type { AdminConsoleOptions } from './support/admin-console';
import { bankIds, boardIds, csvUpload, resourcesStateOf } from './support/admin-resources';
import { groups } from './support/admin-console-fixtures';

type Section = 'Rooms and equipment' | 'Buildings' | 'Features' | 'Insights' | 'Room settings';

const open = (page: Page, path = '/resources', options: AdminConsoleOptions = {}) => openAdminConsole(page, path, options);
const callsTo = (calls: { method: string; path: string; body?: unknown }[], method: string, path: string | RegExp) => calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const resources = (page: Page) => page.getByRole('list', { name: 'Resources' });
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) });

/** Moves to a section: the tabs on a wide screen, the section switcher on a phone. */
async function goTo(page: Page, section: Section, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: /^Section/ }).click();
    await page.getByRole('dialog', { name: 'Buildings and resources' }).getByRole('button', { name: new RegExp(`^${section}`) }).click();
  } else {
    await page.getByRole('tab', { name: new RegExp(`^${section}`) }).click();
  }
}

/** The tab's primary action on a wide screen; on a phone, the + button's sheet. */
async function add(page: Page, what: 'A resource' | 'A building' | 'A feature', isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('dialog', { name: 'What do you want to add?' }).getByRole('button', { name: new RegExp(`^${what}`) }).click();
  } else {
    await page.getByRole('button', { name: { 'A resource': 'Add a resource', 'A building': 'Add a building', 'A feature': 'Add a feature' }[what] }).click();
  }
}

/** Picks from one of the forms' searchable lists: a country, or a state of it. */
async function choose(page: Page, field: RegExp, search: string | null, option: string | RegExp) {
  await page.getByRole('combobox', { name: field }).click();
  if (search) await page.getByRole('textbox', { name: /^Search/ }).fill(search);
  await page.getByRole('option', { name: option }).click();
}

const chip = (page: Page, name: string | RegExp) => page.getByRole('radio', { name });
const inUrl = async (page: Page, id: string) => expect.poll(() => decodeURIComponent(page.url())).toContain(id);
const csvFile = csvUpload;
const downloaded = async (download: Promise<Download>) => {
  const file = await download;
  return { name: file.suggestedFilename(), text: Buffer.concat(await (await file.createReadStream()).toArray()).toString() };
};

async function rowAction(page: Page, name: string, action: string) {
  await page.getByRole('button', { name: `${name} actions` }).click();
  await page.getByRole('menuitem', { name: action }).click();
}

test.describe('Admin console: Buildings and resources', () => {
  test('opens from the side menu, with the counts, the tip and every resource', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/');
    if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
    const menu = page.getByRole('navigation', { name: 'Admin console' });
    const link = menu.getByRole('link', { name: 'Buildings and resources' });
    if (!(await link.isVisible())) await menu.getByRole('button', { name: /^Directory/ }).click();
    await link.click();

    await expect(page).toHaveURL(/\/resources$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Buildings and resources' })).toBeVisible();
    await expect(page.getByText('5 resources in 2 buildings · people book them in Calendar')).toBeVisible();
    await expect(resources(page).getByRole('listitem')).toHaveCount(5);
    await expect(page.getByRole('radio', { name: 'Rooms 4' })).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss tip' }).click();
    await expect(page.getByText('People book these in Calendar')).toHaveCount(0);
    if (isMobile) await expect(row(page, 'Lagoon')).toContainText('Lagos HQ · Floor 2 · East wing · Capacity 8');
    else await expect(row(page, 'Lagoon')).toContainText('TV screen');
  });

  test('filters by kind, building and floor, with the server’s counts, and searches', async ({ page }) => {
    const mock = await open(page);
    await chip(page, /^Equipment \d/).check();
    await expect(resources(page).getByRole('listitem')).toHaveCount(1);
    await expect(row(page, 'Epson projector')).toBeVisible();
    await chip(page, /^All \d/).check();

    await chip(page, /^Lagos HQ/).check();
    await inUrl(page, boardIds.hq);
    await page.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio', { name: /^Floor 2/ }).check();
    await expect(resources(page).getByRole('listitem')).toHaveCount(2);
    await expect(row(page, 'Lagoon')).not.toContainText('Lagos HQ');
    expect(callsTo(mock.calls, 'GET', '/v1/admin/resources/counts').length).toBeGreaterThan(1);

    await page.getByRole('searchbox', { name: 'Search resources' }).fill('zzz');
    await expect(page.getByText('No resources match “zzz”.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(resources(page).getByRole('listitem')).toHaveCount(5);
  });

  test('on a phone, the section switcher stays at the top over the console’s bar as the page scrolls', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 600, height: 800 });
    await openAdminConsole(page, '/resources', { resources: 'bank' });
    const switcher = page.getByRole('button', { name: /^Section:/ });
    await expect(switcher).toBeVisible();
    await expect(page.getByText('Apapa').first()).toBeVisible();
    // Scrolled past where the switcher starts, so only sticking can keep it at the top.
    const start = await switcher.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 100);
    const shown = await switcher.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, onTop: el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)) };
    });
    expect(shown.top).toBeLessThan(24);
    expect(shown.onTop).toBe(true);
  });

  test('first visit leads to adding a building', async ({ page }) => {
    await open(page, '/resources', { resources: 'empty' });
    await expect(page.getByRole('heading', { name: 'Set up rooms people can book' })).toBeVisible();
    await page.getByRole('button', { name: 'Add a building' }).first().click();
    await expect(page.getByRole('dialog', { name: 'Add a building' })).toBeVisible();
  });

  test('with thirty buildings: the picker by country and state, the grouped list, Show all and more buildings', async ({ page }) => {
    const mock = await open(page, '/resources', { resources: 'bank' });
    await expect(page.getByText('251 resources across 30 buildings in 3 countries')).toBeVisible();
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(6);
    await expect(page.getByRole('button', { name: 'Show all 40 in Marina HQ' })).toBeVisible();

    await page.getByRole('button', { name: 'Show 12 more buildings' }).click();
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(18);

    await page.getByRole('button', { name: /^Building: All buildings/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose buildings' });
    await expect(picker.getByRole('checkbox')).toHaveText([/^Nigeria/, /^Ghana/, /^Kenya/]);
    await picker.getByRole('button', { name: 'Show states in Nigeria' }).click();
    await picker.getByRole('checkbox', { name: 'All of Lagos' }).click();
    await expect(picker.getByRole('checkbox', { name: 'All of Nigeria' })).toHaveAttribute('aria-checked', 'mixed');
    await picker.getByRole('button', { name: 'Show 118 resources' }).click();
    await expect(page.getByRole('button', { name: /^Building: All of Lagos/ })).toBeVisible();
    await expect(page.getByText('118 results in 9 buildings')).toBeVisible();
    expect(callsTo(mock.calls, 'GET', '/v1/admin/resources/by-building').length).toBeGreaterThan(1);

    await page.getByRole('button', { name: /^Building:/ }).click();
    await picker.getByRole('searchbox', { name: 'Find a building' }).fill('accra');
    await expect(picker.getByRole('checkbox')).toHaveText([/^Ghana/, /^Greater Accra/, /^Airport City/, /^Osu/]);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Show all 40 in Marina HQ' }).click();
    await expect(page.getByRole('button', { name: /^Building: Marina HQ/ })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio')).toHaveCount(8);
    await expect(resources(page).getByRole('listitem')).toHaveCount(40);
  });

  test('with thirty buildings, opening a country scrolls the picker’s list: the panel stays put and keeps its buttons', async ({ page, isMobile }) => {
    await open(page, '/resources', { resources: 'bank' });
    const trigger = page.getByRole('button', { name: /^Building: All buildings/ });
    await trigger.click();
    const picker = page.getByRole('dialog', { name: 'Choose buildings' });
    const panel = picker.locator('xpath=..');
    const list = picker.getByRole('group', { name: 'Buildings' });
    await expect(picker.getByRole('checkbox')).toHaveCount(3);
    const before = (await panel.boundingBox())!;
    const below = (await trigger.boundingBox())!;
    // Clicking the trigger may scroll the page to reach it on a short phone; from here on nothing behind the sheet may move.
    const scrolled = await page.evaluate(() => window.scrollY);
    if (!isMobile) expect(before.y).toBeGreaterThanOrEqual(below.y + below.height);

    await picker.getByRole('button', { name: 'Show states in Nigeria' }).click();
    await picker.getByRole('button', { name: 'Show buildings in Lagos' }).click();
    await expect(picker.getByRole('checkbox', { name: 'Marina HQ' })).toBeVisible();
    await expect.poll(() => list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

    const after = (await panel.boundingBox())!;
    const viewport = page.viewportSize()!;
    if (isMobile) {
      expect(after.y + after.height).toBeLessThanOrEqual(viewport.height);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    } else {
      expect(after.y).toBe(before.y);
      expect(after.y).toBeGreaterThanOrEqual(below.y + below.height);
    }
    for (const name of ['Clear', 'Show all 251 resources']) {
      const button = (await picker.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(button.y).toBeGreaterThanOrEqual(after.y);
      expect(button.y + button.height).toBeLessThanOrEqual(after.y + after.height);
    }
    await expect(picker.getByRole('button', { name: 'Show all 251 resources' })).toBeInViewport();
    // Beside its button on a wide screen the panel never covers the page's header; on a phone the sheet covers the page by design.
    if (!isMobile) await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  });

  test('the picker’s chevrons ring for the keyboard only', async ({ page }) => {
    await open(page, '/resources', { resources: 'bank' });
    await page.getByRole('button', { name: /^Building: All buildings/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose buildings' });
    const nigeria = picker.getByRole('button', { name: /states in Nigeria$/ });
    await nigeria.click();
    await expect(nigeria).toBeFocused();
    await expect(nigeria).toHaveCSS('outline-style', 'none');

    await picker.getByRole('searchbox', { name: 'Find a building' }).focus();
    await page.keyboard.press('Tab');
    await expect(nigeria).toBeFocused();
    await expect(nigeria).not.toHaveCSS('outline-style', 'none');
  });

  test('adds a resource, with the Calendar preview, and says what to fix', async ({ page, isMobile }) => {
    const mock = await open(page);
    await add(page, 'A resource', isMobile);
    await expect(page.getByRole('heading', { level: 1, name: 'Add a resource' })).toBeVisible();
    const preview = page.getByRole('complementary', { name: 'Preview' });

    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByText('Give it a name people will recognise.')).toBeVisible();
    await expect(page.getByText('Add how many people it seats.')).toBeVisible();
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources')).toHaveLength(0);

    await page.getByRole('radiogroup', { name: 'Building' }).getByRole('radio', { name: 'Lagos HQ' }).check();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Lagoon');
    await page.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio', { name: 'Floor 2' }).check();
    await page.getByRole('textbox', { name: 'Capacity' }).fill('6');
    await expect(preview).toContainText('Lagos HQ-2-Lagoon (6)');
    await expect(preview).toContainText('lagoon.los-hq.northwind-studio@resource.yahel.example');
    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByText('Lagos HQ already has a resource called Lagoon. Pick another name.')).toBeVisible();

    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Creek');
    await page.getByRole('textbox', { name: 'Floor section' }).fill('West wing');
    await page.getByRole('button', { name: 'TV screen' }).click();
    await expect(preview).toContainText('Lagos HQ-2-West wing-Creek (6)');
    await page.getByRole('button', { name: 'Add resource' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Creek' })).toBeVisible();
    await expect(page.getByText('New', { exact: true })).toBeVisible();
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources').at(-1)?.body).toMatchObject({ category: 'meeting_space', name: 'Creek', capacity: 6, location: { building: boardIds.hq, section: 'West wing' } });
  });

  test('adds equipment without a capacity, choosing its building in the picker', async ({ page }) => {
    const mock = await open(page, '/resources/create', { resources: 'bank' });
    await page.getByRole('radio', { name: /^Something people borrow/ }).check();
    await expect(page.getByText('Capacity · optional')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Capacity/ })).toHaveAccessibleDescription('How many there are.');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Delivery van');
    await page.getByRole('button', { name: /^Building:/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose a building' });
    await picker.getByRole('searchbox', { name: 'Find a building' }).fill('trans');
    await picker.getByRole('radio', { name: /Trans Amadi/ }).click();
    await expect(page.getByRole('button', { name: /^Building: Trans Amadi/ })).toBeVisible();
    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Delivery van' })).toBeVisible();
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources').at(-1)?.body).not.toHaveProperty('capacity');
    await expect(page.getByRole('region', { name: 'Details', exact: true }).getByRole('definition').nth(4)).toHaveText('—');
  });

  test('equipment can have a capacity: it is sent, shown, changed and cleared', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources/create');
    await page.getByRole('radio', { name: /^Something people borrow/ }).check();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Laptops');
    await page.getByRole('radiogroup', { name: 'Building' }).getByRole('radio', { name: 'Lagos HQ' }).check();
    await page.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio', { name: 'Floor 2' }).check();
    await page.getByRole('textbox', { name: 'Capacity' }).fill('12');
    const preview = page.getByRole('complementary', { name: 'Preview' });
    await expect(preview).toContainText('Capacity 12');
    await expect(preview).toContainText('Lagos HQ-2-Laptops (12)');
    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Laptops' })).toBeVisible();
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources').at(-1)?.body).toMatchObject({ category: 'equipment', name: 'Laptops', capacity: 12 });
    await expect(page.getByText('Capacity 12', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Details', exact: true }).getByRole('definition').nth(4)).toHaveText('12');

    // The list row shows the count: the Capacity column on a wide screen, the row's line on a phone.
    await page.getByRole('link', { name: 'Buildings and resources' }).first().click();
    const laptops = row(page, 'Laptops');
    if (isMobile) await expect(laptops).toContainText('Lagos HQ · Floor 2 · Equipment · Capacity 12');
    else await expect(laptops.getByText('12', { exact: true })).toBeVisible();
    await laptops.getByRole('link', { name: 'Laptops', exact: true }).click();

    await page.getByRole('button', { name: 'Edit details' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit Laptops' });
    await expect(edit.getByText('Capacity · optional')).toBeVisible();
    await edit.getByRole('textbox', { name: 'Capacity' }).fill('');
    await expect(edit).toContainText('Lagos HQ-2-Laptops');
    await expect(edit).not.toContainText('(12)');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', /\/v1\/admin\/resources\//).at(-1)?.body).toEqual({ capacity: null });
    await expect(page.getByRole('region', { name: 'Details', exact: true }).getByRole('definition').nth(4)).toHaveText('—');

    await page.getByRole('link', { name: 'Buildings and resources' }).first().click();
    await expect(laptops).toBeVisible();
    if (isMobile) {
      await expect(laptops).toContainText('Lagos HQ · Floor 2 · Equipment');
      await expect(laptops).not.toContainText('Capacity');
    } else {
      // Capacity and Features both read "—" with no count and no features.
      await expect(laptops.getByText('—', { exact: true })).toHaveCount(2);
      await expect(laptops.getByText('12', { exact: true })).toHaveCount(0);
    }
  });

  test('a resource’s page: details, edit, features, who can book and the longest booking', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Lagoon' })).toBeVisible();
    await expect(page.getByText('lagoon.los-hq.northwind-studio@resource.yahel.example')).toBeVisible();
    await expect(page.getByText('Lagos HQ-2-East wing-Lagoon (8)')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open its calendar' })).toBeDisabled();
    await expect(page.getByText('How much it’s booked shows here once people book it in Calendar.')).toBeVisible();

    await page.getByRole('button', { name: 'Edit details' }).click();
    const panel = page.getByRole('dialog', { name: 'Edit Lagoon' });
    await panel.getByRole('textbox', { name: 'Capacity' }).fill('10');
    await expect(panel).toContainText('Lagos HQ-2-East wing-Lagoon (10)');
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`).at(-1)?.body).toEqual({ capacity: 10 });
    await expect(page.getByText('Lagos HQ-2-East wing-Lagoon (10)')).toBeVisible();

    const features = page.getByRole('region', { name: 'Features' });
    await features.getByRole('button', { name: 'Edit' }).click();
    await features.getByRole('button', { name: 'Whiteboard' }).click();
    await features.getByRole('button', { name: 'Save' }).click();
    await expect(features.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect(features).not.toContainText('Whiteboard');

    const who = page.getByRole('region', { name: 'Who can book it' });
    const patches = () => callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`);
    const outside = [{ type: 'domain', domain: 'mabi.example' }, { type: 'person', email: 'tolu.ade@mail.example' }];
    await expect(who).not.toContainText('unit', { ignoreCase: true });
    await who.getByRole('radio', { name: /^Only certain groups/ }).click();
    await expect(who.getByRole('radio', { name: /^Only certain groups/ })).toBeChecked();
    await expect(who.getByText('Pick at least one group, or no one can book it.')).toBeVisible();
    await expect.poll(() => patches().at(-1)?.body).toEqual({ booking: { bookers: outside } });
    await who.getByRole('button', { name: 'Design Group' }).click();
    await expect(who.getByText('Pick at least one group')).toHaveCount(0);
    await expect.poll(() => patches().at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'group', group: groups[2]!._id }, ...outside] } });
    await page.reload();
    await expect(page.getByRole('region', { name: 'Who can book it' }).getByRole('button', { name: 'Design Group' })).toHaveAttribute('aria-pressed', 'true');

    await who.getByRole('radio', { name: /^Everyone in Northwind Studio/ }).click();
    await expect.poll(() => patches().at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'organisation' }, ...outside] } });
    await expect(who.getByRole('radio', { name: 'All day' })).toBeDisabled();
    await who.getByRole('radio', { name: '1 hour' }).click();
    await expect(who.getByRole('radio', { name: '1 hour' })).toBeChecked();
    await expect.poll(() => patches().at(-1)?.body).toEqual({ booking: { maxDuration: '1h' } });
    await expect(page.getByText('Bookings of Lagoon can now last up to 1 hour.')).toBeVisible();
  });

  test('a resource’s outside bookers: add people and domains, remove several, then delete the resource', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    await page.getByRole('button', { name: 'Add people or domains' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add people or domains' });
    await dialog.getByRole('textbox', { name: 'Email addresses or domains' }).fill('partner.example, ada@outside.example, nonsense, kofi@northwind.example');
    await expect(dialog.getByRole('list', { name: 'What will be added' })).toContainText('Everyone at partner.example');
    await expect(dialog).toContainText('Not an email address or domain');
    await expect(dialog).toContainText('Already inside Northwind Studio');
    await dialog.getByRole('button', { name: 'Add 2' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`).at(-1)?.body).toEqual({
      booking: {
        bookers: [{ type: 'organisation' }, { type: 'domain', domain: 'mabi.example' }, { type: 'person', email: 'tolu.ade@mail.example' }, { type: 'domain', domain: 'partner.example' }, { type: 'person', email: 'ada@outside.example' }],
      },
    });

    const outside = page.getByRole('list', { name: 'People and domains outside the organisation' });
    await expect(outside.getByRole('listitem')).toHaveCount(4);
    await page.getByRole('checkbox', { name: 'Select mabi.example' }).check();
    await page.getByRole('checkbox', { name: 'Select partner.example' }).check();
    await page.getByRole('toolbar', { name: 'People and domains outside the organisation' }).getByRole('button', { name: 'Remove' }).click();
    const stop = page.getByRole('alertdialog', { name: 'Stop 2 entries booking Lagoon?' });
    await expect(outside.getByRole('listitem')).toHaveCount(4);
    await stop.getByRole('button', { name: 'Remove' }).click();
    await expect(outside.getByRole('listitem')).toHaveCount(2);
    // On a phone the toast sits over the danger zone's button until it is closed.
    await page.getByRole('button', { name: 'Dismiss' }).click();
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`).at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'organisation' }, { type: 'person', email: 'tolu.ade@mail.example' }, { type: 'person', email: 'ada@outside.example' }] } });

    await page.getByRole('button', { name: 'Delete resource' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete Lagoon?' });
    await expect(confirm).toContainText('Meetings that booked it lose the room.');
    await confirm.getByRole('button', { name: 'Delete resource' }).click();
    await expect(page).toHaveURL(/\/resources$/);
    await expect(row(page, 'Lagoon')).toHaveCount(0);
  });

  test('uploads a list of resources: the server checks every row first, then adds and updates', async ({ page }) => {
    const mock = await open(page, '/resources?open=upload-resources');
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    const text = `Resource ID,Name,Building ID,Kind,Floor,Capacity,Features\n${boardIds.lagoon},Lagoon,LOS-HQ,meeting_space,Floor 2,10,\n,Creek,LOS-HQ,Meeting space,Floor 2,6,TV screen\n,Mezzanine room,LOS-HQ,meeting_space,4,8,\n,Van,,equipment,,,\n`;
    await dialog.getByLabel('CSV file').setInputFiles(csvFile('rooms-lagos.csv', text));
    const rows = dialog.getByRole('list', { name: 'Rows in the file' });
    await expect(rows.getByRole('listitem')).toHaveCount(4);
    await expect(dialog).toContainText('2 new resources, 1 update, 1 row to fix');
    await expect(rows.getByRole('listitem').nth(0)).toContainText('LOS-HQ / Lagoon · capacity 8 → 10');
    await expect(rows.getByRole('listitem').nth(0)).toContainText('Row 2');
    await expect(rows.getByRole('listitem').nth(2)).toContainText('Lagos HQ has no floor called 4.');
    await expect(rows.getByRole('listitem').nth(3)).toContainText('— / Van · new');
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import').at(-1)?.body).toEqual({ file: text, dryRun: true });
    await dialog.getByRole('button', { name: 'Add 2 and update 1' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import').at(-1)?.body).toEqual({ file: text, dryRun: false });
    await expect(row(page, 'Creek')).toBeVisible();
    await expect(row(page, 'Van')).toBeVisible();
  });

  test('a file the server refuses whole says why, and nothing is checked', async ({ page }) => {
    const mock = await open(page, '/resources?open=upload-resources');
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    await dialog.getByLabel('CSV file').setInputFiles(csvFile('bad.csv', 'Name,Building ID\nVan,LOS-HQ\n'));
    await expect(dialog).toContainText('The file has no “Kind” column. Start from the template.');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import')).toHaveLength(1);

    await dialog.getByRole('button', { name: 'Choose another' }).click();
    await dialog.getByLabel('CSV file').setInputFiles(csvFile('huge.csv', `Name,Kind\n${'Van,equipment\n'.repeat(501)}`));
    await expect(dialog).toContainText('A file can have up to 500 rows. Split it and upload each part.');

    await dialog.getByRole('button', { name: 'Choose another' }).click();
    await dialog.getByLabel('CSV file').setInputFiles(csvFile('broken.csv', 'Name,Kind\nVan,equipment\n"Drone,equipment\n'));
    await expect(dialog).toContainText('The file isn’t readable as CSV: check line 3. Save it as CSV from your spreadsheet and choose it again.');

    await dialog.getByRole('button', { name: 'Choose another' }).click();
    await dialog.getByLabel('CSV file').setInputFiles(csvFile('too-big.csv', `Name,Kind\n${'Van,equipment\n'.repeat(80_000)}`));
    await expect(dialog).toContainText('The file is too big. Split it and upload each part.');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toHaveCount(0);
  });

  test('adds a building with its location and floors; the state is named by its country', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources?tab=buildings');
    await add(page, 'A building', isMobile);
    const dialog = page.getByRole('dialog', { name: 'Add a building' });
    await dialog.getByRole('button', { name: 'Add building' }).click();
    await expect(dialog.getByText('Give the building a name.')).toBeVisible();
    await expect(dialog.getByText('Choose a country.')).toBeVisible();
    await expect(dialog.getByText('Add the city or town.')).toBeVisible();

    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Kumasi office');
    await expect(dialog).toContainText('KO-01');
    await choose(page, /^Country/, 'Ghana', /^Ghana/);
    await expect(dialog).toContainText('Time zone: Greenwich Mean Time (GMT+0), from Ghana.');
    await dialog.getByRole('textbox', { name: 'City or town' }).fill('Kumasi');
    await dialog.getByRole('button', { name: 'Add building' }).click();
    await expect(dialog.getByText('Choose a region.')).toBeVisible();
    await choose(page, /^Region/, null, 'Ashanti');

    await dialog.getByRole('button', { name: 'Add next floor' }).click();
    await dialog.getByRole('textbox', { name: 'Custom floor name' }).fill('Mezzanine');
    await dialog.getByRole('button', { name: 'Add Mezzanine' }).click();
    await expect(dialog.getByRole('list', { name: 'Floors, lowest first' })).toContainText('Ground floorFloor 1Floor 2Mezzanine');
    await dialog.getByRole('button', { name: 'Add building' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/buildings').at(-1)?.body).toEqual({ name: 'Kumasi office', location: { country: 'GH', state: 'AH', city: 'Kumasi' }, timeZone: 'Africa/Accra', floors: [{ name: 'Ground floor' }, { name: 'Floor 1' }, { name: 'Floor 2' }, { name: 'Mezzanine' }] });
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Kumasi office');
  });

  test('a building with resources can’t be deleted, a floor in use can’t be dropped, and an empty one goes', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources?tab=buildings');
    await rowAction(page, 'Lagos HQ', 'Delete');
    const blocked = page.getByRole('alertdialog', { name: 'Can’t delete Lagos HQ yet' });
    await expect(blocked).toContainText('4 resources are in Lagos HQ. Move them to another building or delete them first.');
    await blocked.getByRole('button', { name: 'Show its resources' }).click();
    await inUrl(page, boardIds.hq);
    await expect(resources(page).getByRole('listitem')).toHaveCount(4);

    await page.goto(page.url().replace(/\?.*$/, '?tab=buildings'));
    await rowAction(page, 'Abuja hub', 'Edit building and floors');
    const edit = page.getByRole('dialog', { name: 'Edit Abuja hub' });
    await expect(edit.getByRole('button', { name: 'Remove Floor 1' })).toHaveCount(0);
    await edit.getByRole('button', { name: 'Remove Ground floor' }).click();
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/buildings/${boardIds.abuja}`).at(-1)?.body).toMatchObject({ floors: [{ name: 'Floor 1' }] });

    await add(page, 'A building', isMobile);
    const dialog = page.getByRole('dialog', { name: 'Add a building' });
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Ikeja annex');
    await choose(page, /^Country/, 'Nigeria', /^Nigeria/);
    await choose(page, /^State/, null, 'Lagos');
    await dialog.getByRole('textbox', { name: 'City or town' }).fill('Ikeja');
    await dialog.getByRole('button', { name: 'Add building' }).click();
    await expect(dialog).toHaveCount(0);
    await rowAction(page, 'Ikeja annex', 'Delete');
    await page.getByRole('alertdialog', { name: 'Delete Ikeja annex?' }).getByRole('button', { name: 'Delete building' }).click();
    await expect(page.getByRole('list', { name: 'Buildings' })).not.toContainText('Ikeja annex');
  });

  test('warns about a building with no address and adds it', async ({ page }) => {
    const mock = await open(page, '/resources?tab=buildings', { resourcesMissingAddress: true });
    const banner = page.getByRole('region', { name: 'Abuja hub has no address' });
    await expect(banner).toContainText('People can’t filter rooms by location until it has a country, state and city.');
    await banner.getByRole('button', { name: 'Add address' }).click();
    const dialog = page.getByRole('dialog', { name: 'Address of Abuja hub' });
    await choose(page, /^Country/, 'Nigeria', /^Nigeria/);
    await choose(page, /^State/, null, /Federal Capital/);
    await dialog.getByRole('textbox', { name: 'City or town' }).fill('Abuja');
    // Editing the address alone shows the whole address at once (board 26).
    await expect(dialog.getByRole('button', { name: 'Add street address and map pin' })).toHaveCount(0);
    await dialog.getByRole('textbox', { name: /^Street address/ }).fill('Plot 5, Aminu Kano Crescent');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/buildings/${boardIds.abuja}`).at(-1)?.body).toEqual({ location: { country: 'NG', state: 'FC', city: 'Abuja', street: 'Plot 5, Aminu Kano Crescent' }, timeZone: 'Africa/Lagos' });
    await expect(banner).toHaveCount(0);
  });

  test('uploads a list of buildings with its check', async ({ page }) => {
    await open(page, '/resources?tab=buildings&open=upload-buildings');
    const dialog = page.getByRole('dialog', { name: 'Upload a list of buildings' });
    await dialog.getByLabel('CSV file').setInputFiles(
      csvFile('buildings.csv', 'Building ID,Name,Floors,City,State,Country\nABV-WS2,Wuse 2,"Ground floor,Floor 1,Floor 2",Abuja,FC,Nigeria\nLOS-HQ,Lagos HQ,"Ground floor,Floor 1,Floor 2,Floor 3",Lekki,LA,NG\n,Kumasi office,Ground floor,Kumasi,,Ghana\n'),
    );
    await expect(dialog).toContainText('1 new building, 1 update, 1 row to fix');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toContainText('LOS-HQUpdate · adds 1 floor');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' }).getByRole('listitem').first()).toHaveText('Row 2ABV-WS2New');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toContainText('Ghana needs a state, region or province.');
    await dialog.getByRole('button', { name: 'Add 1 and update 1' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Wuse 2');
  });

  test('the buildings’ template and list come from the server as CSV', async ({ page, isMobile }) => {
    await open(page, '/resources?tab=buildings');
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Lagos HQ');
    await page.getByRole('button', { name: 'More actions' }).click();
    const all = await downloaded(Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download all' }).click()]).then(([file]) => file));
    expect(all.name).toMatch(/^buildings(-\d{4}-\d{2}-\d{2})?\.csv$/);
    expect(all.text).toContain('LOS-HQ,Lagos HQ,"Ground floor,Floor 1,Floor 2"');
    await expect(page.getByText(`${all.name} downloaded: every building with its address and floors.`)).toBeVisible();

    if (!isMobile) {
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitem', { name: 'Upload a list' }).click();
    } else {
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await page.getByRole('dialog', { name: 'What do you want to add?' }).getByRole('button', { name: 'Upload buildings' }).click();
    }
    const dialog = page.getByRole('dialog', { name: 'Upload a list of buildings' });
    const blank = await downloaded(Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Blank template' }).click()]).then(([file]) => file));
    expect(blank.name).toBe('buildings-template.csv');
    expect(blank.text).toContain('Building ID,Name [Required],Floors');
  });

  test('the Buildings tab groups many buildings by country and state, and searches them', async ({ page }) => {
    await open(page, '/resources?tab=buildings', { resources: 'bank' });
    await expect(page.getByRole('heading', { level: 3, name: 'Lagos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lagos' })).toContainText('9 buildings · 118 resources');
    await page.getByRole('searchbox', { name: 'Search buildings' }).fill('accra');
    await expect(page.getByRole('list', { name: 'Buildings' }).getByRole('listitem')).toHaveCount(2);
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Greenwich Mean Time');
  });

  test('features: add, rename and delete, saying what it comes off', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources?tab=features');
    await add(page, 'A feature', isMobile);
    const dialog = page.getByRole('dialog', { name: 'Add a feature' });
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('TV screen');
    await dialog.getByRole('button', { name: 'Add feature' }).click();
    await expect(dialog.getByText('TV screen is already a feature.')).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Whiteboard wall');
    await dialog.getByRole('radio', { name: /^Video conferencing/ }).check();
    await dialog.getByRole('button', { name: 'Add feature' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resource-features').at(-1)?.body).toEqual({ name: 'Whiteboard wall', type: 'video_conferencing' });

    await rowAction(page, 'TV screen', 'Delete');
    const confirm = page.getByRole('alertdialog', { name: 'Delete TV screen?' });
    await expect(confirm).toContainText('It’s on 2 resources. It comes off them');
    await confirm.getByRole('button', { name: 'Delete feature' }).click();
    await expect(page.getByRole('list', { name: 'Features' })).not.toContainText('TV screen');
  });

  test('room settings: release, limits and new resources, saved together', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources');
    await goTo(page, 'Room settings', isMobile);
    await expect(page.getByText('On · releases rooms after 10 minutes with no check-in')).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Minutes to wait' }).getByRole('radio', { name: '15 min' }).check();
    await expect(page.getByRole('checkbox', { name: /^No one checks in on the room’s Meet device/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /^No one checks in on the room’s Meet device/ })).toBeEnabled();
    await page.getByRole('radio', { name: /^No one until you choose/ }).check();
    await page.getByRole('button', { name: 'Save room settings' }).click();
    await expect(page.getByText('Room settings saved.', { exact: false })).toBeVisible();
    expect(callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings').at(-1)?.body).toEqual({ release: { enabled: true, noCheckInAfterMinutes: 15, noCheckIn: true, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, newResourceAccess: 'no_one' });
  });

  test('insights say they are on their way', async ({ page, isMobile }) => {
    await open(page);
    await goTo(page, 'Insights', isMobile);
    await expect(page.getByText('Room insights are on their way')).toBeVisible();
  });

  test('on a phone, one switcher lists every section and one + offers what can be added', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The switcher and the + button are for phones.');
    await open(page);
    await expect(page.getByRole('tab', { name: /^Buildings/ })).toBeHidden();
    await page.getByRole('button', { name: /^Section/ }).click();
    const sections = page.getByRole('dialog', { name: 'Buildings and resources' });
    await expect(sections.getByRole('button')).toContainText(['Rooms and equipment', 'Buildings', 'Features', 'Insights', 'Room settings']);
    await sections.getByRole('button', { name: /^Features/ }).click();
    await expect(page).toHaveURL(/tab=features/);
    await expect(page.getByRole('button', { name: /^Section/ })).toContainText('Features');

    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'What do you want to add?' });
    await expect(sheet).toContainText('Many at once');
    await sheet.getByRole('button', { name: 'Upload buildings' }).click();
    await expect(page.getByRole('dialog', { name: 'Upload a list of buildings' })).toBeVisible();
  });

  test('the ⋯ menu downloads the resources the filters show, and the upload offers the server’s template', async ({ page }) => {
    await open(page, `/resources?b=${boardIds.hq}&kind=equipment`);
    await expect(resources(page).getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'More actions' }).click();
    const file = await downloaded(Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Download all' }).click()]).then(([one]) => one));
    expect(file.name).toMatch(/^resources(-\d{4}-\d{2}-\d{2})?\.csv$/);
    expect(file.text).toContain(`${boardIds.projector},Epson projector,LOS-HQ,equipment,Projector,Floor 2`);
    expect(file.text).not.toContain('Lagoon');

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Upload a list' }).click();
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    const blank = await downloaded(Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Blank template' }).click()]).then(([one]) => one));
    expect(blank.name).toBe('resources-template.csv');
    expect(blank.text.startsWith('\uFEFFResource ID,Name [Required],Building ID,Kind [Required]')).toBe(true);
    const current = await downloaded(Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Your current list' }).click()]).then(([one]) => one));
    expect(current.name).toMatch(/^resources(-\d{4}-\d{2}-\d{2})?\.csv$/);
    expect(current.text).toContain(`${boardIds.lagoon},Lagoon,LOS-HQ,meeting_space`);
  });

  test('edit details is a dialog with board 11’s fields, in order, and the floors in one row', async ({ page }) => {
    await open(page, `/resources/${boardIds.lagoon}`);
    await page.getByRole('button', { name: 'Edit details' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit Lagoon' });
    await expect(edit).toContainText('Changes show in Calendar within a few minutes. Bookings stay.');
    const fields = [edit.getByRole('textbox', { name: 'Name', exact: true }), edit.getByRole('textbox', { name: 'Type' }), edit.getByRole('radiogroup', { name: 'Building' }), edit.getByRole('radiogroup', { name: 'Floor' }), edit.getByRole('textbox', { name: 'Floor section' }), edit.getByRole('textbox', { name: 'Capacity' }), edit.getByRole('textbox', { name: 'Description' }), edit.getByRole('textbox', { name: 'Note for admins' })];
    const order: number[] = [];
    for (const field of fields) order.push((await field.boundingBox())!.y);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    await expect(edit.getByRole('textbox', { name: 'Description' })).not.toHaveAttribute('placeholder');
    await expect(edit.getByText('Shown to people when they book it.')).toBeVisible();
    await expect(edit).toContainText('New name in CalendarLagos HQ-2-East wing-Lagoon (8)');
    const floors = edit.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio');
    await expect(floors).toHaveCount(3);
    // Every box is read in one go, so the dialog's entrance can't move some floors between reads.
    const tops = await floors.evaluateAll((radios) => radios.map((radio) => radio.parentElement!.getBoundingClientRect().y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
    await edit.getByRole('button', { name: 'Cancel' }).click();
    await expect(edit).toHaveCount(0);
  });

  test('a building with many floors keeps them in one row in Edit details', async ({ page }) => {
    await open(page, '/resources', { resources: 'bank' });
    await page.getByRole('button', { name: 'Show all 40 in Marina HQ' }).click();
    await resources(page).getByRole('link').first().click();
    await page.getByRole('button', { name: 'Edit details' }).click();
    const floors = page.getByRole('dialog', { name: /^Edit / }).getByRole('radiogroup', { name: 'Floor' }).getByRole('radio');
    await expect(floors).toHaveCount(7);
    // Every box is read in one go, so the dialog's entrance can't move some floors between reads.
    const tops = await floors.evaluateAll((radios) => radios.map((radio) => radio.parentElement!.getBoundingClientRect().y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
    // The row fades at its end while floors are out of view there, and at its start once scrolled.
    const row = page.getByRole('dialog', { name: /^Edit / }).getByRole('radiogroup', { name: 'Floor' });
    const fades = () => row.evaluate((list) => {
      const mask = getComputedStyle(list).maskImage;
      return { start: /^linear-gradient\([^,]+, (transparent|rgba\(0, 0, 0, 0\))/.test(mask), end: /(transparent|rgba\(0, 0, 0, 0\))\)$/.test(mask) };
    });
    // On a wide screen all seven may fit, and then nothing fades.
    const overflows = await row.evaluate((list) => list.scrollWidth > list.clientWidth + 1);
    await floors.first().check();
    await expect.poll(fades).toEqual({ start: false, end: overflows });
    // A floor scrolled out of view can still be chosen, and is then clear of the fade.
    await floors.last().check();
    await expect(floors.last()).toBeChecked();
    await expect.poll(fades).toEqual({ start: overflows, end: false });
  });

  test('editing a resource can move it to another building and floor', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    await page.getByRole('button', { name: 'Edit details' }).click();
    const panel = page.getByRole('dialog', { name: 'Edit Lagoon' });
    await panel.getByRole('radiogroup', { name: 'Building' }).getByRole('radio', { name: 'Abuja hub' }).check();
    await panel.getByRole('radiogroup', { name: 'Floor' }).getByRole('radio', { name: 'Ground floor' }).check();
    await expect(panel).toContainText('Abuja hub-G-East wing-Lagoon (8)');
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`).at(-1)?.body).toEqual({ location: { building: boardIds.abuja, floor: expect.any(String), section: 'East wing' } });
    await expect(page.getByText('Abuja hub · Ground floor · East wing').first()).toBeVisible();
  });

  test('room settings: booking limits and rooms that never release', async ({ page, isMobile }) => {
    const mock = await open(page);
    await goTo(page, 'Room settings', isMobile);
    // Board 22: the release switch is a track wider than tall with its thumb, and each short choice is one segmented row.
    const track = await page.getByRole('switch', { name: 'Release unused rooms' }).evaluate((el) => {
      const before = getComputedStyle(el, '::before');
      return { width: parseFloat(before.width), height: parseFloat(before.height), thumb: el.querySelectorAll('span').length };
    });
    expect(track.width).toBeGreaterThan(track.height * 1.5);
    expect(track.thumb).toBe(1);
    // On a phone, four choices wrap into two rows of two, as the phone board draws them.
    for (const [name, phoneRows] of [['Minutes to wait', 1], ['Longest booking', 2], ['How far ahead people can book', 2]] as const) {
      const rows = new Set<number>();
      for (const radio of await page.getByRole('radiogroup', { name }).getByRole('radio').all()) rows.add(Math.round((await radio.locator('..').boundingBox())!.y / 8));
      expect(rows.size).toBe(isMobile ? phoneRows : 1);
    }
    await page.getByRole('radiogroup', { name: 'Longest booking' }).getByRole('radio', { name: '1 hour' }).check();
    await page.getByRole('radiogroup', { name: 'How far ahead people can book' }).getByRole('radio', { name: '1 year' }).check();
    await page.getByRole('button', { name: 'Choose rooms' }).click();
    await page.getByRole('group', { name: 'Rooms that never release' }).getByRole('button', { name: /^Harmattan/ }).click();
    await expect(page.getByRole('button', { name: 'Let Harmattan release again' })).toBeVisible();
    await page.getByRole('checkbox', { name: /^No one checks in on the room’s Meet device/ }).uncheck();
    await page.getByRole('button', { name: 'Save room settings' }).click();
    await expect.poll(() => callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings').at(-1)?.body).toEqual({ release: { enabled: true, noCheckInAfterMinutes: 10, noCheckIn: false, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [boardIds.harmattan] }, limits: { maxDuration: '1h', horizon: '1y' } });
    await page.reload();
    await expect(page.getByText('Harmattan · Lagos HQ')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /^No one checks in on the room’s Meet device/ })).not.toBeChecked();
  });

  test('features: rename one and change its type', async ({ page }) => {
    const mock = await open(page, '/resources?tab=features');
    await rowAction(page, 'Whiteboard', 'Rename or change type');
    const dialog = page.getByRole('dialog', { name: 'Edit feature' });
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Whiteboard wall');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', /\/v1\/admin\/resource-features\//).at(-1)?.body).toEqual({ name: 'Whiteboard wall', type: 'other' });
    await expect(page.getByRole('list', { name: 'Features' })).toContainText('Whiteboard wall');
  });

  test('a page that fails to load says so and tries again; a refused change is put back', async ({ page }) => {
    const mock = await mockAdminConsole(page);
    let failing = true;
    await page.route('**/api/v1/admin/buildings/locations', (route) => (failing ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } }) }) : route.fallback()));
    await page.route(`**/api/v1/admin/resources/${boardIds.lagoon}`, (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'x' } }) }) : route.fallback()));
    await page.goto(`${adminConsoleUrl}/u/${mock.slot}/resources`);
    await expect(page.getByText('This couldn’t be loaded. Check your connection and try again.')).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(resources(page).getByRole('listitem')).toHaveCount(5);

    await page.goto(`${adminConsoleUrl}/u/${mock.slot}/resources/${boardIds.lagoon}`);
    const who = page.getByRole('region', { name: 'Who can book it' });
    await who.getByRole('radio', { name: /^Only certain groups/ }).click();
    await expect(page.getByText('Something went wrong on our side. Try again.')).toBeVisible();
    await expect(who.getByRole('radio', { name: /^Everyone in Northwind Studio/ })).toBeChecked();
  });

  test('outside entries the server refuses are marked, nothing is added, and the rest can be', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    let refuse = true;
    await page.route(`**/api/v1/admin/resources/${boardIds.lagoon}`, (route) =>
      route.request().method() === 'PATCH' && refuse
        ? ((refuse = false),
          route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Server words' }, meta: { invalidEntries: [{ value: 'studio.example', reason: 'own_domain' }] } }) }))
        : route.fallback(),
    );
    await page.getByRole('button', { name: 'Add people or domains' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add people or domains' });
    await dialog.getByRole('textbox', { name: 'Email addresses or domains' }).fill('studio.example ada@outside.example');
    await dialog.getByRole('button', { name: 'Add 2' }).click();
    await expect(dialog).toContainText('Nothing was added: the entries marked below can’t be. Add the rest, or fix them.');
    await expect(dialog.getByRole('list', { name: 'What will be added' })).toContainText('studio.exampleAlready inside Northwind Studio');
    await expect(dialog).not.toContainText('Server words');
    await dialog.getByRole('button', { name: 'Add 1' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`).at(-1)?.body).toMatchObject({ booking: { bookers: expect.not.arrayContaining([{ type: 'domain', domain: 'studio.example' }]) } });
    await expect(page.getByRole('list', { name: 'People and domains outside the organisation' })).toContainText('ada@outside.example');
  });

  test('a stored outside booker the organisation now holds is named on each card, and one action takes it out and saves', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    const patches = () => callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.lagoon}`);
    const named = 'mabi.example is now inside Northwind Studio, so it can’t be an outside booker.';
    const who = page.getByRole('region', { name: 'Who can book it' });
    const outside = page.getByRole('list', { name: 'People and domains outside the organisation' });
    await expect(outside.getByRole('listitem')).toHaveCount(2);
    // The organisation verifies the partner's domain while the page is open.
    resourcesStateOf(page, {}).ownDomains.push('mabi.example');

    await page.getByRole('button', { name: 'Add people or domains' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add people or domains' });
    await dialog.getByRole('textbox', { name: 'Email addresses or domains' }).fill('ada@outside.example');
    await dialog.getByRole('button', { name: 'Add 1' }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: 'Nothing was added' })).toContainText(named);
    await expect(dialog).not.toContainText('Server said');
    await dialog.getByRole('button', { name: 'Remove it and add' }).click();
    await expect(dialog).toHaveCount(0);
    expect(patches().at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'organisation' }, { type: 'person', email: 'tolu.ade@mail.example' }, { type: 'person', email: 'ada@outside.example' }] } });
    await expect(outside).not.toContainText('mabi.example');

    resourcesStateOf(page, {}).resources.find((one) => one._id === boardIds.lagoon)!.booking.bookers.push({ type: 'domain', domain: 'mabi.example' });
    await page.reload();
    await expect(outside.getByRole('listitem')).toHaveCount(3);
    await who.getByRole('radio', { name: /^Only certain groups/ }).click();
    await expect(who.getByRole('alert')).toContainText(named);
    await expect(who.getByRole('radio', { name: /^Everyone in Northwind Studio/ })).toBeChecked();
    await expect(page.getByText('Some details aren’t right')).toHaveCount(0);
    await who.getByRole('button', { name: 'Remove it and save' }).click();
    await expect(who.getByRole('alert')).toHaveCount(0);
    await expect(who.getByRole('radio', { name: /^Only certain groups/ })).toBeChecked();
    expect(patches().at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'person', email: 'tolu.ade@mail.example' }, { type: 'person', email: 'ada@outside.example' }] } });
    await expect(page.getByText('No one can book Lagoon until you pick a group.')).toBeVisible();
    await expect(outside.getByRole('listitem')).toHaveCount(2);

    resourcesStateOf(page, {}).resources.find((one) => one._id === boardIds.lagoon)!.booking.bookers.push({ type: 'domain', domain: 'mabi.example' });
    await page.reload();
    const card = page.getByRole('region', { name: 'People outside Northwind Studio' });
    await page.getByRole('button', { name: 'Remove tolu.ade@mail.example' }).click();
    await page.getByRole('alertdialog', { name: 'Stop tolu.ade@mail.example booking Lagoon?' }).getByRole('button', { name: 'Remove' }).click();
    await expect(card.getByRole('alert')).toContainText(named);
    await card.getByRole('button', { name: 'Remove it and save' }).click();
    await expect(page.getByText('2 entries removed. They can’t book Lagoon any more.')).toBeVisible();
    expect(patches().at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'person', email: 'ada@outside.example' }] } });
    await expect(outside.getByRole('listitem')).toHaveCount(1);
  });

  test('a group deleted while the page is open is named when ticked, and one action saves without it', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.boardroom}`);
    const who = page.getByRole('region', { name: 'Who can book it' });
    await expect(who.getByRole('button', { name: 'Lagos office Group' })).toHaveAttribute('aria-pressed', 'true');
    resourcesStateOf(page, {}).goneGroups.push(groups[3]!._id);
    await who.getByRole('button', { name: 'Support Group' }).click();
    await expect(who.getByRole('alert')).toContainText('The group Support isn’t in the organisation any more.');
    await expect(who.getByRole('button', { name: 'Support Group' })).toHaveAttribute('aria-pressed', 'false');
    await who.getByRole('button', { name: 'Remove it and save' }).click();
    await expect(who.getByRole('alert')).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${boardIds.boardroom}`).at(-1)?.body).toEqual({ booking: { bookers: [{ type: 'group', group: groups[1]!._id }] } });
    await expect(page.getByText('Who can book Boardroom is saved.')).toBeVisible();
  });

  test('equipment always sits in a building in the forms: there is no “No building”', async ({ page }) => {
    await open(page, '/resources/create');
    await page.getByRole('radio', { name: /^Something people borrow/ }).check();
    const buildings = page.getByRole('radiogroup', { name: 'Building' }).getByRole('radio');
    await expect(buildings).toHaveCount(2);
    await expect(page.getByRole('radiogroup', { name: 'Building' }).getByRole('radio', { name: 'No building' })).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'Building' }).getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(page.getByText('Equipment doesn’t need a building')).toHaveCount(0);
  });

  test('equipment the server keeps in no building can be given one, and there is no “Remove building”', async ({ page }) => {
    await open(page, `/resources/${bankIds.van}`, { resources: 'bank' });
    await page.getByRole('button', { name: 'Edit details' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit Delivery van' });
    await edit.getByRole('button', { name: /^Building:/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose a building' });
    await picker.getByRole('searchbox', { name: 'Find a building' }).fill('trans');
    await picker.getByRole('radio', { name: /Trans Amadi/ }).click();
    await expect(edit.getByRole('button', { name: /^Building: Trans Amadi/ })).toBeVisible();
    await expect(edit.getByRole('button', { name: 'Remove building' })).toHaveCount(0);
  });

  test('with thirty buildings, resources in no building are the Others group, and shown with hasBuilding=false', async ({ page }) => {
    await open(page, '/resources', { resources: 'bank' });
    await page.getByRole('searchbox', { name: 'Search resources' }).fill('drone');
    const others = page.getByRole('region', { name: 'Others' });
    await expect(others).toContainText('Not in a building');
    await expect(others.getByRole('link', { name: 'Survey drone' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search resources' }).fill('');

    await page.getByRole('button', { name: 'Show 12 more buildings' }).click();
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(18);
    await page.getByRole('button', { name: 'Show 12 more buildings' }).click();
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(30);
    await page.getByRole('button', { name: 'Show 1 more building' }).click();
    await expect(page.getByRole('heading', { level: 3 }).last()).toHaveText('Others');
    await page.getByRole('button', { name: 'Show all 4 in Others' }).click();
    await expect.poll(() => page.url()).toContain('others=true');
    await expect(resources(page).getByRole('listitem')).toHaveCount(4);
    await expect(page.getByText('4 results not in a building')).toBeVisible();
    await expect(row(page, 'Delivery van')).toBeVisible();
    await page.getByRole('button', { name: 'Show resources in every building' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Marina HQ' })).toBeVisible();
    await expect(resources(page)).toHaveCount(0);
    await expect(page.getByText('251 resources across 30 buildings in 3 countries')).toBeVisible();
  });

  test('a resource no one inside can book yet reads “No one yet”, with every choice offered', async ({ page }) => {
    await open(page, `/resources/${bankIds.drone}`, { resources: 'bank' });
    const who = page.getByRole('region', { name: 'Who can book it' });
    await expect(who.getByRole('radio', { name: /^No one yet/ })).toBeChecked();
    await expect(who.getByRole('radiogroup', { name: 'Who can book it' }).getByRole('radio')).toHaveCount(3);
    await expect(who.getByRole('radio', { name: /^Everyone in Northwind Studio/ })).not.toBeChecked();
  });

  test('equipment in no building has a page without a place, and can be put in a building', async ({ page }) => {
    const mock = await open(page, `/resources/${bankIds.van}`, { resources: 'bank' });
    await expect(page.getByRole('heading', { level: 1, name: 'Delivery van' })).toBeVisible();
    await expect(page.getByText('Car · Not in a building')).toBeVisible();
    await expect(page.getByText('Bookings show once Calendar is available')).toBeVisible();
    await page.getByRole('button', { name: 'Edit details' }).click();
    const panel = page.getByRole('dialog', { name: 'Edit Delivery van' });
    await panel.getByRole('button', { name: /^Building:/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose a building' });
    await picker.getByRole('searchbox', { name: 'Find a building' }).fill('trans');
    await picker.getByRole('radio', { name: /Trans Amadi/ }).click();
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toHaveCount(0);
    expect(callsTo(mock.calls, 'PATCH', `/v1/admin/resources/${bankIds.van}`).at(-1)?.body).toMatchObject({ location: { building: bankIds.transAmadi } });
  });

  test('a floor in use names its resources when the server refuses to drop it', async ({ page }) => {
    await open(page, '/resources?tab=buildings');
    await rowAction(page, 'Lagos HQ', 'Edit building and floors');
    const edit = page.getByRole('dialog', { name: 'Edit Lagos HQ' });
    await page.route('**/api/v1/admin/buildings/*', (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'FLOOR_IN_USE', message: 'x' }, meta: { floors: [{ floorId: 'f', name: 'Floor 1', resourceCount: 1 }] } }) })
        : route.fallback(),
    );
    await edit.getByRole('textbox', { name: 'Name', exact: true }).fill('Lagos head office');
    await edit.getByRole('button', { name: 'Save' }).click();
    await expect(edit).toContainText('Floor 1 (1 resource) still has resources on it. Move them first, or keep the floor.');
  });

  test('a list’s search is one field with one focus ring, and a state waits for its country', async ({ page }) => {
    await open(page, '/resources?tab=buildings&open=building');
    const dialog = page.getByRole('dialog', { name: 'Add a building' });
    await expect(dialog.getByRole('combobox', { name: /^State/ })).toBeDisabled();
    await dialog.getByRole('combobox', { name: /^Country/ }).click();
    const search = page.getByRole('textbox', { name: /^Search/ });
    await expect(search).toBeFocused();
    const input = await search.evaluate((el) => {
      const style = getComputedStyle(el);
      return { border: style.borderTopWidth, background: style.backgroundColor, outline: style.outlineStyle, shadow: style.boxShadow };
    });
    expect(input).toEqual({ border: '0px', background: 'rgba(0, 0, 0, 0)', outline: 'none', shadow: 'none' });
    // The one ring is the search field's own, round it.
    const field = await search.evaluate((el) => getComputedStyle(el.parentElement as HTMLElement).boxShadow);
    expect(field).not.toBe('none');
    await search.fill('nigeria');
    await page.getByRole('option', { name: /^Nigeria/ }).click();
    await expect(dialog.getByRole('combobox', { name: /^State/ })).toBeEnabled();
  });

  test('on a phone, the + and the section switcher open sheets only as tall as their choices', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The + button and the section switcher are for phones');
    // Measured where it rests: under reduced motion it doesn't rise from below the screen.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    for (const [opener, name] of [
      [page.getByRole('button', { name: 'Add', exact: true }), 'What do you want to add?'],
      [page.getByRole('button', { name: /^Section/ }), 'Buildings and resources'],
    ] as const) {
      await opener.click();
      const sheet = page.getByRole('dialog', { name });
      await expect(sheet).toBeVisible();
      const { top, bottom, viewport, gap, handle } = await sheet.evaluate((el) => {
        const box = el.parentElement!.getBoundingClientRect();
        const last = el.lastElementChild!.getBoundingClientRect();
        const grab = el.querySelector('.ws-console-sheet__grab')!.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, viewport: window.innerHeight, gap: box.bottom - last.bottom, handle: grab.width > 0 && grab.height > 0 };
      });
      expect(handle).toBe(true);
      expect(Math.round(bottom)).toBe(viewport);
      expect(top).toBeGreaterThan(viewport * 0.2);
      // Only its own bottom padding (and the safe area) under the last choice: no empty space.
      expect(gap).toBeLessThan(40);
      // One closes with Escape, the other with its ✕.
      if (name === 'What do you want to add?') await page.keyboard.press('Escape');
      else await sheet.getByRole('button', { name: 'Close' }).click();
      await expect(sheet).toHaveCount(0);
    }
  });

  test('on a phone, a list rises from the bottom named by its field, and a tap beside it only closes it', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'The list opens apart from its field on phones only');
    // With motion on, as most people have it: an animated panel must still catch the tap.
    await open(page, '/resources?tab=buildings&open=building');
    const dialog = page.getByRole('dialog', { name: 'Add a building' });
    await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Kumasi office');
    const close = await dialog.getByRole('button', { name: 'Close' }).boundingBox();
    await dialog.getByRole('combobox', { name: /^Country/ }).click();
    const list = page.locator('.ws-flow-search-select__panel');
    await expect(list).toBeVisible();
    const { bottom, viewport, label } = await list.evaluate((el) => ({ bottom: el.getBoundingClientRect().bottom, viewport: window.innerHeight, label: getComputedStyle(el, '::before').content }));
    expect(viewport - bottom).toBeLessThan(16);
    expect(label).toContain('Country');
    // A tap on the dimmed area over the dialog's ✕ closes the list and nothing else.
    await page.touchscreen.tap(close!.x + close!.width / 2, close!.y + close!.height / 2);
    await expect(list).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Kumasi office');
    // And a tap above the dialog, on its own backdrop, doesn't close the dialog either.
    await dialog.getByRole('combobox', { name: /^Country/ }).click();
    await expect(list).toBeVisible();
    await page.touchscreen.tap(20, 30);
    await expect(list).toHaveCount(0);
    await expect(dialog.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Kumasi office');
  });
});

test.describe('Admin console: Buildings and resources, long lists', () => {
  const picker = (page: Page) => page.getByRole('dialog', { name: 'Choose features' });

  test('with 8 or fewer features the forms keep tickable chips and the Features tab stays a plain table', async ({ page, isMobile }) => {
    await open(page, '/resources/create');
    await expect(page.getByRole('group', { name: 'Features' }).getByRole('button', { name: 'TV screen' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add features' })).toHaveCount(0);
    await open(page, '/resources?tab=features');
    await expect(page.getByRole('list', { name: 'Features' }).getByRole('listitem')).toHaveCount(5);
    await expect(page.getByRole('searchbox', { name: 'Find a feature' })).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Pagination' })).toHaveCount(0);
    if (isMobile) await expect(page.getByRole('list', { name: 'Features' })).toContainText('Other · 2 resources');
  });

  test('above 8 features, Add a resource shows the chosen ones and a picker: most used, groups by type, search, Clear and Done', async ({ page }) => {
    const mock = await open(page, '/resources/create', { resources: 'bank' });
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Bonny');
    await page.getByRole('textbox', { name: 'Capacity' }).fill('6');
    await expect(page.getByText('No features yet')).toBeVisible();
    await page.getByRole('button', { name: 'Add features' }).click();
    const dialog = picker(page);
    await expect(dialog).toContainText('None chosen');
    const list = dialog.getByRole('group', { name: 'Choose features' });
    await expect(list).toContainText('Most used');
    await expect(list.getByRole('checkbox').first()).toHaveAccessibleName(/^Air conditioning/);
    await expect(list.getByRole('checkbox').first()).toContainText(/On \d+ resources/);
    await expect(list.getByRole('checkbox')).toHaveCount(5);
    await expect(list.getByRole('button', { name: /^Video conferencing 7 features/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(list.getByRole('button', { name: /^Telephony 4 features/ })).toBeVisible();
    await expect(list.getByRole('button', { name: /^Other 15 features/ })).toBeVisible();

    await list.getByRole('checkbox', { name: /^Air conditioning/ }).click();
    await list.getByRole('button', { name: /^Other/ }).click();
    await list.getByRole('checkbox', { name: /^TV screen/ }).last().click();
    await expect(dialog).toContainText('2 chosen');
    await expect(list.getByRole('button', { name: /^Other 2 of 15 chosen/ })).toBeVisible();

    await dialog.getByRole('searchbox', { name: 'Find a feature' }).fill('screen');
    await expect(list).not.toContainText('Most used');
    await expect(list.getByRole('checkbox')).toHaveText([/^Dual screens/, /^Wireless screen sharing/, /^TV screen/]);
    await dialog.getByRole('searchbox', { name: 'Find a feature' }).fill('telephony');
    await expect(list.getByRole('checkbox')).toHaveCount(4);
    await dialog.getByRole('searchbox', { name: 'Find a feature' }).fill('zzz');
    await expect(list).toContainText('Nothing matches “zzz”.');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByRole('list', { name: 'Chosen features' }).getByRole('listitem')).toHaveCount(2);
    await page.getByRole('button', { name: 'Remove TV screen' }).click();
    await expect(page.getByRole('list', { name: 'Chosen features' }).getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: 'Add or remove' }).click();
    await expect(picker(page).getByRole('searchbox', { name: 'Find a feature' })).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(picker(page)).toHaveCount(0);

    await page.getByRole('button', { name: /^Building:/ }).click();
    const buildings = page.getByRole('dialog', { name: 'Choose a building' });
    await buildings.getByRole('searchbox', { name: 'Find a building' }).fill('trans');
    await buildings.getByRole('radio', { name: /Trans Amadi/ }).click();
    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bonny' })).toBeVisible();
    expect((callsTo(mock.calls, 'POST', '/v1/admin/resources').at(-1)?.body as { features: string[] }).features).toHaveLength(1);
  });

  test('the picker keeps at most 8 chips, then "+N more", and Clear empties the choice', async ({ page }) => {
    await open(page, '/resources/create', { resources: 'bank' });
    await page.getByRole('button', { name: 'Add features' }).click();
    const list = picker(page).getByRole('group', { name: 'Choose features' });
    await list.getByRole('button', { name: /^Other/ }).click();
    for (const one of (await list.getByRole('checkbox').all()).slice(5, 15)) await one.click();
    await expect(picker(page)).toContainText('10 chosen');
    await picker(page).getByRole('button', { name: 'Done' }).click();
    const chips = page.getByRole('list', { name: 'Chosen features' }).getByRole('listitem');
    await expect(chips).toHaveCount(9);
    await expect(chips.last()).toHaveText('+2 more');
    await page.getByRole('button', { name: 'Add or remove' }).click();
    await picker(page).getByRole('button', { name: 'Clear' }).click();
    await expect(picker(page)).toContainText('None chosen');
  });

  test('a resource’s features are edited with the picker on its page, and saved', async ({ page }) => {
    const mock = await open(page, '/resources', { resources: 'bank' });
    await page.getByRole('searchbox', { name: 'Search resources' }).fill('idanre');
    await page.getByRole('link', { name: /^Idanre/ }).first().click();
    const card = page.getByRole('region', { name: 'Features' });
    await card.getByRole('button', { name: 'Edit' }).click();
    await expect(card.getByRole('link', { name: 'Manage the list of features' })).toBeVisible();
    await card.getByRole('button', { name: /^(Add or remove|Add features)$/ }).click();
    await picker(page).getByRole('button', { name: /^Telephony/ }).click();
    await picker(page).getByRole('checkbox', { name: /^Speakerphone/ }).click();
    await picker(page).getByRole('button', { name: 'Done' }).click();
    await expect(card.getByRole('button', { name: 'Remove Speakerphone' })).toBeVisible();
    await card.getByRole('button', { name: 'Save' }).click();
    await expect(card.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect(card).toContainText('Speakerphone');
    expect((callsTo(mock.calls, 'PATCH', /\/v1\/admin\/resources\//).at(-1)?.body as { features: string[] }).features.length).toBeGreaterThan(0);
  });

  test('above 8 rooms, the rooms that never release are chosen by building in the picker', async ({ page }) => {
    const mock = await open(page, '/resources?tab=settings', { resources: 'bank' });
    await page.getByRole('button', { name: 'Choose rooms' }).click();
    const dialog = page.getByRole('dialog', { name: 'Choose rooms that never release' });
    await expect(dialog).toContainText('None chosen');
    const list = dialog.getByRole('group', { name: 'Choose rooms that never release' });
    await expect(list).not.toContainText('Most used');
    await expect(list.getByRole('button', { name: /^Marina HQ, Lagos \d+ rooms/ })).toBeVisible();
    // A building named after its city isn't named twice.
    await expect(list.getByRole('button', { name: /^Ikoyi \d+ rooms/ })).toBeVisible();
    await dialog.getByRole('searchbox', { name: 'Find a room or building' }).fill('marina');
    const booth = list.getByRole('checkbox', { name: /^Focus booth 1/ });
    await expect(booth).toContainText(/Floor \d · 1 seat$/);
    await list.getByRole('checkbox', { name: /^Niger/ }).click();
    await expect(dialog).toContainText('1 chosen');
    await expect(list.getByRole('button', { name: /^Marina HQ, Lagos 1 of \d+ chosen/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: 'Let Niger · Marina HQ release again' })).toBeVisible();
    await page.getByRole('button', { name: 'Save room settings' }).click();
    await expect.poll(() => callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings').length).toBe(1);
    expect((callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings')[0]!.body as { release: { neverRelease: string[] } }).release.neverRelease).toHaveLength(1);
    expect(callsTo(mock.calls, 'GET', /\/v1\/admin\/resources\?.*category=meeting_space/).length).toBeLessThanOrEqual(3);
  });

  test('Room settings says when the rooms can’t be loaded, and Try again loads them', async ({ page, isMobile }) => {
    let failing = true;
    await open(page, '/resources?tab=features', { resources: 'bank' });
    // Registered after the mock, so it answers first; the rooms are asked for once Room settings opens.
    await page.route(/\/api\/v1\/admin\/resources\?.*category=meeting_space/, (route) =>
      failing ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } }) }) : route.fallback(),
    );
    await goTo(page, 'Room settings', isMobile);
    const card = page.getByRole('region', { name: 'Room release' });
    await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Choose rooms' })).toHaveCount(0);
    failing = false;
    await card.getByRole('button', { name: 'Try again' }).click();
    await expect(card.getByRole('button', { name: 'Choose rooms' })).toBeVisible();
  });

  test('deleting the only feature on the last page shows the page before it', async ({ page }) => {
    await open(page, '/resources?tab=features', { resources: 'bank' });
    // "s" finds 11 features by name or type: ten on page 1, Wireless screen sharing alone on page 2.
    await page.getByRole('searchbox', { name: 'Find a feature' }).fill('s');
    const pager = page.getByRole('navigation', { name: 'Pagination' });
    await pager.getByRole('button', { name: 'Next page' }).click();
    await expect(pager).toContainText('11–11 of 11');
    await page.getByRole('button', { name: 'Wireless screen sharing actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete Wireless screen sharing?' }).getByRole('button', { name: 'Delete feature' }).click();
    await expect(page.getByRole('list', { name: 'Features' }).getByRole('listitem')).toHaveCount(10);
    await expect(pager).toHaveCount(0);
  });

  test('above 8 features, the Features tab has search, sort, type filters with counts, Not used and pages of 10', async ({ page, isMobile }) => {
    await open(page, '/resources?tab=features', { resources: 'bank' });
    const rows = page.getByRole('list', { name: 'Features' }).getByRole('listitem');
    const filter = page.getByRole('radiogroup', { name: 'Show' });
    await expect(filter.getByRole('radio')).toHaveCount(5);
    for (const [name, count] of [['All', 26], ['Video conferencing', 7], ['Telephony', 4], ['Other', 15], ['Not used', 16]] as const) await expect(filter.getByRole('radio', { name: `${name} ${count}` })).toBeVisible();
    await expect(rows).toHaveCount(10);
    await expect(rows.first()).toContainText('Air conditioning');
    const pager = page.getByRole('navigation', { name: 'Pagination' });
    await expect(pager).toContainText('1–10 of 26');
    await expect(pager.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await pager.getByRole('button', { name: 'Next page' }).click();
    await expect(pager).toContainText('11–20 of 26');
    await filter.getByRole('radio', { name: /^Not used/ }).check();
    await expect(pager).toContainText('1–10 of 16');
    await expect(rows.first()).toContainText('Not used yet');

    await filter.getByRole('radio', { name: /^All/ }).check();
    await page.getByRole('radiogroup', { name: 'Sort' }).getByRole('radio', { name: 'Most used' }).check();
    await expect(rows.first()).toContainText('Air conditioning');
    await page.getByRole('radiogroup', { name: 'Sort' }).getByRole('radio', { name: 'Least used' }).check();
    // Ties A to Z: the unused features first, alphabetically.
    await expect(rows.first()).toContainText('Ceiling camera');

    await page.getByRole('searchbox', { name: 'Find a feature' }).fill('screen');
    await expect(rows).toHaveCount(3);
    await expect(pager).toHaveCount(0);
    await expect(filter.getByRole('radio', { name: 'All 26' })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Find a feature' }).fill('zzz');
    await expect(page.getByText('No features match “zzz”.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    await expect(rows).toHaveCount(10);
    await expect(page.getByRole('radiogroup', { name: 'Sort' }).getByRole('radio', { name: 'Least used' })).toBeChecked();
    await filter.getByRole('radio', { name: /^Telephony/ }).check();
    await page.getByRole('searchbox', { name: 'Find a feature' }).fill('camera');
    await expect(page.getByText('No features match “camera”.')).toBeVisible();
    if (isMobile) {
      await page.getByRole('button', { name: 'Clear search and filters' }).click();
      await expect(rows.first()).toContainText(/(Other|Video conferencing|Telephony) · /);
    }
  });
});
