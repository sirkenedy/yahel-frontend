import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { adminConsoleUrl, mockAdminConsole, openAdminConsole } from './support/admin-console';
import type { AdminConsoleOptions } from './support/admin-console';
import { boardIds } from './support/admin-resources';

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
    await expect(preview).toContainText('lagoon.los-hq@resource.northwind.example');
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
    await expect(page.getByRole('textbox', { name: 'Capacity' })).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Delivery van');
    await page.getByRole('button', { name: /^Building:/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose a building' });
    await picker.getByRole('searchbox', { name: 'Find a building' }).fill('trans');
    await picker.getByRole('radio', { name: /Trans Amadi/ }).click();
    await expect(page.getByRole('button', { name: /^Building: Trans Amadi/ })).toBeVisible();
    await page.getByRole('button', { name: 'Add resource' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Delivery van' })).toBeVisible();
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources').at(-1)?.body).not.toHaveProperty('capacity');
  });

  test('a resource’s page: details, edit, features, who can book and the longest booking', async ({ page }) => {
    const mock = await open(page, `/resources/${boardIds.lagoon}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Lagoon' })).toBeVisible();
    await expect(page.getByText('lagoon.los-hq@resource.northwind.example')).toBeVisible();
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
    await who.getByRole('radio', { name: /^Only certain groups or units/ }).click();
    await expect(who.getByRole('radio', { name: /^Only certain groups or units/ })).toBeChecked();
    await expect(who.getByText('Pick at least one group or unit, or no one can book it.')).toBeVisible();
    await who.getByRole('button', { name: 'Design Group' }).click();
    await expect(who.getByText('Pick at least one group or unit')).toHaveCount(0);
    expect(callsTo(mock.calls, 'PUT', `/v1/admin/resources/${boardIds.lagoon}/booking-rules`).at(-1)?.body).toMatchObject({ access: 'selected', groups: ['64f000000000000000000703'] });

    await expect(who.getByRole('radio', { name: 'All day' })).toBeDisabled();
    await who.getByRole('radio', { name: '1 hour' }).click();
    await expect(who.getByRole('radio', { name: '1 hour' })).toBeChecked();
    await expect.poll(() => callsTo(mock.calls, 'PUT', `/v1/admin/resources/${boardIds.lagoon}/booking-rules`).at(-1)?.body).toMatchObject({ maxDuration: '1h' });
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
    expect(callsTo(mock.calls, 'POST', `/v1/admin/resources/${boardIds.lagoon}/external-bookers`).at(-1)?.body).toEqual({ values: ['partner.example', 'ada@outside.example'] });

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
    expect(callsTo(mock.calls, 'DELETE', `/v1/admin/resources/${boardIds.lagoon}/external-bookers`).at(-1)?.body).toEqual({ values: ['mabi.example', 'partner.example'] });

    await page.getByRole('button', { name: 'Delete resource' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete Lagoon?' });
    await expect(confirm).toContainText('Meetings that booked it lose the room.');
    await confirm.getByRole('button', { name: 'Delete resource' }).click();
    await expect(page).toHaveURL(/\/resources$/);
    await expect(row(page, 'Lagoon')).toHaveCount(0);
  });

  test('uploads a list of resources: checks every row first, then adds and updates', async ({ page }) => {
    const mock = await open(page, '/resources?open=upload-resources');
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    await dialog.getByLabel('CSV file').setInputFiles({
      name: 'rooms-lagos.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('name,kind,building,floor,capacity,features\nLagoon,room,Lagos HQ,Floor 2,10,\nCreek,room,Lagos HQ,Floor 2,6,TV screen\nMezzanine room,room,Lagos HQ,4,8,\n'),
    });
    const rows = dialog.getByRole('list', { name: 'Rows in the file' });
    await expect(rows.getByRole('listitem')).toHaveCount(3);
    await expect(rows.getByRole('listitem').nth(0)).toContainText('capacity 8 → 10');
    await expect(rows.getByRole('listitem').nth(2)).toContainText('Lagos HQ has no floor called 4.');
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import').at(-1)?.body).toMatchObject({ dryRun: true });
    await dialog.getByRole('button', { name: 'Add 1 and update 1' }).click();
    await expect(dialog).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import').at(-1)?.body).toMatchObject({ dryRun: false });
    await expect(row(page, 'Creek')).toBeVisible();
  });

  test('a file the client can’t read is named before anything is sent', async ({ page }) => {
    const mock = await open(page, '/resources?open=upload-resources');
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    await dialog.getByLabel('CSV file').setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('name,kind,building,floor\nVan,car,Lagos HQ,G\n') });
    await expect(dialog).toContainText('Row 1: “car” isn’t a kind. Use room or equipment.');
    expect(callsTo(mock.calls, 'POST', '/v1/admin/resources/import')).toHaveLength(0);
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
    await dialog.getByLabel('CSV file').setInputFiles({
      name: 'buildings.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('name,ID,country,state,city,street,postal code,floors\nWuse 2,ABV-WS2,NG,FC,Abuja,,,G; 1; 2\nLagos HQ,LOS-HQ,NG,LA,Lekki,,,G; 1; 2; Floor 3\nKumasi office,,GH,,Kumasi,,,G\n'),
    });
    await expect(dialog).toContainText('1 new building, 1 update, 1 row to fix');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toContainText('adds Floor 3');
    await expect(dialog.getByRole('list', { name: 'Rows in the file' })).toContainText('Ghana needs a region, like Ashanti.');
    await dialog.getByRole('button', { name: 'Add 1 and update 1' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Wuse 2');
  });

  test('until the backend serves them, uploading and downloading a list of buildings say they aren’t available yet', async ({ page, isMobile }) => {
    const mock = await open(page, '/resources?tab=buildings', { buildingLists: 'missing' });
    await expect(page.getByRole('list', { name: 'Buildings' })).toContainText('Lagos HQ');
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Download all' }).click();
    await expect(page.getByText('Downloading your buildings isn’t available yet. It’s on its way.')).toBeVisible();
    if (!isMobile) {
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitem', { name: 'Upload a list' }).click();
    } else {
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await page.getByRole('dialog', { name: 'What do you want to add?' }).getByRole('button', { name: 'Upload buildings' }).click();
    }
    const dialog = page.getByRole('dialog', { name: 'Upload a list of buildings' });
    const blank = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Blank template' }).click();
    expect((await blank).suggestedFilename()).toBe('buildings-template.csv');
    await dialog.getByRole('button', { name: 'Your buildings' }).click();
    await expect(dialog.getByText('Downloading your buildings isn’t available yet. The blank template is ready now.')).toBeVisible();
    await dialog.getByLabel('CSV file').setInputFiles({ name: 'buildings.csv', mimeType: 'text/csv', buffer: Buffer.from('name,ID,country,state,city,street,postal code,floors\nWuse 2,ABV-WS2,NG,FC,Abuja,,,G; 1\n') });
    await expect(dialog.getByText('Uploading a list of buildings isn’t available yet. Add buildings one at a time with Add a building for now.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /^Add \d/ })).toHaveCount(0);
    expect(callsTo(mock.calls, 'POST', '/v1/admin/buildings/import')).toHaveLength(1);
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
    await page.getByRole('radio', { name: /^No one until you choose/ }).check();
    await page.getByRole('button', { name: 'Save room settings' }).click();
    await expect(page.getByText('Room settings saved.', { exact: false })).toBeVisible();
    expect(callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings').at(-1)?.body).toEqual({ release: { enabled: true, noCheckInAfterMinutes: 15, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [] }, newResourceAccess: 'no_one' });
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

  test('the ⋯ menu downloads every resource, and the upload offers the blank template', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'More actions' }).click();
    const all = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Download all' }).click();
    const file = await all;
    expect(file.suggestedFilename()).toBe('resources.csv');
    expect(await (await file.createReadStream()).toArray().then((parts) => Buffer.concat(parts).toString())).toContain('Lagoon,room,Lagos HQ,Floor 2,8');

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Upload a list' }).click();
    const dialog = page.getByRole('dialog', { name: 'Upload a list of resources' });
    const blank = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Blank template' }).click();
    expect((await blank).suggestedFilename()).toBe('resources-template.csv');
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
    await page.getByRole('radiogroup', { name: 'Longest booking' }).getByRole('radio', { name: '1 hour' }).check();
    await page.getByRole('radiogroup', { name: 'How far ahead people can book' }).getByRole('radio', { name: '1 year' }).check();
    await page.getByRole('button', { name: 'Choose rooms' }).click();
    await page.getByRole('group', { name: 'Rooms that never release' }).getByRole('button', { name: /^Harmattan/ }).click();
    await expect(page.getByRole('button', { name: 'Let Harmattan release again' })).toBeVisible();
    await page.getByRole('button', { name: 'Save room settings' }).click();
    await expect.poll(() => callsTo(mock.calls, 'PATCH', '/v1/admin/room-settings').at(-1)?.body).toEqual({ release: { enabled: true, noCheckInAfterMinutes: 10, releaseDeclinedRecurring: true, emailOrganiser: true, neverRelease: [boardIds.harmattan] }, limits: { maxDuration: '1h', horizon: '1y' } });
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
    await page.route(`**/api/v1/admin/resources/${boardIds.lagoon}/booking-rules`, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL', message: 'x' } }) }));
    await page.goto(`${adminConsoleUrl}/u/${mock.slot}/resources`);
    await expect(page.getByText('This couldn’t be loaded. Check your connection and try again.')).toBeVisible();
    failing = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(resources(page).getByRole('listitem')).toHaveCount(5);

    await page.goto(`${adminConsoleUrl}/u/${mock.slot}/resources/${boardIds.lagoon}`);
    const who = page.getByRole('region', { name: 'Who can book it' });
    await who.getByRole('radio', { name: /^Only certain groups or units/ }).click();
    await expect(page.getByText('Something went wrong on our side. Try again.')).toBeVisible();
    await expect(who.getByRole('radio', { name: /^Everyone in Northwind Studio/ })).toBeChecked();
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
