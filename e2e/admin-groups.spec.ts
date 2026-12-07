import type { Page } from '@playwright/test';
import type { WorkspaceMemberDetails } from '../packages/api-client/src/types';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { groups, northwind, people } from './support/admin-console-fixtures';

const [everyone, lagos, design, support, finance] = groups.map((one) => one._id) as [string, string, string, string, string];
const table = (page: Page) => page.getByRole('table', { name: 'Groups' });
const rows = (page: Page) => table(page).getByRole('row').filter({ has: page.getByRole('link') });
const row = (page: Page, name: string) => table(page).getByRole('row').filter({ has: page.getByRole('link', { name: new RegExp(`^${name}`) }) });
const chip = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) });
const toast = (page: Page, text: string | RegExp) => expect(page.getByText(text)).toBeVisible();
const quick = (page: Page) => page.getByRole('toolbar', { name: 'Quick actions' });
const memberRow = (page: Page, name: string) => page.getByRole('list', { name: 'Members' }).getByRole('listitem').filter({ hasText: name });

test.describe('Admin console: Groups', () => {
  test('opens from the side menu', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/');
    if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
    const menu = page.getByRole('navigation', { name: 'Admin console' });
    const link = menu.getByRole('link', { name: 'Groups', exact: true });
    if (!(await link.isVisible())) await menu.getByRole('button', { name: /^Directory/ }).click();
    await link.click();

    await expect(page.getByRole('heading', { level: 1, name: 'Groups' })).toBeVisible();
    await expect(page).toHaveURL(/\/groups$/);
  });

  test('lists every group with its members, access and labels, counted and filtered on the server', async ({ page }) => {
    const api = await openAdminConsole(page, '/groups');

    await expect(page.getByText('5 groups · 1 security')).toBeVisible();
    await expect(rows(page)).toHaveCount(5);
    await expect(row(page, 'Support')).toContainText(`support@${northwind.domain}`);
    await expect(row(page, 'Support')).toContainText('4 members');
    await expect(row(page, 'Support')).toContainText('2 external');
    await expect(row(page, 'Finance')).toContainText('1 member');
    await expect(row(page, 'Everyone')).toContainText('Announcement only');
    await expect(chip(page, 'All')).toHaveAccessibleName(/5/);
    await expect(chip(page, 'Security')).toHaveAccessibleName(/1/);

    await chip(page, 'Security').check();
    await expect(rows(page)).toHaveCount(1);
    await expect(row(page, 'Finance')).toBeVisible();
    expect(api.calls.some((call) => call.path === '/v1/admin/groups')).toBe(true);

    await chip(page, 'With external members').check();
    await expect(row(page, 'Support')).toBeVisible();
    await expect(rows(page)).toHaveCount(1);

    await chip(page, 'All').check();
    await page.getByRole('searchbox', { name: 'Search groups' }).fill('zz');
    await expect(page.getByText('No groups match “zz”')).toBeVisible();
    await page.getByRole('button', { name: 'Show all groups' }).click();
    await expect(rows(page)).toHaveCount(5);

    await page.getByRole('button', { name: 'Hide this explanation' }).click();
    await expect(page.getByText('One address for many people')).toBeHidden();
  });

  test('a row’s actions rename and delete the group, and open its members and access', async ({ page }) => {
    await openAdminConsole(page, '/groups');

    await page.getByRole('button', { name: 'Actions for Design' }).click();
    await page.getByRole('menuitem', { name: 'Rename' }).click();
    const rename = page.getByRole('dialog', { name: 'Rename group' });
    await expect(rename).toContainText(`The address stays design@${northwind.domain}.`);
    await rename.getByRole('textbox', { name: 'Group name' }).fill('Product design');
    await rename.getByRole('button', { name: 'Save' }).click();
    await toast(page, `Renamed to Product design. The address stays design@${northwind.domain}.`);
    await expect(row(page, 'Product design')).toBeVisible();

    await page.getByRole('button', { name: 'Actions for Everyone' }).click();
    await page.getByRole('menuitem', { name: 'Delete group' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Delete Everyone?' });
    await expect(remove).toContainText(`Mail sent to everyone@${northwind.domain} will bounce`);
    await remove.getByRole('button', { name: 'Delete group' }).click();
    await toast(page, 'Everyone deleted.');
    await expect(rows(page)).toHaveCount(4);

    await page.getByRole('button', { name: 'Actions for Support' }).click();
    await page.getByRole('menuitem', { name: 'Edit access settings' }).click();
    await expect(page.getByRole('radiogroup', { name: 'Access type' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/groups/${support}\\?tab=access&edit=true`));
  });

  test('creating a group: details, then access, then what’s next', async ({ page }) => {
    const api = await openAdminConsole(page, '/groups/create');

    await page.getByRole('textbox', { name: 'Group address' }).fill('support');
    await page.getByRole('button', { name: 'Next: access' }).click();
    await expect(page.getByText('Give the group a name.')).toBeVisible();
    await expect(page.getByText(`support@${northwind.domain} is already used. Try another.`)).toBeVisible();

    await page.getByRole('textbox', { name: 'Group name' }).fill('Field marketers');
    await page.getByRole('textbox', { name: 'Group address' }).fill('field-marketers');
    await expect(page.getByText(`Mail sent to field-marketers@${northwind.domain} reaches every member.`)).toBeVisible();
    const addMe = page.getByRole('button', { name: 'Add me' });
    const [addBox, searchBox, labelBox] = await Promise.all([addMe.boundingBox(), page.getByRole('searchbox', { name: /^Owners/ }).boundingBox(), page.getByText(/^Owners · optional$/).boundingBox()]);
    if (!addBox || !searchBox || !labelBox) throw new Error('Add me, the Owners label and its search must all be on screen');
    expect(addBox.y + addBox.height).toBeLessThanOrEqual(searchBox.y);
    expect(addBox.y).toBeLessThanOrEqual(labelBox.y + labelBox.height);
    expect(addBox.y + addBox.height).toBeGreaterThanOrEqual(labelBox.y);
    expect(addBox.height).toBeGreaterThanOrEqual(44);
    await addMe.click();
    await expect(page.getByRole('list', { name: 'Owners chosen' })).toContainText('Amara Okafor');
    await page.getByRole('searchbox', { name: /^Owners/ }).fill('kofi');
    await page.getByRole('checkbox', { name: /Kofi Mensah/ }).click();
    await page.getByRole('button', { name: 'Next: access' }).click();

    await expect(page.getByRole('list', { name: 'Steps' })).toBeVisible();
    await expect(chip(page, 'Public')).toBeChecked();
    await expect(page.getByRole('complementary', { name: 'In plain words' })).toContainText(`Anyone at ${northwind.name} can post`);
    await chip(page, 'Team').check();
    await expect(page.getByRole('checkbox', { name: `Post: Everyone at ${northwind.name}` })).not.toBeChecked();
    await page.getByRole('checkbox', { name: `See who’s in it: Everyone at ${northwind.name}` }).check();
    await expect(chip(page, 'Custom')).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Post: Group owners (fixed)' })).toBeDisabled();
    await page.getByRole('radio', { name: /Only people who are invited/ }).check();
    await page.getByRole('button', { name: 'Create group' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Field marketers is ready' })).toBeVisible();
    await expect(page.getByText('Access set to Custom')).toBeVisible();
    await expect(page.getByText('2 owners added')).toBeVisible();
    const created = api.calls.find((call) => call.method === 'POST' && call.path === '/v1/admin/groups');
    expect(created?.body).toMatchObject({ name: 'Field marketers', emailLocalPart: 'field-marketers', emailDomain: northwind.domain, labels: ['mailing'], owners: [people.amara._id, people.kofi._id], joinPolicy: 'invited_only', allowExternalMembers: false });
    expect((created?.body as { accessSettings: Record<string, Record<string, boolean>> }).accessSettings.viewMembers).toEqual({ owners: true, managers: true, members: true, entireOrg: true, external: false });

    await page.getByRole('button', { name: 'Done' }).click();
    await expect(row(page, 'Field marketers')).toContainText('New');
  });

  test('a security group can’t take external members from the start', async ({ page }) => {
    const api = await openAdminConsole(page, '/groups/create');
    await page.getByRole('textbox', { name: 'Group name' }).fill('Admins');
    await page.getByRole('textbox', { name: 'Group address' }).fill('admins');
    await page.getByRole('checkbox', { name: /^Security/ }).check();
    await expect(page.getByText('You can’t remove this label later.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Next: access' }).click();
    await expect(page.getByRole('switch', { name: 'Allow external members' })).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: `Post: People outside ${northwind.name} (fixed)` })).toBeDisabled();
    await page.getByRole('button', { name: 'Create group' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Admins is ready' })).toBeVisible();
    expect(api.calls.find((call) => call.method === 'POST' && call.path === '/v1/admin/groups')?.body).toMatchObject({ labels: ['mailing', 'security'], allowExternalMembers: false });
  });

  test('a group’s overview: its address, members, access and admin roles', async ({ page }) => {
    await openAdminConsole(page, `/groups/${support}`);

    await expect(page.getByRole('heading', { level: 1, name: 'Support' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'About' })).toContainText('Customer questions.');
    const members = page.getByRole('region', { name: 'Members', exact: true });
    await expect(members).toContainText('4People in total');
    await expect(members).toContainText('1Owners');
    await expect(members).toContainText('1Managers');
    await expect(page.getByRole('region', { name: 'Access', exact: true })).toContainText(`Anyone at ${northwind.name} can post and join.`);
    await expect(page.getByRole('tab', { name: /Members/ })).toContainText('4');

    await page.getByRole('button', { name: 'Rename group' }).click();
    const rename = page.getByRole('dialog', { name: 'Rename group' });
    await rename.getByRole('textbox', { name: /Description/ }).fill('Help for customers');
    await rename.getByRole('button', { name: 'Save' }).click();
    await toast(page, 'Description saved.');
    await expect(page.getByRole('region', { name: 'About' })).toContainText('Help for customers');
  });

  test('the Security label is blocked while external members are in, and added once they aren’t', async ({ page }) => {
    const api = await openAdminConsole(page, `/groups/${support}`);
    await page.getByRole('button', { name: 'Make it a security group' }).click();
    const blocked = page.getByRole('alertdialog', { name: 'Make Support a security group?' });
    await expect(blocked).toContainText('Not possible yet');
    await expect(blocked).toContainText('Support has 2 members who are external.');
    await blocked.getByRole('button', { name: 'Review' }).click();
    await expect(page.getByRole('tab', { name: /Members/ })).toHaveAttribute('aria-selected', 'true');
    await expect(chip(page, 'External')).toBeChecked();
    expect(api.calls.some((call) => call.method === 'PATCH')).toBe(false);

    await page.goto(page.url().replace(`/groups/${support}?tab=members`, `/groups/${design}`));
    await page.getByRole('button', { name: 'Make it a security group' }).click();
    const make = page.getByRole('alertdialog', { name: 'Make Design a security group?' });
    await make.getByRole('button', { name: 'Add Security label' }).click();
    await toast(page, 'Design is now a security group. You can give it admin roles.');
    await expect(page.getByText('This is a security group')).toBeVisible();
    await page.getByRole('button', { name: 'Assign an admin role' }).click();
    await toast(page, 'Choose a role in Account › Admin roles, then pick Design as who gets it.');
  });

  test('access settings are shown, then edited and saved', async ({ page }) => {
    const api = await openAdminConsole(page, `/groups/${support}?tab=access`);
    await expect(page.getByRole('img', { name: `See conversations: People outside ${northwind.name}: Not allowed` })).toBeVisible();
    await expect(page.getByText('Admins can add external members')).toBeVisible();

    await page.getByRole('button', { name: 'Edit settings' }).click();
    await chip(page, 'Restricted').check();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await toast(page, 'Access settings saved. Support is now Restricted. External members already in the group stay until you remove them.');
    const saved = api.calls.find((call) => call.path === `/v1/admin/groups/${support}/access-settings`);
    expect(saved?.body).toMatchObject({ joinPolicy: 'anyone_can_ask', allowExternalMembers: false });
    await expect(page.getByRole('button', { name: 'Edit settings' })).toBeVisible();
  });

  test('members: filters with counts, role changes, email delivery and removal', async ({ page }) => {
    const api = await openAdminConsole(page, `/groups/${support}?tab=members`);
    await expect(memberRow(page, 'Amara Okafor')).toContainText('Daily summary');
    await expect(chip(page, 'Owners')).toHaveAccessibleName(/1/);
    await expect(chip(page, 'External')).toHaveAccessibleName(/2/);
    await expect(memberRow(page, 'help@paystack.example')).toContainText(`Outside ${northwind.name}`);
    const roleSaves = () => api.calls.filter((call) => call.method === 'PATCH' && call.path.startsWith(`/v1/admin/groups/${support}/members/`));
    await memberRow(page, 'Chidi Eze').getByRole('button', { name: /^Role of Chidi Eze in this group/ }).click();
    await expect(page.getByRole('menuitemradio', { name: 'Manager' })).toBeVisible();
    await expect(page.getByRole('menuitemradio', { name: 'Owner' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(memberRow(page, 'help@paystack.example').getByRole('button', { name: /^Role of/ })).toHaveCount(0);

    const kofi = memberRow(page, 'Kofi Mensah').getByRole('button', { name: /^Role of Kofi Mensah in this group/ });
    await expect(kofi).toHaveAccessibleName('Role of Kofi Mensah in this group: Manager');
    await kofi.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Manager' })).toBeChecked();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('menuitemradio', { name: 'Owner' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(roleSaves()).toHaveLength(0);

    await kofi.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('End');
    await expect(page.getByRole('menuitemradio', { name: 'Owner' })).toBeFocused();
    await page.keyboard.press('Enter');
    await toast(page, 'Kofi Mensah is now an owner of Support.');
    expect(roleSaves().map((call) => call.body)).toEqual([{ role: 'owner' }]);

    await page.getByRole('button', { name: 'Email delivery for Amara Okafor' }).click();
    const delivery = page.getByRole('dialog', { name: 'Email delivery for Amara' });
    await expect(delivery.getByRole('radio', { name: /Daily summary/ })).toBeChecked();
    await expect(delivery).toContainText('Amara can change this any time from a group message in Yahel Mail.');
    await delivery.getByRole('radio', { name: /Every email/ }).check();
    await delivery.getByRole('button', { name: 'Save' }).click();
    await toast(page, 'Amara now gets every email from Support.');
    await expect(memberRow(page, 'Amara Okafor')).not.toContainText('Daily summary');

    await page.getByRole('button', { name: 'Remove help@paystack.example' }).click();
    await page.getByRole('alertdialog', { name: 'Remove help@paystack.example from Support?' }).getByRole('button', { name: 'Remove' }).click();
    await toast(page, 'help@paystack.example removed from Support.');
    await expect(memberRow(page, 'help@paystack.example')).toHaveCount(0);
    expect(api.calls.find((call) => call.path === `/v1/admin/groups/${support}/members/bulk-remove`)?.body).toEqual({ subjects: ['external:help@paystack.example'] });
  });

  test('adding members picks people with one role; new members get every email', async ({ page }) => {
    const api = await openAdminConsole(page, `/groups/${design}`);
    await quick(page).getByRole('button', { name: 'Add members' }).click();
    const add = page.getByRole('dialog', { name: 'Add members to Design' });
    await expect(add).toContainText('Guests aren’t listed because Design doesn’t allow external members.');
    await expect(add).toContainText('They’ll get every email sent to the group.');
    await add.getByRole('searchbox', { name: 'Search people' }).fill('t');
    await add.getByRole('checkbox', { name: /Tunde Bakare/ }).click();
    await add.getByRole('radio', { name: 'Manager' }).check();
    await add.getByRole('button', { name: 'Add 1 member' }).click();
    await toast(page, '1 member added to Design.');
    expect(api.calls.find((call) => call.method === 'POST' && call.path === `/v1/admin/groups/${design}/members`)?.body).toEqual({ members: [{ email: `tunde@${northwind.domain}`, role: 'manager' }] });
    await expect(page.getByRole('tab', { name: /Members/ })).toContainText('3');
  });

  test('uploading a list checks the file first, then adds the rows that are ready', async ({ page }) => {
    const api = await openAdminConsole(page, `/groups/${support}`);
    await quick(page).getByRole('button', { name: 'Upload a list' }).click();
    const upload = page.getByRole('dialog', { name: 'Upload a list of members' });
    const csv = ['Member email,Role', `tunde@${northwind.domain},Member`, `priya@${northwind.domain},Manager`, `amara@${northwind.domain},Member`, `femi@${northwind.domain},`, 'ada.eze@mail.example,Member'].join('\n');
    await upload.getByLabel('CSV file of members').setInputFiles({ name: 'new-members.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });

    await expect(upload).toContainText('3 ready to add · 2 will be skipped');
    const rows = upload.getByRole('table', { name: 'Rows in the file' });
    await expect(rows.getByRole('row').filter({ hasText: 'amara@' })).toContainText('Already a member');
    await expect(rows.getByRole('row').filter({ hasText: 'femi@' })).toContainText('No one has this address');
    await expect(rows.getByRole('row').filter({ hasText: 'ada.eze@' })).toContainText('Ready, external');
    const dryRun = api.calls.find((call) => call.method === 'POST' && call.path === `/v1/admin/groups/${support}/members`);
    expect(dryRun).toBeTruthy();

    await upload.getByRole('button', { name: 'Add 3 members' }).click();
    await toast(page, '3 added to Support. 2 rows skipped.');
    expect(api.calls.filter((call) => call.method === 'POST' && call.path === `/v1/admin/groups/${support}/members`).at(-1)?.body).toEqual({
      members: [
        { email: `tunde@${northwind.domain}`, role: 'member' },
        { email: `priya@${northwind.domain}`, role: 'manager' },
        { email: 'ada.eze@mail.example', role: 'member' },
      ],
    });
  });

  test('a file without addresses is refused before anything is sent', async ({ page }) => {
    await openAdminConsole(page, `/groups/${support}?dialog=upload`);
    const upload = page.getByRole('dialog', { name: 'Upload a list of members' });
    await upload.getByLabel('CSV file of members').setInputFiles({ name: 'odd.csv', mimeType: 'text/csv', buffer: Buffer.from('Member email,Role\nnot an address,Member\n') });
    await expect(upload).toContainText('Row 2: this isn’t an email address.');
    await expect(upload.getByRole('button', { name: 'Upload' })).toBeDisabled();
  });

  test('deleting a group from its page returns to the list', async ({ page }) => {
    await openAdminConsole(page, `/groups/${finance}`);
    await page.getByRole('button', { name: 'Delete group' }).click();
    const remove = page.getByRole('alertdialog', { name: 'Delete Finance?' });
    await expect(remove).toContainText('Admin roles and policies that use this group stop applying.');
    await remove.getByRole('button', { name: 'Delete group' }).click();
    await toast(page, 'Finance deleted.');
    await expect(page.getByRole('heading', { level: 1, name: 'Groups' })).toBeVisible();
    await expect(row(page, 'Finance')).toHaveCount(0);
  });

  test('a group that doesn’t exist says so', async ({ page }) => {
    await openAdminConsole(page, '/groups/64f0000000000000000007ff');
    await expect(page.getByText('This group doesn’t exist any more, or you can’t see it.')).toBeVisible();
  });

  test('Inspect groups: three kinds of search, through other groups', async ({ page }) => {
    await openAdminConsole(page, '/groups/inspect');

    await page.getByRole('radio', { name: /Is someone in a group\?/ }).click();
    let search = page.getByRole('region', { name: 'Search 1', exact: true });
    await search.getByRole('searchbox', { name: 'Person' }).fill('priya');
    await search.getByRole('button', { name: /Priya Nair/ }).click();
    await search.getByRole('searchbox', { name: 'Group' }).fill('lagos');
    await search.getByRole('button', { name: /Lagos office/ }).click();
    await search.getByRole('button', { name: 'Check' }).click();
    await expect(search).toContainText('Priya Nair is a member of Lagos office, through Design.');
    await expect(search).toContainText('Role: Member (through Design)');

    search = page.getByRole('region', { name: 'Search 2', exact: true });
    await search.getByRole('radio', { name: /Which groups is someone in\?/ }).click();
    await search.getByRole('searchbox', { name: 'Person' }).fill('priya');
    await search.getByRole('button', { name: /Priya Nair/ }).click();
    await search.getByRole('button', { name: 'List groups' }).click();
    await expect(search).toContainText('3 groups for Priya Nair');
    await expect(search.getByRole('row').filter({ hasText: 'Lagos office' })).toContainText('Through Design');
    await search.getByRole('radio', { name: 'Direct only' }).check();
    await search.getByRole('button', { name: 'List groups' }).click();
    await expect(search).toContainText('2 groups for Priya Nair');

    search = page.getByRole('region', { name: 'Search 3', exact: true });
    await search.getByRole('radio', { name: /Who’s in a group\?/ }).click();
    await search.getByRole('searchbox', { name: 'Group' }).fill('lagos');
    await search.getByRole('button', { name: /Lagos office/ }).click();
    await search.getByRole('button', { name: 'List members' }).click();
    await expect(search).toContainText('4 people in Lagos office');
    await expect(page.getByRole('region', { name: 'Search 4', exact: true })).toBeVisible();
  });

  test('Inspect from a group’s page starts with that group', async ({ page }) => {
    await openAdminConsole(page, `/groups/${lagos}`);
    await quick(page).getByRole('link', { name: 'Inspect' }).click();
    const search = page.getByRole('region', { name: 'Search 1', exact: true });
    await expect(search).toContainText('Lagos office');
    await search.getByRole('button', { name: 'List members' }).click();
    await expect(search).toContainText('4 people in Lagos office');
    expect(everyone).toBeTruthy();
  });

  test('Inspect shows a long list of a person’s groups a page at a time', async ({ page }) => {
    const many = Array.from({ length: 60 }, (_, index) => {
      const n = String(index).padStart(2, '0');
      return { ...groups[3]!, _id: `64f0000000000000000017${n}`, name: `Team ${n}`, emailLocalPart: `team${n}`, email: `team${n}@${northwind.domain}` };
    });
    const seat = { subject: `user:${people.kofi.globalIdentityId}`, role: 'member' as const, delivery: 'each' as const };
    await openAdminConsole(page, '/groups/inspect', { groups: many, groupSeats: Object.fromEntries(many.map((one) => [one._id, [seat]])) });

    const search = page.getByRole('region', { name: 'Search 1', exact: true });
    await search.getByRole('radio', { name: /Which groups is someone in\?/ }).click();
    await search.getByRole('searchbox', { name: 'Person' }).fill('kofi');
    await search.getByRole('button', { name: /Kofi Mensah/ }).click();
    await search.getByRole('button', { name: 'List groups' }).click();
    await expect(search).toContainText('60 groups for Kofi Mensah');
    const found = search.getByRole('table').getByRole('row').filter({ has: page.getByRole('link') });
    await expect(found).toHaveCount(50);
    await search.getByRole('button', { name: 'Show more' }).click();
    await expect(found).toHaveCount(60);
    await expect(search.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  });

  test('Inspect shows a long list of members a page at a time', async ({ page }) => {
    const many: WorkspaceMemberDetails[] = Array.from({ length: 60 }, (_, index) => {
      const n = String(index).padStart(2, '0');
      return { ...people.kofi, _id: `64f0000000000000000009${n}`, globalIdentityId: `64f0000000000000000008${n}`, person: { ...people.kofi.person!, displayName: `Person ${n}`, firstName: 'Person', lastName: n, email: `person${n}@${northwind.domain}` } };
    });
    await openAdminConsole(page, '/groups/inspect', { members: [...Object.values(people), ...many], groupSeats: { [support]: many.map((one) => ({ subject: `user:${one.globalIdentityId}`, role: 'member', delivery: 'each' })) } });

    const search = page.getByRole('region', { name: 'Search 1', exact: true });
    await search.getByRole('radio', { name: /Who’s in a group\?/ }).click();
    await search.getByRole('searchbox', { name: 'Group' }).fill('support');
    await search.getByRole('button', { name: /Support/ }).click();
    await search.getByRole('button', { name: 'List members' }).click();
    await expect(search).toContainText('60 people in Support');
    const found = search.getByRole('table').getByRole('row').filter({ has: page.getByRole('link') });
    await expect(found).toHaveCount(50);
    await search.getByRole('button', { name: 'Show more' }).click();
    await expect(found).toHaveCount(60);
    await expect(search.getByRole('button', { name: 'Show more' })).toHaveCount(0);
  });
});
