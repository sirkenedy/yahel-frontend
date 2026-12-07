import type { Page } from '@playwright/test';
import type { WorkspaceMemberDetails, WorkspaceUnit } from '../packages/api-client/src/types';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { describedUnits, northwind, people, units } from './support/admin-console-fixtures';

const list = (page: Page) => page.getByRole('list', { name: 'Organisational units' });
const row = (page: Page, name: string) => list(page).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
const callsTo = (calls: { method: string; path: string }[], method: string, path: string | RegExp) => calls.filter((call) => call.method === method && (typeof path === 'string' ? call.path === path : path.test(call.path)));
const open = (page: Page, options: Parameters<typeof openAdminConsole>[2] = {}) => openAdminConsole(page, '/units', { units: describedUnits, ...options });

/** Opens a unit's ⋯ menu and picks one of its actions. */
async function act(page: Page, unit: string, action: string) {
  await row(page, unit).getByRole('button', { name: `${unit} actions` }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${action}`) }).click();
}

const media: WorkspaceUnit = { _id: '64f000000000000000000304', tenantId: northwind.tenantId, name: 'Media unit', description: 'Photos and social media', path: '/lagos/design/media', parentId: units.design._id, isGuest: false, memberCount: 0 };

test.describe('Admin console: Organisational units', () => {
  test('opens from the side menu', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/');
    if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
    const menu = page.getByRole('navigation', { name: 'Admin console' });
    const link = menu.getByRole('link', { name: 'Organisational units' });
    if (!(await link.isVisible())) await menu.getByRole('button', { name: /^Directory/ }).click();
    await link.click();

    await expect(page).toHaveURL(/\/units$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Organisational units' })).toBeVisible();
    await expect(page.getByText('4 units · 6 people')).toBeVisible();
  });

  test('shows the tree: the top level and Guests tagged, counts with and without sub-units, and Guests managed by Yahel', async ({ page, isMobile }) => {
    await open(page);

    await expect(list(page).getByRole('listitem')).toHaveCount(4);
    await expect(row(page, northwind.name)).toContainText('Top level');
    await expect(row(page, 'Guests')).toContainText('For guests');
    await expect(row(page, 'Guests').getByRole('button', { name: 'Guests actions' })).toHaveCount(0);
    if (isMobile) {
      await expect(row(page, 'Lagos office')).toContainText('2 people · 1 sub-unit');
    } else {
      await expect(row(page, 'Lagos office').getByRole('button', { name: '2 people in Lagos office. Show them' })).toBeVisible();
      await expect(row(page, 'Lagos office')).toContainText('4 including sub-units');
      await expect(row(page, northwind.name)).toContainText('6 including sub-units');
      await expect(row(page, 'Design team')).toContainText('Product and brand designers');
    }
  });

  test('searches by name or description, and collapses and expands the tree', async ({ page }) => {
    await open(page);

    await page.getByRole('searchbox', { name: 'Search units' }).fill('brand');
    await expect(page.getByRole('status').filter({ hasText: '1 unit matches “brand”' })).toBeVisible();
    await expect(row(page, 'Design team')).toContainText('In Northwind Studio › Lagos office');
    await page.getByRole('searchbox', { name: 'Search units' }).fill('zzz');
    await expect(page.getByText('No units match “zzz”.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).first().click();

    await page.getByRole('button', { name: 'Collapse all' }).click();
    await expect(row(page, 'Design team')).toHaveCount(0);
    await page.getByRole('button', { name: 'Expand all' }).click();
    await expect(row(page, 'Design team')).toHaveCount(1);
    await page.getByRole('button', { name: 'Collapse Lagos office' }).click();
    await expect(row(page, 'Design team')).toHaveCount(0);
  });

  test('creates a unit inside the one chosen, with Guests off as a parent and the limits kept', async ({ page }) => {
    const api = await open(page);

    await page.getByRole('button', { name: 'Create unit' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create an organisational unit' });
    const name = dialog.getByRole('textbox', { name: 'Name' });
    await name.fill('x'.repeat(70));
    await expect(name).toHaveValue('x'.repeat(60));
    await expect(dialog.getByText('60/60')).toBeVisible();
    await name.fill('Design team');
    await dialog.getByRole('button', { name: 'Change where the unit goes' }).click();

    const picker = page.getByRole('dialog', { name: 'Choose where it goes' });
    await expect(picker.getByRole('radio', { name: /^Guests/ })).toBeDisabled();
    await expect(picker.getByRole('radio', { name: /^Guests/ })).toContainText('Guests can’t have sub-units');
    await picker.getByRole('radio', { name: /^Lagos office/ }).click();
    await picker.getByRole('button', { name: 'Put it here' }).click();

    await expect(dialog.getByRole('group', { name: 'Inside' })).toContainText('Lagos office');
    await dialog.getByRole('button', { name: 'Create unit' }).click();
    await expect(dialog.getByText('There’s already a unit called “Design team” in Lagos office. Pick a different name.')).toBeVisible();
    expect(callsTo(api.calls, 'POST', '/v1/admin/organizational-units')).toHaveLength(0);

    await name.fill('Brand studio');
    await dialog.getByRole('textbox', { name: /^Description/ }).fill('Brand and campaigns');
    await dialog.getByRole('button', { name: 'Create unit' }).click();
    await expect(page.getByText('Brand studio created in Northwind Studio › Lagos office. Move people into it from Users.')).toBeVisible();
    expect(callsTo(api.calls, 'POST', '/v1/admin/organizational-units').map((call) => call.body)).toEqual([{ name: 'Brand studio', description: 'Brand and campaigns', parentId: units.lagos._id }]);
    await expect(row(page, 'Brand studio')).toContainText('New');
  });

  test('says what the server refuses when a unit is put under Guests', async ({ page }) => {
    await open(page);
    // A second tab could have changed the tree; the server still refuses Guests as a parent.
    await page.route('**/api/v1/admin/organizational-units', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'OU_GUEST_NO_CHILDREN', message: 'x' }, meta: { requestId: 'r' } }) }) : route.fallback(),
    );
    await page.getByRole('button', { name: 'Create unit' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create an organisational unit' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Partners');
    await dialog.getByRole('button', { name: 'Create unit' }).click();
    await expect(dialog.getByText('Guests can’t have sub-units. Pick another unit.')).toBeVisible();
  });

  test('edits a unit’s details, sending only what changed', async ({ page }) => {
    const api = await open(page);

    await act(page, 'Design team', 'Edit details');
    const dialog = page.getByRole('dialog', { name: 'Edit Design team' });
    await expect(dialog.getByText('Its people, sub-units and settings stay the same.')).toBeVisible();
    await dialog.getByRole('textbox', { name: /^Description/ }).fill('Brand designers');
    await dialog.getByRole('button', { name: 'Save' }).click();

    await expect(page.getByText('Saved. Design team keeps its people and settings.')).toBeVisible();
    expect(callsTo(api.calls, 'PATCH', `/v1/admin/organizational-units/${units.design._id}`).map((call) => call.body)).toEqual([{ description: 'Brand designers' }]);
    await expect(row(page, 'Design team')).toContainText('Brand designers');
  });

  test('moves a unit after checking what changes, never into Guests, itself, a unit inside it or where it is', async ({ page, isMobile }) => {
    const api = await open(page, { units: [...describedUnits, media] });

    await act(page, 'Design team', 'Move');
    const dialog = page.getByRole('dialog', { name: 'Move Design team' });
    await expect(dialog.getByText('Now in')).toContainText('Northwind Studio › Lagos office');
    await expect(dialog.getByRole('radio', { name: /^Guests/ })).toBeDisabled();
    await expect(dialog.getByRole('radio', { name: /^Lagos office/ })).toContainText('It’s here now');
    await expect(dialog.getByRole('radio', { name: /^Design team/ })).toContainText('The unit you’re moving');
    await expect(dialog.getByRole('radio', { name: /^Media unit/ })).toContainText('Inside the unit you’re moving');
    await expect(dialog.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await dialog.getByRole('radio', { name: /^Northwind Studio/ }).click();
    await dialog.getByRole('button', { name: 'Continue' }).click();

    const review = page.getByRole('dialog', { name: 'Move Design team to Northwind Studio?' });
    await expect(review).toContainText('2 people move with it, along with 1 sub-unit.');
    await expect(review).toContainText('it follows Northwind Studio’s settings instead of Lagos office’s');
    await expect(review).toContainText('Changes can take up to 24 hours to reach everyone.');
    await review.getByRole('button', { name: 'Move unit' }).click();

    await expect(page.getByText('Design team moved to Northwind Studio. Changes can take up to 24 hours to reach everyone.')).toBeVisible();
    expect(callsTo(api.calls, 'PATCH', `/v1/admin/organizational-units/${units.design._id}/move`).map((call) => call.body)).toEqual([{ parentId: units.root._id }]);
    await expect(row(page, 'Design team')).toContainText('Moved');
    if (!isMobile) await expect(row(page, 'Lagos office')).not.toContainText('including sub-units');
  });

  test('keeps the top level from being moved or deleted, and offers no actions on Guests', async ({ page }) => {
    await open(page);

    await row(page, northwind.name).getByRole('button', { name: `${northwind.name} actions` }).click();
    await expect(page.getByRole('menuitem', { name: /^Add a sub-unit/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /^Move/ })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: /^Delete/ })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: /^Edit details/ })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(row(page, 'Guests').getByRole('button')).toHaveCount(0);
  });

  test('deletes an empty unit once confirmed', async ({ page }) => {
    const api = await open(page, { units: [...describedUnits, media] });

    await act(page, 'Media unit', 'Delete');
    const dialog = page.getByRole('alertdialog', { name: 'Delete Media unit?' });
    await expect(dialog).toContainText('Media unit is empty, so no one is affected. You can’t undo this.');
    await dialog.getByRole('button', { name: 'Delete unit' }).click();

    await expect(page.getByText('Media unit deleted.')).toBeVisible();
    expect(callsTo(api.calls, 'DELETE', `/v1/admin/organizational-units/${media._id}`)).toHaveLength(1);
    await expect(row(page, 'Media unit')).toHaveCount(0);
  });

  test('can’t delete a unit the server finds is not empty, and says what is left', async ({ page }) => {
    await open(page, { units: [...describedUnits, media], unitsNotEmpty: { [media._id]: { people: 1, subUnits: [{ _id: 'x', name: 'Archive' }] } } });

    await act(page, 'Media unit', 'Delete');
    await page.getByRole('alertdialog', { name: 'Delete Media unit?' }).getByRole('button', { name: 'Delete unit' }).click();

    const blocked = page.getByRole('alertdialog', { name: 'Can’t delete Media unit yet' });
    await expect(blocked).toContainText('Only empty units can be deleted. It still has:');
    await expect(blocked).toContainText('1 person');
    await expect(blocked).toContainText('1 sub-unit: Archive');
    await expect(blocked).toContainText('Move or delete it first.');
    await blocked.getByRole('button', { name: 'OK' }).click();
    await expect(blocked).toHaveCount(0);
  });

  test('moves the people out of a unit through the confirmation, then deletes the empty unit', async ({ page, isMobile }) => {
    const api = await open(page);

    await act(page, 'Design team', 'Delete');
    const blocked = page.getByRole('alertdialog', { name: 'Can’t delete Design team yet' });
    await expect(blocked).toContainText('2 people');
    await blocked.getByRole('button', { name: 'Move people' }).click();

    const panel = page.getByRole('dialog', { name: 'People in Design team' });
    await expect(panel).toContainText('2 people are directly in this unit.');
    await expect(panel.getByRole('list', { name: 'People in Design team' }).getByRole('listitem')).toHaveCount(2);
    await panel.getByRole('checkbox', { name: 'Select everyone in Design team' }).check();
    await expect(panel.getByText('2 people selected')).toBeVisible();
    // The count sits level with the clear button beside it, as the board draws the footer.
    const [count, clear] = await Promise.all([panel.getByText('2 people selected').boundingBox(), panel.getByRole('button', { name: 'Clear selection' }).boundingBox()]);
    expect(Math.abs(count!.y + count!.height / 2 - (clear!.y + clear!.height / 2))).toBeLessThanOrEqual(1);
    if (isMobile) {
      // A phone keeps the clear button round and gives the action its own full-width row.
      const moveOut = (await panel.getByRole('button', { name: 'Move to another unit' }).boundingBox())!;
      expect(clear!.width).toBe(44);
      expect(moveOut.y).toBeGreaterThanOrEqual(clear!.y + clear!.height);
      expect(Math.abs(moveOut.x - clear!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(moveOut.x + moveOut.width - (count!.x + count!.width))).toBeLessThanOrEqual(1);
    }
    await panel.getByRole('button', { name: 'Move to another unit' }).click();

    const pick = page.getByRole('dialog', { name: 'Move 2 people to…' });
    await expect(pick.getByRole('radio', { name: /^Guests/ })).toContainText('Only guests go in Guests');
    await expect(pick.getByRole('radio', { name: /^Design team/ })).toContainText('They’re here now');
    await pick.getByRole('radio', { name: /^Lagos office/ }).click();
    await pick.getByRole('button', { name: 'Continue' }).click();

    const confirm = page.getByRole('dialog', { name: 'Move 2 people to Lagos office?' });
    await expect(confirm).toContainText('Northwind Studio › Lagos office › Design team');
    await confirm.getByRole('button', { name: 'Move 2 people' }).click();
    await expect(page.getByText('2 people moved to Lagos office. Changes can take up to 24 hours to reach everyone.')).toBeVisible();
    expect(callsTo(api.calls, 'POST', '/v1/admin/members/bulk-move').map((call) => call.body)).toEqual([{ memberIds: expect.arrayContaining([people.priya._id, people.ngozi._id]), ouId: units.lagos._id }]);

    await expect(panel.getByText('No one is in Design team now')).toBeVisible();
    await expect(panel).toContainText('It has no people or sub-units left, so you can delete it.');
    await panel.getByRole('button', { name: 'Delete Design team' }).click();
    await page.getByRole('alertdialog', { name: 'Delete Design team?' }).getByRole('button', { name: 'Delete unit' }).click();
    await expect(page.getByText('Design team deleted.')).toBeVisible();
    await expect(row(page, 'Design team')).toHaveCount(0);
  });

  test('lists a unit’s people from its count, and opens them in Users', async ({ page, isMobile }) => {
    await open(page);

    // A phone shows the count as words in the row, so the menu opens the same panel there.
    if (isMobile) await act(page, 'Lagos office', 'People in this unit');
    else await row(page, 'Lagos office').getByRole('button', { name: '2 people in Lagos office. Show them' }).click();
    const panel = page.getByRole('dialog', { name: 'People in Lagos office' });
    await expect(panel).toContainText('Everyone is in exactly one unit, so to take people out of Lagos office, move them to another unit.');
    await expect(panel).toContainText('2 more people are in its sub-units (Design team). Open a sub-unit to see them.');
    await expect(panel.getByRole('link', { name: 'Open in Users' })).toHaveAttribute('href', new RegExp(`/users\\?units=${units.lagos._id}$`));
    // The footer's actions are the console's 44 px, not the sign-in flow's.
    for (const action of [panel.getByRole('link', { name: 'Open in Users' }), panel.getByRole('button', { name: 'Done' })]) expect((await action.boundingBox())!.height).toBe(44);
    await panel.getByRole('button', { name: 'Done' }).click();
    await expect(panel).toHaveCount(0);
  });

  test('shows a unit’s people a page at a time', async ({ page, isMobile }) => {
    const many: WorkspaceMemberDetails[] = Array.from({ length: 60 }, (_, index) => {
      const n = String(index).padStart(2, '0');
      return { ...people.kofi, _id: `64f0000000000000000009${n}`, globalIdentityId: `64f0000000000000000008${n}`, person: { ...people.kofi.person!, displayName: `Person ${n}`, firstName: 'Person', lastName: n, email: `person${n}@${northwind.domain}` } };
    });
    await open(page, { members: [people.amara, ...many] });

    if (isMobile) await act(page, 'Lagos office', 'People in this unit');
    else await row(page, 'Lagos office').getByRole('button', { name: '60 people in Lagos office. Show them' }).click();
    const panel = page.getByRole('dialog', { name: 'People in Lagos office' });
    const listed = panel.getByRole('list', { name: 'People in Lagos office' }).getByRole('listitem');
    await expect(listed).toHaveCount(50);
    await expect(panel).toContainText('60 people are directly in this unit.');
    await panel.getByRole('button', { name: 'Show more' }).click();
    await expect(listed).toHaveCount(60);
    await expect(panel.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  });
});
