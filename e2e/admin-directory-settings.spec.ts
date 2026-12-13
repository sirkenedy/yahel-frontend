import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import type { AdminConsoleMock, AdminConsoleOptions } from './support/admin-console';
import { groups, people, units } from './support/admin-console-fixtures';

const board: AdminConsoleOptions = { directorySettings: 'board' };
const open = (page: Page, path: string, options: AdminConsoleOptions = board) => openAdminConsole(page, `/directory-settings${path}`, options);
const callsTo = (mock: AdminConsoleMock, method: string, path: string | RegExp) => mock.calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const groupId = (name: string) => groups.find((one) => one.name === name)!._id;
const card = (page: Page) => page.locator('.ds-setting-card');
const saveBar = (page: Page) => page.getByRole('region', { name: 'Unsaved changes' });
const toast = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible();

/** "Applies to": the panel on a wide screen, the bottom sheet its button opens on a phone. */
async function appliesTo(page: Page, isMobile: boolean): Promise<Locator> {
  if (!isMobile) return page.getByRole('complementary', { name: 'Applies to' });
  await page.getByRole('button', { name: /^Applies to:/ }).click();
  return page.getByRole('dialog', { name: 'Applies to' });
}

/** Picks a unit in the tree, first opening the unit it is inside when that is folded (only the top level starts open). */
async function pickUnit(page: Page, isMobile: boolean, name: string, inside?: string) {
  const panel = await appliesTo(page, isMobile);
  const show = panel.getByRole('button', { name: `Show units inside ${inside}` });
  if (inside && (await show.isVisible())) await show.click();
  await panel.getByRole('radio', { name: new RegExp(`^${name}`) }).click();
}

async function pickTab(page: Page, isMobile: boolean, tab: 'Units' | 'Groups' | 'Users') {
  const panel = await appliesTo(page, isMobile);
  await panel.getByRole('radiogroup', { name: 'Applies to' }).getByRole('radio', { name: tab, exact: true }).click();
  return panel;
}

const heading = (page: Page) => card(page).getByRole('heading', { level: 2 });
const toggle = (page: Page, name: string) => page.getByRole('switch', { name, exact: true });
const radio = (scope: Page | Locator, name: string) => scope.getByRole('radio', { name: new RegExp(`^${name}`) });

test.describe('Admin console: Directory settings', () => {
  test('opens from the side menu, with each setting’s scope and where it stands', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/', board);
    if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
    const menu = page.getByRole('navigation', { name: 'Admin console' });
    const link = menu.getByRole('link', { name: 'Directory settings' });
    if (!(await link.isVisible())) await menu.getByRole('button', { name: /^Directory/ }).click();
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Directory settings' })).toBeVisible();
    const rows = page.getByRole('navigation', { name: 'Directory settings' }).getByRole('link');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Sharing Whole organisation');
    await expect(rows.nth(0)).toContainText('Contact sharing Off');
    await expect(rows.nth(0)).toContainText('Outside apps can see Directory and basic profile');
    await expect(rows.nth(1)).toContainText('People can change Name pronunciation, birthday and work location');
    await expect(rows.nth(1)).toContainText('Set differently in Guests, 1 group');
    await expect(rows.nth(2)).toContainText('Who people see Everyone in Northwind Studio');
    await expect(rows.nth(2)).toContainText('Set differently in Guests');
    await expect(rows.nth(3)).toContainText('Shown Groups and shared contacts');
    await rows.nth(2).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Visibility' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Directory settings' }).first()).toBeVisible();
  });

  test('Sharing: contact sharing reveals its choices; changes wait for Save, and Discard puts them back', async ({ page }) => {
    const mock = await open(page, '/sharing');
    const sharing = toggle(page, 'Share contacts inside Northwind Studio');
    await expect(sharing).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByRole('radiogroup', { name: 'Addresses people can see' })).toHaveCount(0);
    await sharing.click();
    await radio(page.getByRole('radiogroup', { name: 'Addresses people can see' }), 'Main address only').click();
    await expect(saveBar(page)).toContainText('2 unsaved changes');
    await saveBar(page).getByRole('button', { name: 'Discard' }).click();
    await expect(saveBar(page)).toHaveCount(0);
    await expect(sharing).toHaveAttribute('aria-checked', 'false');

    await sharing.click();
    await radio(page.getByRole('radiogroup', { name: 'What the Contacts directory lists' }), 'People and shared contacts').click();
    await radio(page.getByRole('radiogroup', { name: 'What outside apps can see' }), 'Their basic profile only').click();
    await expect(saveBar(page)).toContainText('3 unsaved changes');
    await saveBar(page).getByRole('button', { name: 'Save' }).click();
    await toast(page, 'Sharing saved. It takes effect within a few minutes.');
    await expect(saveBar(page)).toHaveCount(0);
    expect(callsTo(mock, 'PATCH', '/v1/admin/directory-settings/sharing').at(-1)?.body).toEqual({ contactSharing: true, contactsDirectory: 'people_and_shared_contacts', externalApps: 'basic_profile' });
  });

  test('Sharing: leaving with unsaved changes asks first', async ({ page }) => {
    await open(page, '/sharing');
    await toggle(page, 'Share contacts inside Northwind Studio').click();
    await page.getByRole('link', { name: 'Directory settings' }).first().click();
    const ask = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await expect(ask).toContainText('You changed how contacts are shared but didn’t save it.');
    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sharing' })).toBeVisible();
    await expect(saveBar(page)).toContainText('1 unsaved change');
    await page.getByRole('link', { name: 'Directory settings' }).first().click();
    await page.getByRole('alertdialog', { name: 'Discard unsaved changes?' }).getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Directory settings' })).toBeVisible();
  });

  test('Profile editing: a unit gets its own setting, its sub-unit follows it, and Use the parent’s setting names what changes', async ({ page, isMobile }) => {
    const mock = await open(page, '/profile-editing');
    await expect(heading(page)).toHaveText('Northwind Studio');
    await expect(card(page)).toContainText('Top level');
    await pickUnit(page, isMobile, 'Lagos office');
    await expect(heading(page)).toHaveText('Lagos office');
    await expect(card(page)).toContainText('Same as Northwind Studio');
    await expect(card(page)).toContainText('Follows Northwind Studio. Change anything and Lagos office gets its own setting.');

    await toggle(page, 'Let people change Other personal details').click();
    await expect(saveBar(page)).toContainText('1 unsaved change · Lagos office will get its own setting');
    await toggle(page, 'Let people change Other personal details').click();
    await expect(saveBar(page)).toHaveCount(0);
    await toggle(page, 'Let people change Other personal details').click();
    await saveBar(page).getByRole('button', { name: 'Save for Lagos office' }).click();
    await toast(page, 'Saved for Lagos office. Takes effect within a few minutes.');
    await expect(card(page)).toContainText('Different from Northwind Studio');
    await expect(card(page)).toContainText('Lagos office has its own setting. Units inside it follow it.');
    expect(callsTo(mock, 'PUT', `/v1/admin/directory-settings/profile-editing/units/${units.lagos._id}`).at(-1)?.body).toMatchObject({ value: { other: true, pron: true } });

    // Design team, inside Lagos office, follows Lagos office now.
    await pickUnit(page, isMobile, 'Design team', 'Lagos office');
    await expect(card(page)).toContainText('Same as Lagos office');
    // Picked from inside a unit opened by hand, it stays in view: Lagos office stays open.
    const tree = await appliesTo(page, isMobile);
    await expect(radio(tree, 'Design team')).toHaveAttribute('aria-checked', 'true');
    await expect(tree.getByRole('button', { name: 'Hide units inside Lagos office' })).toHaveAttribute('aria-expanded', 'true');
    if (isMobile) await page.keyboard.press('Escape');
    await toggle(page, 'Let people change Gender').click();
    await saveBar(page).getByRole('button', { name: 'Save for Design team' }).click();
    await toast(page, 'Saved for Design team. Takes effect within a few minutes.');
    // Different from its direct parent, and the button names the direct parent.
    await expect(card(page)).toContainText('Different from Lagos office');
    await card(page).getByRole('button', { name: 'Use Lagos office’s setting' }).click();
    const inherit = page.getByRole('alertdialog', { name: 'Use Lagos office’s setting for Design team?' });
    await expect(inherit).toContainText('Design team will follow Lagos office again. For people there, this changes:');
    await expect(inherit.getByRole('listitem')).toHaveText([/^Gender.*Can change.*Can’t change/]);
    await inherit.getByRole('button', { name: 'Use Lagos office’s setting' }).click();
    await toast(page, 'Design team follows Lagos office again.');
    await expect(card(page)).toContainText('Same as Lagos office');
    expect(callsTo(mock, 'DELETE', `/v1/admin/directory-settings/profile-editing/units/${units.design._id}`)).toHaveLength(1);
  });

  test('Profile editing: an own setting equal to its parent’s is still marked, and following again changes nothing', async ({ page, isMobile }) => {
    await open(page, `/profile-editing?unit=${units.lagos._id}`);
    await toggle(page, 'Let people change Gender').click();
    await toggle(page, 'Let people change Name').click();
    await toggle(page, 'Let people change Gender').click();
    await toggle(page, 'Let people change Name').click();
    await expect(saveBar(page)).toHaveCount(0);
    await toggle(page, 'Let people change Introduction').click();
    await saveBar(page).getByRole('button', { name: 'Save for Lagos office' }).click();
    await toast(page, /Saved for Lagos office/);
    await toggle(page, 'Let people change Introduction').click();
    await saveBar(page).getByRole('button', { name: 'Save', exact: true }).click();
    await expect(card(page)).toContainText('Different from Northwind Studio');
    const panel = await appliesTo(page, isMobile);
    await expect(panel.getByRole('radio', { name: 'Lagos office Different from the unit above' })).toBeVisible();
    if (isMobile) await panel.getByRole('button', { name: 'Close' }).click();
    await card(page).getByRole('button', { name: 'Use Northwind Studio’s setting' }).click();
    const inherit = page.getByRole('alertdialog', { name: 'Use Northwind Studio’s setting for Lagos office?' });
    await expect(inherit).toContainText('Lagos office will follow Northwind Studio again, and so will the units inside it.');
    await expect(inherit).toContainText('The settings are the same, so nothing changes for anyone.');
  });

  test('a unit search shows each match’s path', async ({ page, isMobile }) => {
    await open(page, '/profile-editing');
    const panel = await appliesTo(page, isMobile);
    await panel.getByRole('searchbox', { name: 'Search units' }).fill('des');
    const found = panel.getByRole('list', { name: 'Matching units' });
    await expect(found.getByRole('button')).toHaveText(['Design team Northwind Studio › Lagos office']);
    await panel.getByRole('searchbox', { name: 'Search units' }).fill('zz');
    await expect(panel.getByText('No units match.')).toBeVisible();
    await panel.getByRole('searchbox', { name: 'Search units' }).fill('design');
    await found.getByRole('button', { name: /^Design team/ }).click();
    await expect(heading(page)).toHaveText('Design team');
  });

  test('switching unit, tab or page with unsaved switches asks first', async ({ page, isMobile }) => {
    await open(page, `/profile-editing?unit=${units.lagos._id}`);
    await toggle(page, 'Let people change Birthday').click();
    await pickUnit(page, isMobile, 'Design team', 'Lagos office');
    const ask = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
    await expect(ask).toContainText('You changed some switches but didn’t save them.');
    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(heading(page)).toHaveText('Lagos office');
    await expect(saveBar(page)).toContainText('1 unsaved change');

    await pickTab(page, isMobile, 'Groups');
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(heading(page)).toHaveText('Lagos office');

    await page.getByRole('link', { name: 'Directory settings' }).first().click();
    await expect(ask).toBeVisible();
    await ask.getByRole('button', { name: 'Keep editing' }).click();

    await pickUnit(page, isMobile, 'Design team', 'Lagos office');
    await ask.getByRole('button', { name: 'Discard' }).click();
    await expect(heading(page)).toHaveText('Design team');
    await expect(saveBar(page)).toHaveCount(0);
  });

  test('groups: Make it one asks first; a security group is added not set yet, saved, reordered and removed', async ({ page, isMobile }) => {
    const mock = await open(page, '/profile-editing');
    let panel = await pickTab(page, isMobile, 'Groups');
    await panel.getByRole('searchbox', { name: 'Add a security group' }).fill('e');
    const found = panel.getByRole('list', { name: 'Matching groups' });
    await expect(found).toContainText('Not a security group. Make it one');
    await expect(found.getByRole('img', { name: 'Finance is already added' })).toBeVisible();
    await found.getByRole('listitem').filter({ hasText: 'Everyone' }).getByRole('button', { name: 'Make it one' }).click();
    const make = page.getByRole('alertdialog', { name: 'Make Everyone a security group?' });
    await expect(make).toContainText('Its members stay; outside members aren’t allowed in security groups. You can’t undo this.');
    await make.getByRole('button', { name: 'Make it a security group' }).click();
    await toast(page, 'Everyone is now a security group. You can add it.');
    expect(callsTo(mock, 'PATCH', `/v1/admin/groups/${groupId('Everyone')}`).at(-1)?.body).toEqual({ labels: ['mailing', 'security'] });
    if (isMobile && !(await panel.isVisible())) panel = await appliesTo(page, isMobile);
    await panel.getByRole('searchbox', { name: 'Add a security group' }).fill('des');
    await panel.getByRole('button', { name: 'Add Design' }).click();
    await toast(page, 'Design added at priority 2. Choose its setting and save.');
    await expect(heading(page)).toHaveText('Design');
    await expect(card(page)).toContainText('Priority 2 of 2');
    await expect(card(page)).toContainText('Not set yet');
    await expect(card(page)).toContainText('Starts from Northwind Studio’s setting.');
    await expect(saveBar(page)).toContainText('Not set yet · save to apply it to members');
    await toggle(page, 'Let people change Profile photo').click();
    await saveBar(page).getByRole('button', { name: 'Save', exact: true }).click();
    await toast(page, 'Saved for Design. Takes effect within a few minutes.');
    await expect(card(page)).not.toContainText('Not set yet');

    panel = await appliesTo(page, isMobile);
    const list = panel.getByRole('list', { name: 'Groups, highest priority first' });
    await expect(list.getByRole('listitem')).toHaveText([/Finance\s*Set/, /Design\s*Set/]);
    await list.getByRole('button', { name: /^Reorder Design, priority 2/ }).focus();
    await page.keyboard.press('ArrowUp');
    await toast(page, 'Design is now priority 1.');
    await expect(list.getByRole('listitem')).toHaveText([/Design/, /Finance/]);
    await expect(list.getByRole('button', { name: /^Reorder Design, priority 1/ })).toBeFocused();
    expect(callsTo(mock, 'PUT', '/v1/admin/directory-settings/profile-editing/groups/order').at(-1)?.body).toEqual({ groupIds: [groupId('Design'), groupId('Finance')] });

    await list.getByRole('button', { name: 'Remove Design' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Remove Design’s setting?' });
    await expect(remove).toContainText('Design comes off the priority list. Its 2 members get their unit’s setting again, or the next group they’re in. This changes:');
    await remove.getByRole('button', { name: 'Remove setting' }).click();
    await toast(page, 'Design removed. Its members get their unit’s setting, or their next group’s.');
    expect(callsTo(mock, 'DELETE', `/v1/admin/directory-settings/profile-editing/groups/${groupId('Design')}`)).toHaveLength(1);
  });

  test('groups reorder by dragging the handle', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Dragging with a finger is the same pointer events; the keyboard path covers phones.');
    const mock = await open(page, '/contents');
    const panel = await pickTab(page, isMobile, 'Groups');
    await panel.getByRole('searchbox', { name: 'Add a security group' }).fill('lagos');
    await panel.getByRole('button', { name: 'Add Lagos office' }).click();
    await toast(page, 'Lagos office added at priority 2. Choose its setting and save.');
    const handle = panel.getByRole('button', { name: /^Reorder Lagos office/ });
    const box = (await handle.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y - 30, { steps: 6 });
    await page.mouse.move(box.x + box.width / 2, box.y - 52, { steps: 6 });
    await page.mouse.up();
    await toast(page, 'Lagos office is now priority 1.');
    expect(callsTo(mock, 'PUT', '/v1/admin/directory-settings/contents/groups/order').at(-1)?.body).toEqual({ groupIds: [groupId('Lagos office'), groupId('Finance')] });
  });

  test('Directory contents: Guests are separate, and removing Finance’s setting says who it changes for', async ({ page, isMobile }) => {
    await open(page, '/contents');
    await expect(card(page)).toContainText('Guests aren’t covered by this. They have their own setting, and start with nothing shown.');
    await card(page).getByRole('button', { name: 'Open Guests' }).click();
    await expect(heading(page)).toHaveText('Guests');
    await expect(card(page)).toContainText('What guests can find in the directory. Nothing you set for Northwind Studio reaches them.');
    await expect(toggle(page, 'Show Groups')).toHaveAttribute('aria-checked', 'false');

    const panel = await pickTab(page, isMobile, 'Groups');
    await panel.getByRole('button', { name: 'Finance Set' }).click();
    await expect(card(page)).toContainText('Priority 1 of 1');
    await expect(card(page)).toContainText('Members get this, whatever their unit says.');
    await card(page).getByRole('button', { name: 'Remove setting' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Remove Finance’s setting?' });
    await expect(remove).toContainText('Finance comes off the priority list. Its 1 member gets their unit’s setting again, or the next group they’re in. This changes:');
    await expect(remove.getByRole('listitem')).toHaveText([/Shared contacts · 1 person.*Hidden.*Shown/]);
    await remove.getByRole('button', { name: 'Remove setting' }).click();
    await toast(page, 'Finance removed. Its members get their unit’s setting, or their next group’s.');
    await expect(page.getByText('No groups yet')).toBeVisible();
  });

  test('Users: look someone up and see why their setting applies', async ({ page, isMobile }) => {
    await open(page, '/profile-editing?tab=users');
    await expect(page.getByText('Look someone up')).toBeVisible();
    let panel = await appliesTo(page, isMobile);
    await panel.getByRole('searchbox', { name: 'Search for a user' }).fill('zzz');
    await expect(panel.getByText('No users match.')).toBeVisible();
    await panel.getByRole('searchbox', { name: 'Search for a user' }).fill('Kofi');
    await panel.getByRole('button', { name: /^Kofi Mensah/ }).click();
    await expect(heading(page)).toHaveText('Kofi Mensah');
    await expect(card(page)).toContainText('View only');
    await expect(card(page)).toContainText('From Northwind Studio');
    const why = page.getByRole('region', { name: 'Why this applies' });
    await expect(why.getByRole('listitem')).toHaveText([/1\s*Unit: Lagos office\s*No setting of its own\. It follows the unit above\./, /2\s*Northwind Studio\s*Applies\s*The nearest unit above them with a setting\./]);
    await expect(card(page).getByRole('switch')).toHaveCount(0);
    await expect(card(page)).toContainText('Can change');
    await expect(card(page)).toContainText('Can’t change');

    await page.goto(page.url().replace('/profile-editing', '/contents').replace(/user=[^&]+/, `user=${people.amara._id}`));
    await expect(heading(page)).toHaveText('Amara Okafor');
    await expect(card(page)).toContainText('From Finance');
    await expect(card(page)).toContainText('Priority 1, their highest group with a setting. Groups come before units.');
    await expect(card(page)).toContainText('Has a setting, but a group wins.');
    await card(page).getByRole('button', { name: 'Open Group: Finance' }).click();
    await expect(heading(page)).toHaveText('Finance');
    panel = await appliesTo(page, isMobile);
    await expect(panel.getByRole('list', { name: 'Groups, highest priority first' })).toBeVisible();
  });

  test('on tablet and phone, Applies to is a button that opens a sheet, and picking closes it', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 768, height: 1024 });
    await open(page, '/profile-editing');
    const change = page.getByRole('button', { name: /^Applies to:/ });
    await expect(change).toHaveText(/Northwind Studio\s*Unit\s*Change/);
    await change.click();
    const sheet = page.getByRole('dialog', { name: 'Applies to' });
    await sheet.getByRole('radiogroup', { name: 'Applies to' }).getByRole('radio', { name: 'Groups', exact: true }).click();
    await expect(sheet.getByRole('searchbox', { name: 'Add a security group' })).toBeVisible();
    await sheet.getByRole('radiogroup', { name: 'Applies to' }).getByRole('radio', { name: 'Units', exact: true }).click();
    await sheet.getByRole('radio', { name: /^Lagos office/ }).click();
    await expect(sheet).toHaveCount(0);
    await expect(change).toHaveText(/Lagos office\s*Unit\s*Change/);
    await expect(heading(page)).toHaveText('Lagos office');
  });

  test('on tablet and phone, Applies to stays at the top of the screen over the console’s bar as the page scrolls', async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 768, height: 600 });
    await open(page, '/profile-editing');
    const change = page.getByRole('button', { name: /^Applies to:/ });
    await expect(change).toBeVisible();
    await expect(toggle(page, 'Let people change Profile discovery')).toBeVisible();
    // Scrolled past where the button starts, so only sticking can keep it at the top.
    const start = await change.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 100);
    // At the top, and what is drawn there: the console's bar doesn't cover it.
    const shown = await change.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { top: box.top, onTop: el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)) };
    });
    expect(shown.top).toBeLessThan(24);
    expect(shown.onTop).toBe(true);
    await change.click();
    await expect(page.getByRole('dialog', { name: 'Applies to' })).toBeVisible();
  });

  test('the Guests unit shows the Units page’s tile in the tree, in the search and, on a phone, in Applies to', async ({ page, isMobile }) => {
    await open(page, `/profile-editing?unit=${units.guests._id}`);
    if (isMobile) await expect(page.getByRole('button', { name: /^Applies to:/ }).locator('.units-icon[data-kind="guest"]')).toBeVisible();
    const panel = await appliesTo(page, isMobile);
    await expect(radio(panel, 'Guests').locator('.units-icon[data-kind="guest"]')).toBeVisible();
    for (const name of ['Northwind Studio', 'Lagos office']) await expect(radio(panel, name).locator('.units-icon')).toHaveCount(0);
    await panel.getByRole('searchbox', { name: 'Search units' }).fill('gue');
    await expect(panel.getByRole('list', { name: 'Matching units' }).getByRole('button', { name: /^Guests/ }).locator('.units-icon[data-kind="guest"]')).toBeVisible();
  });

  test('a very long unit name wraps inside its buttons, its card and the dialog instead of running past them', async ({ page, isMobile }) => {
    const long = 'Pan-African Regional Operations and Customer Experience Centre of Excellence (Lagos)';
    const parent = { _id: '64f0000000000000000003a1', tenantId: units.root.tenantId, name: long, path: '/pan-african', parentId: units.root._id, isGuest: false, memberCount: 0 };
    const child = { _id: '64f0000000000000000003a2', tenantId: units.root.tenantId, name: 'Field desk', path: '/pan-african/field-desk', parentId: parent._id, isGuest: false, memberCount: 0 };
    await open(page, `/profile-editing?unit=${parent._id}`, { directorySettings: 'board', units: [...Object.values(units), parent, child] });
    /** The element's text stays inside it, and it stays inside `within` (the screen if not given). */
    const fits = async (locator: Locator, within?: Locator) =>
      locator.evaluate((el, outer) => {
        const box = el.getBoundingClientRect();
        const frame = outer ? outer.getBoundingClientRect() : { left: 0, right: window.innerWidth };
        return el.scrollWidth <= el.clientWidth + 1 && box.left >= frame.left - 1 && box.right <= frame.right + 1;
      }, within ? await within.elementHandle() : null);

    await expect(heading(page)).toHaveText(long);
    expect(await fits(heading(page), card(page))).toBe(true);
    await toggle(page, 'Let people change Gender').click();
    const save = saveBar(page).getByRole('button', { name: `Save for ${long}` });
    expect(await fits(save, saveBar(page))).toBe(true);
    await save.click();
    await toast(page, `Saved for ${long}. Takes effect within a few minutes.`);

    await pickUnit(page, isMobile, 'Field desk', long);
    await toggle(page, 'Let people change Introduction').click();
    await saveBar(page).getByRole('button', { name: 'Save for Field desk' }).click();
    await toast(page, 'Saved for Field desk. Takes effect within a few minutes.');
    const useParent = card(page).getByRole('button', { name: `Use ${long}’s setting` });
    expect(await fits(useParent, card(page))).toBe(true);
    await useParent.click();
    const inherit = page.getByRole('alertdialog', { name: `Use ${long}’s setting for Field desk?` });
    const confirm = inherit.getByRole('button', { name: `Use ${long}’s setting` });
    await expect(confirm).toBeEnabled();
    expect(await fits(confirm, inherit)).toBe(true);
    expect(await fits(inherit.getByRole('heading'), inherit)).toBe(true);
    await confirm.click();
    await toast(page, `Field desk follows ${long} again.`);
  });

  test('Visibility: No one waits for Save; Turn it on asks first and applies at once', async ({ page, isMobile }) => {
    const mock = await open(page, '/visibility');
    await expect(card(page)).toContainText('Contact sharing is off');
    await card(page).getByRole('button', { name: 'Turn it on' }).click();
    const turnOn = page.getByRole('alertdialog', { name: 'Turn on contact sharing for Northwind Studio?' });
    await expect(turnOn).toContainText('People will be able to find each other in the directory.');
    await turnOn.getByRole('button', { name: 'Turn it on' }).click();
    await toast(page, 'Contact sharing is on for Northwind Studio.');
    await expect(card(page)).not.toContainText('Contact sharing is off');
    expect(callsTo(mock, 'PATCH', '/v1/admin/directory-settings/sharing').at(-1)?.body).toEqual({ contactSharing: true });

    await pickUnit(page, isMobile, 'Guests');
    await expect(card(page)).toContainText('Guests start with their own setting: they can’t find anyone until you choose otherwise.');
    await pickUnit(page, isMobile, 'Lagos office');
    await radio(card(page), 'No one').click();
    await expect(saveBar(page)).toContainText('1 unsaved change · Lagos office will get its own setting');
    await saveBar(page).getByRole('button', { name: 'Save for Lagos office' }).click();
    await toast(page, 'Saved for Lagos office. Takes effect within a few minutes.');
    expect(callsTo(mock, 'PUT', `/v1/admin/directory-settings/visibility/units/${units.lagos._id}`).at(-1)?.body).toEqual({ value: { mode: 'none', directory: null } });
    await card(page).getByRole('button', { name: 'Use Northwind Studio’s setting' }).click();
    const inherit = page.getByRole('alertdialog', { name: 'Use Northwind Studio’s setting for Lagos office?' });
    await expect(inherit.getByRole('listitem')).toHaveText([/Who they can find.*No one.*Everyone in Northwind Studio/]);
  });

  test('Visibility: a custom directory is searched, created in place with its checks, chosen and saved', async ({ page, isMobile }) => {
    const mock = await open(page, `/visibility?unit=${units.design._id}`);
    await radio(card(page), 'Only people in a custom directory').click();
    const list = card(page).getByRole('listbox', { name: 'Directories' });
    await expect(list.getByRole('option')).toHaveCount(7);
    await expect(card(page).getByRole('searchbox', { name: 'Search directories' })).toHaveAttribute('placeholder', 'Search 7 directories');
    await expect(saveBar(page)).toHaveCount(0);
    await card(page).getByRole('searchbox', { name: 'Search directories' }).fill('finance');
    await expect(list.getByRole('option')).toHaveText([/^Back office/, /^Finance team/, /^Leadership/, /^Studio leads/]);
    await card(page).getByRole('searchbox', { name: 'Search directories' }).fill('Design leads');
    await expect(card(page)).toContainText('No directory matches “Design leads”.');
    await card(page).getByRole('button', { name: 'Create “Design leads”' }).click();
    const name = card(page).getByRole('textbox', { name: 'Name' });
    await expect(name).toHaveValue('Design leads');
    await name.fill('');
    await card(page).getByRole('button', { name: 'Create directory' }).click();
    await expect(card(page).getByRole('alert')).toHaveText('Give the directory a name.');
    await name.fill('leadership');
    await card(page).getByRole('button', { name: 'Create directory' }).click();
    await expect(card(page).getByRole('alert')).toHaveText('Add at least one group.');
    const groupsField = card(page).getByRole('searchbox', { name: 'Groups people can find' });
    await groupsField.fill('every');
    await expect(card(page).getByText('No groups match.')).toBeVisible();
    await groupsField.fill('fin');
    await card(page).getByRole('button', { name: /^Add Finance/ }).click();
    await card(page).getByRole('button', { name: 'Create directory' }).click();
    await expect(card(page).getByRole('alert')).toHaveText('A directory with that name already exists.');
    await name.fill('Design leads');
    await groupsField.fill('des');
    await card(page).getByRole('button', { name: /^Add Design/ }).click();
    await card(page).getByRole('button', { name: 'Create directory' }).click();
    await toast(page, 'Design leads created and chosen. Save to apply it.');
    expect(callsTo(mock, 'POST', '/v1/admin/directory-settings/custom-directories').at(-1)?.body).toEqual({ name: 'Design leads', groupIds: [groupId('Finance'), groupId('Design')] });
    await expect(card(page).getByRole('button', { name: /^Directory Design leads/ })).toBeVisible();
    await saveBar(page).getByRole('button', { name: 'Save for Design team' }).click();
    await toast(page, 'Saved for Design team. Takes effect within a few minutes.');
    await expect(card(page)).toContainText('Used by Design team');
    await expect(card(page)).toContainText('Different from Lagos office');
    if (isMobile) await expect(page.getByRole('button', { name: /^Applies to:/ })).toContainText('Design team');
  });

  test('Visibility: editing a directory units use warns, and one in use can’t be deleted', async ({ page }) => {
    const mock = await open(page, `/visibility?unit=${units.lagos._id}`);
    await radio(card(page), 'Only people in a custom directory').click();
    await card(page).getByRole('option', { name: /^Back office/ }).click();
    await saveBar(page).getByRole('button', { name: 'Save for Lagos office' }).click();
    await toast(page, /Saved for Lagos office/);
    // On a phone the message sits over the bottom of the screen, where Edit directory is: close it.
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await card(page).getByRole('button', { name: 'Edit directory' }).click();
    await expect(card(page).getByRole('note').filter({ hasText: 'Used by' })).toHaveText('Used by Lagos office; this changes it for them too.');
    await card(page).getByRole('textbox', { name: 'Name' }).fill('Back office team');
    await card(page).getByRole('button', { name: 'Save directory' }).click();
    await toast(page, 'Back office team updated.');
    expect(callsTo(mock, 'PATCH', /\/custom-directories\//).at(-1)?.body).toMatchObject({ name: 'Back office team' });

    await card(page).getByRole('button', { name: 'Delete Back office team' }).click();
    const blocked = page.getByRole('alertdialog', { name: 'Can’t delete Back office team yet' });
    await expect(blocked).toContainText('Lagos office uses it. Choose another setting for it first, then delete it.');
    await blocked.getByRole('button', { name: 'Close' }).last().click();

    // A directory no unit uses can go.
    await card(page).getByRole('button', { name: /^Directory Back office team/ }).click();
    await card(page).getByRole('option', { name: /^Leadership/ }).click();
    await card(page).getByRole('button', { name: 'Delete Leadership' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Delete Leadership?' });
    await expect(remove).toContainText('No unit uses it, so nobody’s directory changes.');
    await remove.getByRole('button', { name: 'Delete' }).click();
    await toast(page, 'Leadership deleted.');
    await expect(card(page)).toContainText('Choose a directory, or create one, to save this setting.');
    await expect(saveBar(page)).toHaveCount(0);
  });

  test('Visibility: with no directories the form opens at once', async ({ page }) => {
    await open(page, `/visibility?unit=${units.design._id}`, { directorySettings: 'empty' });
    await radio(card(page), 'Only people in a custom directory').click();
    await expect(card(page).getByRole('heading', { name: 'New directory' })).toBeVisible();
    await card(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(card(page)).toContainText('Choose a directory, or create one, to save this setting.');
  });

  test('Visibility: at 100 directories a new one is refused', async ({ page }) => {
    await open(page, `/visibility?unit=${units.design._id}`, { directorySettings: 'bank' });
    await radio(card(page), 'Only people in a custom directory').click();
    await expect(card(page).getByRole('searchbox', { name: 'Search directories' })).toHaveAttribute('placeholder', 'Search 100 directories');
    await card(page).getByRole('button', { name: 'Create new directory' }).click();
    await card(page).getByRole('textbox', { name: 'Name' }).fill('One too many');
    await card(page).getByRole('searchbox', { name: 'Groups people can find' }).fill('legal');
    await card(page).getByRole('button', { name: /^Add Legal/ }).click();
    await card(page).getByRole('button', { name: 'Create directory' }).click();
    await expect(card(page).getByRole('alert')).toHaveText('You have 100 directories, the most an organisation can have. Delete one you don’t use first.');
  });

  test('a long organisation: the tree starts with the top level open, opens the way to a picked unit, and search finds any unit', async ({ page, isMobile }) => {
    await open(page, '/profile-editing', { directorySettings: 'bank' });
    let panel = await appliesTo(page, isMobile);
    const tree = panel.getByRole('radiogroup', { name: 'Organisational units' });
    const top = ['Northwind Studio', 'Guests', 'Lagos office', 'Abuja office', 'Accra office', 'Nairobi office', 'London office'];
    await expect(tree.getByRole('radio')).toHaveCount(top.length);
    for (const name of top) await expect(radio(tree, name)).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Show units inside Lagos office' })).toHaveAttribute('aria-expanded', 'false');
    await panel.getByRole('button', { name: 'Show units inside Lagos office' }).click();
    for (const name of ['Design team', 'Engineering', 'Sales']) await expect(radio(tree, name)).toBeVisible();
    await expect(radio(tree, 'Frontend')).toHaveCount(0);
    await expect(radio(tree, 'Brand')).toHaveCount(0);
    await panel.getByRole('searchbox', { name: 'Search units' }).fill('front');
    await expect(panel.getByRole('list', { name: 'Matching units' }).getByRole('button')).toHaveText(['Frontend Northwind Studio › Lagos office › Engineering']);
    await panel.getByRole('list', { name: 'Matching units' }).getByRole('button', { name: /^Frontend/ }).click();
    await expect(heading(page)).toHaveText('Frontend');

    // Opened at a deep unit (a link, a reload), the way down to it is open and the rest stays folded.
    await page.reload();
    panel = await appliesTo(page, isMobile);
    await expect(radio(panel, 'Frontend')).toHaveAttribute('aria-checked', 'true');
    await expect(panel.getByRole('button', { name: 'Hide units inside Engineering' })).toHaveAttribute('aria-expanded', 'true');
    await expect(radio(panel, 'Brand')).toHaveCount(0);
    await expect(radio(panel, 'Policy')).toHaveCount(0);
  });

  test('the Guests unit always keeps its own setting: no Use the parent’s setting on any page', async ({ page }) => {
    for (const path of ['/profile-editing', '/visibility', '/contents']) {
      const mock = await open(page, `${path}?unit=${units.guests._id}`);
      await expect(heading(page)).toHaveText('Guests');
      await expect(card(page)).toContainText('Different from Northwind Studio');
      await expect(card(page).getByRole('button', { name: /^Use .* setting$/ })).toHaveCount(0);
      expect(callsTo(mock, 'GET', /inherit-preview/)).toHaveLength(0);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
    await expect(card(page)).toContainText('What guests can find in the directory. Nothing you set for Northwind Studio reaches them.');
  });

  test('a guest’s lookup stops at the Guests unit and never reaches the organisation', async ({ page }) => {
    await open(page, `/profile-editing?tab=users&user=${people.chidi._id}`);
    await expect(heading(page)).toHaveText('Chidi Eze');
    await expect(card(page)).toContainText('From Guests');
    const why = page.getByRole('region', { name: 'Why this applies' });
    await expect(why.getByRole('listitem')).toHaveText([/1\s*Unit: Guests\s*Applies\s*Their own unit has its own setting\./]);
    await expect(why).not.toContainText('Northwind Studio');
  });
});

