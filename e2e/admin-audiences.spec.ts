import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import type { AdminConsoleOptions } from './support/admin-console';
import { audiences, groups, northwind, people } from './support/admin-console-fixtures';

const list = (page: Page) => page.getByRole('table', { name: 'Target audiences' });
const row = (page: Page, name: string) => list(page).getByRole('row').filter({ hasText: name });
const members = (page: Page) => page.getByRole('table', { name: 'Members' });
const memberRow = (page: Page, name: string) => members(page).getByRole('row').filter({ hasText: name });
const managersPage = `/audiences/${audiences.managers._id}`;
const juniorId = '64f000000000000000000a03';
/** Junior employees: no members, used nowhere, so it can be deleted. */
const withJunior: AdminConsoleOptions = { audiences: [...Object.values(audiences), { ...audiences.managers, _id: juniorId, name: 'Junior employees', description: 'Everyone below level 5', usedIn: [] }] };
const actions = (page: Page) => page.getByRole('toolbar', { name: 'Audience actions' });

/** Refuses every request to an admin path with the backend's error, ahead of the console's mock. */
const refuse = (page: Page, path: string, status: number, code: string, meta: Record<string, unknown> = {}) =>
  page.route(`**/api${path}`, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code }, meta: { ...meta, requestId: 'refused' } }) }));

test.describe('Admin console: Target audiences', () => {
  test('opens from the side menu and lists each audience with its members, description and where it is used', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/');
    if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Admin console' });
    const link = nav.getByRole('link', { name: 'Target audiences' });
    if (!(await link.isVisible())) await nav.getByRole('button', { name: 'Directory' }).click();
    await link.click();

    await expect(page.getByRole('heading', { level: 1, name: 'Target audiences' })).toBeVisible();
    await expect(page.getByText('2 audiences · suggested to people when they share')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Help people share with the right people' })).toBeVisible();
    const everyone = row(page, northwind.name);
    await expect(everyone).toContainText('Default');
    await expect(everyone.getByRole('link')).toHaveCount(0);
    await expect(everyone.getByRole('button')).toHaveCount(0);
    const managers = row(page, 'Team managers');
    await expect(managers.getByRole('link', { name: 'Team managers' })).toBeVisible();
    await expect(managers).toContainText('Drive and Docs');
    if (isMobile) {
      await expect(everyone).toContainText('4 members · Not used yet');
      await expect(managers).toContainText('3 members · Drive and Docs');
    } else {
      await expect(everyone).toContainText('Managed by Yahel');
      await expect(everyone.getByRole('cell', { name: '4', exact: true })).toBeVisible();
      await expect(managers.getByRole('cell', { name: '3', exact: true })).toBeVisible();
      await expect(managers).toContainText('People who lead a team or a project');
    }

    await page.getByRole('button', { name: 'Dismiss tip' }).click();
    await expect(page.getByRole('region', { name: 'Help people share with the right people' })).toHaveCount(0);
  });

  test('creates an audience, checking the name as it is typed and counting both fields against their limits', async ({ page }) => {
    const api = await openAdminConsole(page, '/audiences');
    await page.getByRole('link', { name: 'Create target audience' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Create a target audience' })).toBeVisible();
    await expect(page.getByText(`The name is visible to everyone in ${northwind.name}.`, { exact: false })).toBeVisible();
    const create = page.getByRole('button', { name: 'Create', exact: true });
    await expect(create).toBeDisabled();

    const name = page.getByRole('textbox', { name: 'Name' });
    await name.fill('Team managers');
    await expect(page.getByRole('alert')).toHaveText('There’s already an audience called Team managers. Choose another name.');
    await expect(create).toBeDisabled();

    await name.fill('x'.repeat(45));
    await expect(name).toHaveValue('x'.repeat(40));
    await expect(page.getByText('40/40')).toBeVisible();
    const description = page.getByRole('textbox', { name: 'Description' });
    await description.fill('y'.repeat(160));
    await expect(description).toHaveValue('y'.repeat(150));
    await expect(page.getByText('150/150')).toBeVisible();

    await name.fill('Junior employees');
    await description.fill('Everyone below level 5');
    await expect(page.getByText('How people will see it when sharing')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await create.click();

    await expect(page.getByRole('heading', { level: 1, name: 'Junior employees is ready' })).toBeVisible();
    expect(api.calls.find((call) => call.method === 'POST' && call.path === '/v1/admin/target-audiences')?.body).toEqual({ name: 'Junior employees', description: 'Everyone below level 5' });
    await expect(page.getByRole('link', { name: /1\. Add members/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /2a\. Turn it on in Drive and Docs/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /2b\. Turn it on in Chat/ })).toBeVisible();

    await page.getByRole('link', { name: 'Done' }).click();
    const junior = row(page, 'Junior employees');
    await expect(junior).toContainText('New');
    await expect(junior).toContainText('Not used yet');
    await expect(page.getByText('3 audiences · suggested to people when they share')).toBeVisible();
  });

  test('goes from the created screen straight to adding members', async ({ page }) => {
    await openAdminConsole(page, '/audiences/create');
    await page.getByRole('textbox', { name: 'Name' }).fill('Junior employees');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('link', { name: /1\. Add members/ }).click();

    await expect(page.getByRole('dialog', { name: 'Add members to Junior employees' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Junior employees' })).toBeVisible();
  });

  test('shows an audience’s members, filtered by people or groups and searched', async ({ page }) => {
    await openAdminConsole(page, managersPage);

    await expect(page.getByRole('heading', { level: 1, name: 'Team managers' })).toBeVisible();
    await expect(page.getByText('3 members')).toBeVisible();
    await expect(memberRow(page, 'Kofi Mensah')).toContainText(`kofi@${northwind.domain}`);
    await expect(memberRow(page, 'Design')).toContainText('Group');
    await expect(page.getByText('Groups that people other than admins created can change members at any time', { exact: false })).toBeVisible();
    await expect(page.getByRole('radio', { name: /^All/ })).toHaveAccessibleName(/3/);
    await expect(page.getByRole('radio', { name: /^People/ })).toHaveAccessibleName(/2/);
    await page.getByRole('radio', { name: /^Groups/ }).click();
    await expect(members(page).getByRole('row')).toHaveCount(2);
    await expect(memberRow(page, 'Design')).toBeVisible();

    await page.getByRole('radio', { name: /^All/ }).click();
    await page.getByRole('searchbox', { name: 'Search members' }).fill('ngozi');
    await expect(memberRow(page, 'Ngozi Adeyemi')).toBeVisible();
    await expect(memberRow(page, 'Kofi Mensah')).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Search members' }).fill('zainab');
    await expect(page.getByText('No members match “zainab”.')).toBeVisible();
  });

  test('removes the members ticked', async ({ page }) => {
    const api = await openAdminConsole(page, managersPage);
    await page.getByRole('checkbox', { name: 'Select Kofi Mensah' }).check();
    await page.getByRole('checkbox', { name: 'Select Design' }).check();
    const bar = page.getByRole('toolbar', { name: 'Selected members' });
    await expect(bar).toContainText('2 members selected');
    await bar.getByRole('button', { name: 'Remove from audience' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Remove 2 members from Team managers?' });
    await expect(confirm).toContainText('lose access to anything shared with Team managers');
    await confirm.getByRole('button', { name: 'Remove', exact: true }).click();

    await expect(page.getByText('2 members removed from Team managers.')).toBeVisible();
    await expect(memberRow(page, 'Kofi Mensah')).toHaveCount(0);
    await expect(page.getByText('1 member', { exact: true })).toBeVisible();
    expect(api.calls.find((call) => call.path.endsWith('/members/bulk-remove'))?.body).toEqual({ members: [{ email: `kofi@${northwind.domain}` }, { email: groups[2]!.email }] });
  });

  test('adds people and groups, never offering guests or those already in it', async ({ page }) => {
    const api = await openAdminConsole(page, managersPage);
    await actions(page).getByRole('button', { name: 'Add members' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add members to Team managers' });
    await expect(dialog.getByRole('checkbox', { name: /Amara Okafor/ })).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: /Chidi Eze/ })).toHaveCount(0);
    await expect(dialog.getByRole('checkbox', { name: /Kofi Mensah/ })).toHaveCount(0);
    await expect(dialog.getByRole('checkbox', { name: /^Design/ })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();

    await dialog.getByRole('checkbox', { name: /Amara Okafor/ }).click();
    await dialog.getByRole('checkbox', { name: /^Support/ }).click();
    await expect(dialog.getByText('Groups that people other than admins created can change members', { exact: false })).toBeVisible();
    await dialog.getByRole('button', { name: 'Add 2' }).click();

    await expect(page.getByText('2 members added to Team managers.')).toBeVisible();
    await expect(memberRow(page, 'Amara Okafor')).toBeVisible();
    await expect(memberRow(page, 'Support')).toBeVisible();
    expect(api.calls.find((call) => call.method === 'POST' && call.path.endsWith('/members'))?.body).toEqual({ members: [{ email: people.amara.person!.email }, { email: groups[3]!.email }] });
  });

  test('says plainly why members could not be added', async ({ page }) => {
    await openAdminConsole(page, managersPage, { ambiguousAddresses: [people.amara.person!.email!] });
    await actions(page).getByRole('button', { name: 'Add members' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add members to Team managers' });
    await dialog.getByRole('checkbox', { name: /Amara Okafor/ }).click();
    await dialog.getByRole('button', { name: 'Add 1' }).click();
    await expect(dialog.getByText('belongs to both a person and a group', { exact: false })).toBeVisible();

    await refuse(page, `/v1/admin/target-audiences/${audiences.managers._id}/members`, 422, 'TARGET_AUDIENCE_GUEST_NOT_ALLOWED', { emails: ['chidi.eze@partner.example'] });
    await dialog.getByRole('button', { name: 'Add 1' }).click();
    await expect(dialog.getByText('Guests can’t be in a target audience. Leave out chidi.eze@partner.example, then try again.')).toBeVisible();
  });

  test('edits the name and description, refusing a name another audience has', async ({ page }) => {
    await openAdminConsole(page, managersPage, withJunior);
    await actions(page).getByRole('button', { name: 'Edit details' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit Team managers' });
    const name = dialog.getByRole('textbox', { name: 'Name' });
    await name.fill('Junior employees');
    await expect(dialog.getByRole('alert')).toHaveText('There’s already an audience called Junior employees. Choose another name.');

    await name.fill('Team leads');
    await dialog.getByRole('textbox', { name: 'Description' }).fill('Everyone who leads a team');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Saved. People see the new name next time they share.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Team leads' })).toBeVisible();
    await expect(page.getByText('Everyone who leads a team')).toBeVisible();
  });

  test('turns the audience on and off in each app', async ({ page }) => {
    const api = await openAdminConsole(page, managersPage);
    const apps = page.getByRole('region', { name: 'Where it’s suggested' });
    await expect(apps.getByRole('switch', { name: 'Suggest in Drive and Docs' })).toBeChecked();
    const chat = apps.getByRole('switch', { name: 'Suggest in Chat' });
    await expect(chat).not.toBeChecked();
    await chat.click();

    await expect(page.getByText('Team managers is now suggested in Chat.')).toBeVisible();
    await expect(chat).toBeChecked();
    expect(api.calls.find((call) => call.method === 'PUT')).toMatchObject({ path: `/v1/admin/target-audiences/${audiences.managers._id}/apps/chat`, body: { on: true } });
    await page.getByRole('link', { name: 'Target audiences' }).first().click();
    await expect(row(page, 'Team managers')).toContainText('Drive and Docs, Chat');
  });

  test('won’t delete an audience still in use, and deletes it once it is turned off', async ({ page }) => {
    await openAdminConsole(page, managersPage);
    await actions(page).getByRole('button', { name: 'Delete' }).click();
    const blocked = page.getByRole('alertdialog', { name: 'Can’t delete Team managers yet' });
    await expect(blocked).toContainText('Team managers is used in 1 Yahel app setting: Drive and Docs.');
    await blocked.getByRole('button', { name: 'Show where it’s suggested' }).click();
    const apps = page.getByRole('region', { name: 'Where it’s suggested' });
    await expect(apps).toBeFocused();

    await apps.getByRole('switch', { name: 'Suggest in Drive and Docs' }).click();
    await expect(page.getByText('Team managers is no longer suggested in Drive and Docs.')).toBeVisible();
    await expect(page.getByText('Not used in any Yahel app yet')).toBeVisible();
    await actions(page).getByRole('button', { name: 'Delete' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete Team managers?' });
    await expect(confirm).toContainText('People who could open something because they were in Team managers lose that access');
    await confirm.getByRole('button', { name: 'Delete audience' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Target audiences' })).toBeVisible();
    await expect(page.getByText('Team managers deleted.')).toBeVisible();
    await expect(row(page, 'Team managers')).toHaveCount(0);
  });

  test('says which apps still use it when the server refuses a delete', async ({ page }) => {
    await openAdminConsole(page, '/audiences', withJunior);
    await refuse(page, `/v1/admin/target-audiences/${juniorId}`, 409, 'TARGET_AUDIENCE_IN_USE', { apps: ['chat'] });
    await page.getByRole('button', { name: 'Junior employees actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete Junior employees?' }).getByRole('button', { name: 'Delete audience' }).click();

    await expect(page.getByRole('alertdialog', { name: 'Can’t delete Junior employees yet' })).toContainText('Junior employees is used in 1 Yahel app setting: Chat.');
  });

  test('edits and deletes from a row’s actions on the list', async ({ page }) => {
    await openAdminConsole(page, '/audiences', withJunior);
    await page.getByRole('button', { name: 'Junior employees actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit details' }).click();
    await expect(page.getByRole('dialog', { name: 'Edit Junior employees' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Junior employees actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete Junior employees?' }).getByRole('button', { name: 'Delete audience' }).click();
    await expect(page.getByText('Junior employees deleted.')).toBeVisible();
    await expect(row(page, 'Junior employees')).toHaveCount(0);
  });

  test('shows the default audience read-only, managed by Yahel', async ({ page }) => {
    await openAdminConsole(page, `/audiences/${audiences.everyone._id}`);
    await expect(page.getByRole('heading', { level: 1, name: northwind.name })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Managed by Yahel' })).toBeVisible();
    await expect(actions(page)).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Members' })).toHaveCount(0);
  });

  test('says when the list or a page can’t load, and when an audience no longer exists', async ({ page }) => {
    const listing = /\/api\/v1\/admin\/target-audiences\?/;
    await openAdminConsole(page, '/');
    await page.route(listing, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR', message: 'down' }, meta: { requestId: 'refused' } }) }));
    await page.goto(page.url().replace(/\/?$/, '/audiences'));
    await expect(page.getByText('Target audiences didn’t load. Check your connection, then try again.')).toBeVisible();
    await page.unroute(listing);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(row(page, 'Team managers')).toBeVisible();

    await page.goto(page.url().replace(/\/audiences.*$/, '/audiences/64f000000000000000000aff'));
    await expect(page.getByRole('heading', { level: 1, name: 'This target audience no longer exists' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Target audiences' })).toBeVisible();
  });

  test('shows an audience with no members and used nowhere, as just created', async ({ page }) => {
    await openAdminConsole(page, `/audiences/${juniorId}`, withJunior);
    await expect(page.getByRole('region', { name: 'No members yet' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Not used in any Yahel app yet' })).toBeVisible();
    await expect(page.getByText(`Add people in ${northwind.name}, or whole groups. Guests can’t be in a target audience.`)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Members' })).toHaveCount(0);
  });

  test('says why an app couldn’t be turned on, and leaves its switch as it was', async ({ page }) => {
    await openAdminConsole(page, managersPage);
    await refuse(page, `/v1/admin/target-audiences/${audiences.managers._id}/apps/chat`, 403, 'MFA_REQUIRED');
    const chat = page.getByRole('switch', { name: 'Suggest in Chat' });
    await chat.click();
    await expect(page.getByText('This needs 2-step verification on your own account.', { exact: false })).toBeVisible();
    await expect(chat).not.toBeChecked();
  });
});
