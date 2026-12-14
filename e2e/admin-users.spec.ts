import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { WorkspaceMemberDetails } from '../packages/api-client/src/types';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { northwind, people, units } from './support/admin-console-fixtures';

const table = (page: Page) => page.getByRole('table', { name: 'People' });
const rows = (page: Page) => table(page).getByRole('row').filter({ has: page.getByRole('link') });
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const chip = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) });
const listCalls = (calls: { path: string }[]) => calls.filter((call) => call.path === '/v1/admin/members');

/** The units panel is open beside the list on a computer; on a phone it is shown first. */
async function openUnits(page: Page) {
  await expect(rows(page).first()).toBeVisible();
  const show = page.getByRole('button', { name: 'Show units' });
  if (await show.isVisible()) await show.click();
  return page.getByRole('radiogroup', { name: 'Unit tree' });
}

async function tick(page: Page, ...names: string[]) {
  for (const name of names) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
}

/** Refuses every request to an admin path with the backend's error, ahead of the console's mock. */
const refuse = (page: Page, path: string, status: number, code: string) =>
  page.route(`**/api${path}`, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code }, meta: { requestId: 'refused' } }) }));

test.describe('Admin console: the Users list', () => {
  test('shows each person’s name, address, face, unit, role, status, 2-step and last sign-in', async ({ page }) => {
    await openAdminConsole(page, '/users');

    await expect(page.getByText(`5 people in ${northwind.name}`)).toBeVisible();
    await expect(rows(page)).toHaveCount(5);
    const kofi = row(page, 'Kofi Mensah');
    await expect(kofi).toContainText(`kofi@${northwind.domain}`);
    await expect(kofi).toContainText('KM');
    await expect(kofi).toContainText('Lagos office');
    await expect(kofi).toContainText('Active');
    await expect(kofi).toContainText('Yesterday');
    await expect(row(page, 'Priya Nair')).toContainText('Not yet');
    await expect(row(page, 'Amara Okafor')).toContainText(/Today, \d{1,2}:\d{2}/);
    const twoStep = page.getByRole('columnheader', { name: '2-step' });
    if (await twoStep.isVisible()) {
      await expect(kofi.getByRole('cell', { name: 'On', exact: true })).toBeVisible();
      await expect(row(page, 'Ngozi Adeyemi').getByRole('cell', { name: 'Off', exact: true })).toBeVisible();
    }
    await expect(page.getByText('5 people', { exact: true })).toBeVisible();
  });

  test('counts each status chip on the server, and narrows the list to one', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');

    await expect(chip(page, 'All')).toHaveAccessibleName(/5/);
    await expect(chip(page, 'Active')).toHaveAccessibleName(/2/);
    await expect(chip(page, 'Invited')).toHaveAccessibleName(/2/);
    await expect(chip(page, 'Suspended')).toHaveAccessibleName(/1/);
    await chip(page, 'Invited').click();
    await expect(rows(page)).toHaveCount(2);
    await expect(page.getByText('2 people shown of 5')).toBeVisible();
    expect(listCalls(api.calls).length).toBeGreaterThan(4);
    await expect(page).toHaveURL(/status=invited/);
  });

  test('searches on the server, and offers everyone again when no one matches', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');

    const search = page.getByRole('searchbox', { name: 'Search people' });
    await search.fill('kof');
    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByText('1 person shown of 5')).toBeVisible();
    await search.fill('zainab');
    await expect(page.getByText('No one matches “zainab”')).toBeVisible();
    await expect(page.getByText('0 people shown of 5')).toBeVisible();
    await expect(chip(page, 'All')).toHaveAccessibleName(/5/);
    const searched = api.calls.filter((call) => call.path === '/v1/admin/members').length;
    expect(searched).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Show everyone' }).click();
    await expect(rows(page)).toHaveCount(5);
  });

  test('narrows to a unit and the units inside it, counted on the server', async ({ page }) => {
    await openAdminConsole(page, '/users');
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/admin/members?')) requests.push(request.url());
    });

    const tree = await openUnits(page);
    await expect(tree.getByRole('radio', { name: /Lagos office/ })).toContainText('4');
    await tree.getByRole('radio', { name: /Lagos office/ }).click();
    await expect(rows(page)).toHaveCount(4);
    await expect(page.getByText('4 people shown of 5')).toBeVisible();
    await expect(chip(page, 'All')).toHaveAccessibleName(/4/);
    await expect(chip(page, 'Active')).toHaveAccessibleName(/1/);
    await expect(row(page, 'Ngozi Adeyemi')).toContainText('Design team');
    expect(requests.some((url) => url.includes(`ouIds=${units.lagos._id}`) && url.includes('includeSubUnits=true'))).toBe(true);
  });

  test('shows a long list a page at a time', async ({ page }) => {
    const many: WorkspaceMemberDetails[] = Array.from({ length: 60 }, (_, index) => {
      const n = String(index).padStart(2, '0');
      return { ...people.kofi, _id: `64f0000000000000000009${n}`, globalIdentityId: `64f0000000000000000008${n}`, person: { ...people.kofi.person!, displayName: `Person ${n}`, firstName: 'Person', lastName: n, email: `person${n}@${northwind.domain}` } };
    });
    await openAdminConsole(page, '/users', { members: [people.amara, ...many] });

    await expect(rows(page)).toHaveCount(50);
    await expect(page.getByText('61 people', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show more people' }).click();
    await expect(rows(page)).toHaveCount(61);
    await expect(page.getByRole('button', { name: 'Show more people' })).toHaveCount(0);
  });

  test('moves the people selected to a unit in one request, once the move is confirmed', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');

    await tick(page, 'Kofi Mensah', 'Ngozi Adeyemi');
    const bar = page.getByRole('toolbar', { name: 'Actions for the selected people' });
    await expect(bar).toContainText('2 people selected');
    await expect(bar.getByRole('button', { name: 'Reset passwords' })).toBeDisabled();
    await bar.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Northwind Studio' }).click();

    const confirm = page.getByRole('dialog', { name: 'Move 2 people to Northwind Studio?' });
    await expect(confirm.getByRole('list', { name: 'People moving' }).getByRole('listitem')).toHaveText(['Kofi Mensah', 'Ngozi Adeyemi']);
    await expect(confirm.getByText('2 different units', { exact: true })).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toHaveCount(0);
    expect(api.calls.filter((call) => call.path === '/v1/admin/members/bulk-move')).toEqual([]);

    await bar.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Design team' }).click();
    await page.getByRole('dialog', { name: 'Move 2 people to Design team?' }).getByRole('button', { name: 'Move 2 people' }).click();
    await expect(page.getByText('2 people moved to Design team. Changes can take up to 24 hours to reach everyone.')).toBeVisible();
    const moves = api.calls.filter((call) => call.path === '/v1/admin/members/bulk-move');
    expect(moves).toEqual([expect.objectContaining({ body: { memberIds: [people.kofi._id, people.ngozi._id], ouId: units.design._id } })]);
  });

  test('lists members only: no guests in the list, the counts or the download, and Guests in the units opens the Guests page', async ({ page }) => {
    const asked: URL[] = [];
    page.on('request', (request) => {
      if (/\/api\/v1\/admin\/members(\/export)?(\?|$)/.test(request.url())) asked.push(new URL(request.url()));
    });
    await openAdminConsole(page, '/users');

    await expect(page.getByText(`5 people in ${northwind.name}`)).toBeVisible();
    await expect(rows(page)).toHaveCount(5);
    await expect(row(page, 'Chidi Eze')).toHaveCount(0);
    await expect(chip(page, 'All')).toHaveAccessibleName(/5/);
    await expect(chip(page, 'Active')).toHaveAccessibleName(/2/);
    const tree = await openUnits(page);
    await expect(tree.getByRole('radio', { name: new RegExp(northwind.name) })).toContainText('5');
    await expect(tree.getByRole('radio', { name: /Guests/ })).toHaveCount(0);
    await expect(tree.getByRole('link', { name: 'Guests' })).toHaveAttribute('href', '/u/0/guests');
    expect(asked.length).toBeGreaterThan(0);
    // More › Recently deleted lists every removed account, guests included: the only place a removed guest is restored.
    expect(asked.filter((url) => url.searchParams.get('type') !== 'internal' && url.searchParams.get('status') !== 'removed').map(String)).toEqual([]);

    await page.getByRole('radio', { name: 'Several' }).click();
    const several = page.getByRole('group', { name: 'Unit tree' });
    await expect(several.getByRole('checkbox', { name: /Guests/ })).toHaveCount(0);
    await several.getByRole('link', { name: 'Guests' }).click();
    await expect(page).toHaveURL(/\/u\/0\/guests/);
    await expect(page.getByRole('heading', { name: 'Guests', level: 1 })).toBeVisible();
  });

  test('a move of the people selected names where they come from', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');

    await tick(page, 'Kofi Mensah', 'Tunde Bakare');
    await page.getByRole('button', { name: 'Move to unit' }).click();
    await expect(page.getByRole('menuitem', { name: 'Guests' })).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Design team' }).click();

    const confirm = page.getByRole('dialog', { name: 'Move 2 people to Design team?' });
    await expect(confirm.getByRole('list', { name: 'People moving' }).getByRole('listitem')).toHaveText(['Kofi Mensah', 'Tunde Bakare']);
    await expect(confirm.getByText('Northwind Studio › Lagos office', { exact: true })).toBeVisible();
    await confirm.getByRole('button', { name: 'Move 2 people' }).click();
    await expect(page.getByText('2 people moved to Design team. Changes can take up to 24 hours to reach everyone.')).toBeVisible();
    const moves = api.calls.filter((call) => call.path === '/v1/admin/members/bulk-move');
    expect(moves).toEqual([expect.objectContaining({ body: { memberIds: [people.kofi._id, people.tunde._id], ouId: units.design._id } })]);
  });

  test('a bulk move the server refuses for some people names them and why', async ({ page }) => {
    await openAdminConsole(page, '/users', { bulkRefusals: [{ memberId: people.amara._id, code: 'MEMBER_SELF_ACTION_FORBIDDEN' }] });

    await tick(page, 'Amara Okafor', 'Kofi Mensah');
    await page.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Design team' }).click();
    await page.getByRole('dialog', { name: 'Move 2 people to Design team?' }).getByRole('button', { name: 'Move 2 people' }).click();
    const notice = page.getByRole('alert').filter({ hasText: '1 of 2 changed' });
    await expect(notice).toContainText('Amara Okafor: You can’t do this to your own account. Ask another administrator.');
  });

  test('a bulk move refused as a whole says nothing was changed', async ({ page }) => {
    await openAdminConsole(page, '/users');
    await refuse(page, '/v1/admin/members/bulk-move', 403, 'FORBIDDEN');

    await tick(page, 'Kofi Mensah');
    await page.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Design team' }).click();
    await page.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' }).getByRole('button', { name: 'Move Kofi' }).click();
    await expect(page.getByText('Nothing was changed. Only an owner or administrator can do this.')).toBeVisible();
  });

  test('suspends after asking, and names who the server refused and why', async ({ page }) => {
    const api = await openAdminConsole(page, '/users', { bulkRefusals: [{ memberId: people.tunde._id, code: 'VALIDATION_ERROR' }] });

    await tick(page, 'Kofi Mensah', 'Tunde Bakare');
    await page.getByRole('toolbar', { name: 'Actions for the selected people' }).getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('alertdialog', { name: 'Suspend 2 people?' }).getByRole('button', { name: 'Suspend' }).click();
    const notice = page.getByRole('alert').filter({ hasText: '1 of 2 changed' });
    await expect(notice).toContainText('Tunde Bakare: Only people who are active can be suspended.');
    expect(api.calls.filter((call) => call.path === '/v1/admin/members/bulk-suspend')).toHaveLength(1);
    await notice.getByRole('button', { name: 'Dismiss' }).click();
    await expect(notice).toHaveCount(0);
  });

  test('deletes after asking, naming the last administrator', async ({ page }) => {
    await openAdminConsole(page, '/users', { bulkRefusals: [{ memberId: people.kofi._id, code: 'LAST_SUPER_ADMIN' }] });

    await tick(page, 'Kofi Mensah', 'Priya Nair');
    await page.getByRole('toolbar', { name: 'Actions for the selected people' }).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete 2 people?' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('alert').filter({ hasText: '1 of 2 changed' })).toContainText('Kofi Mensah: They’re the only administrator. Make someone else an administrator first.');
  });

  test('keeps suspend and delete off when you are selected', async ({ page }) => {
    await openAdminConsole(page, '/users');

    await tick(page, 'Amara Okafor');
    const bar = page.getByRole('toolbar', { name: 'Actions for the selected people' });
    await expect(bar.getByRole('button', { name: 'Suspend' })).toBeDisabled();
    await expect(bar.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  test('downloads what is on screen as CSV; every field and Sheets stay off', async ({ page }) => {
    await openAdminConsole(page, '/users?status=active');
    await expect(rows(page)).toHaveCount(2);

    await page.getByRole('button', { name: 'Download' }).click();
    const dialog = page.getByRole('dialog', { name: 'Download people' });
    await expect(dialog.getByText('2 people with the unit, status and search you have now.')).toBeVisible();
    await expect(dialog.getByRole('radio', { name: /Every profile field/ })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Download' })).toBeDisabled();
    await dialog.getByRole('radio', { name: 'CSV' }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download' }).click()]);
    // WebKit writes the spaces in a file name as underscores.
    expect(download.suggestedFilename().replace(/_/g, ' ')).toBe(`${northwind.name} people.csv`);
    const text = await readFile((await download.path())!, 'utf8');
    const lines = text.trim().split('\r\n');
    expect(lines[0]).toBe('Name,Email,Unit,Role,Status,2-step,Last sign-in');
    expect(lines).toHaveLength(3);
    expect(text).not.toContain('Chidi Eze');
    expect(text).toContain(`Kofi Mensah,kofi@${northwind.domain},Lagos office,User,Active,On,`);
  });

  test('each person’s row has quick actions on a computer and every action under ⋮', async ({ page, isMobile }) => {
    const api = await openAdminConsole(page, '/users');
    const kofi = row(page, 'Kofi Mensah');
    const reset = kofi.getByRole('button', { name: 'Reset password for Kofi Mensah' });
    if (isMobile) await expect(reset).toBeHidden();
    else {
      await kofi.hover();
      await expect(reset).toBeVisible();
      await expect(kofi.getByRole('link', { name: 'Email Kofi Mensah' })).toHaveAttribute('href', 'mailto:kofi%40northwind.example');
    }
    await kofi.getByRole('button', { name: 'More actions for Kofi Mensah' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Reset password', 'Send email', 'Add to groups', 'Change unit', 'Sign out everywhere', 'Suspend', 'Remove user']);
    await page.getByRole('menuitem', { name: 'Sign out everywhere' }).click();
    await page.getByRole('alertdialog', { name: 'Sign Kofi out everywhere?' }).getByRole('button', { name: 'Sign out everywhere' }).click();
    await expect.poll(() => api.calls.some((call) => call.method === 'POST' && call.path === `/v1/admin/members/${people.kofi._id}/sign-out`)).toBe(true);
    await expect(page).toHaveURL(/\/users$/);
  });

  test('adds the people selected to a group, and emails them in Bcc', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');
    await tick(page, 'Kofi Mensah', 'Tunde Bakare');
    const bar = page.getByRole('toolbar', { name: 'Actions for the selected people' });
    await expect(bar.getByRole('link', { name: 'Send email' })).toHaveAttribute('href', /^mailto:\?bcc=(kofi|tunde)%40northwind\.example,(kofi|tunde)%40northwind\.example$/);
    await bar.getByRole('button', { name: 'Add to group' }).click();
    await page.getByRole('menuitem', { name: 'Finance' }).click();
    await expect(page.getByText('2 people added to Finance.')).toBeVisible();
    const added = api.calls.filter((call) => call.method === 'POST' && /^\/v1\/admin\/groups\/[^/]+\/members$/.test(call.path));
    expect(added).toHaveLength(1);
    expect((added[0]!.body as { members: { email: string }[] }).members.map((one) => one.email).sort()).toEqual(['kofi@northwind.example', 'tunde@northwind.example']);
  });

  test('from a row: resends sign-in details to someone invited, changes a unit after confirming, and asks before removing', async ({ page }) => {
    const api = await openAdminConsole(page, '/users');
    await row(page, 'Tunde Bakare').getByRole('button', { name: 'More actions for Tunde Bakare' }).click();
    await expect(page.getByRole('menuitem', { name: /^Suspend/ })).toBeDisabled();
    await page.getByRole('menuitem', { name: 'Resend invitation' }).click();
    await expect.poll(() => api.calls.some((call) => call.method === 'POST' && call.path === `/v1/admin/members/${people.tunde._id}/resend-invite`)).toBe(true);

    await row(page, 'Kofi Mensah').getByRole('button', { name: 'More actions for Kofi Mensah' }).click();
    await page.getByRole('menuitem', { name: 'Change unit' }).click();
    const panel = page.getByRole('dialog', { name: 'Move Kofi to another unit' });
    await panel.getByRole('radio', { name: /Design team/ }).click();
    await panel.getByRole('button', { name: 'Move to Design team' }).click();
    await page.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' }).getByRole('button', { name: 'Move Kofi' }).click();
    await expect.poll(() => api.calls.find((call) => call.method === 'PATCH' && call.path === `/v1/admin/members/${people.kofi._id}/ou`)?.body).toEqual({ ouId: units.design._id });
    await expect(page).toHaveURL(/\/users$/);

    await row(page, 'Ngozi Adeyemi').getByRole('button', { name: 'More actions for Ngozi Adeyemi' }).click();
    await page.getByRole('menuitem', { name: 'Remove user' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Remove Ngozi?' }).or(page.getByRole('dialog', { name: 'Remove Ngozi?' }))).toBeVisible();
  });
});
