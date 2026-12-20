import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { exampleBackupCodes, generatedPassword, openAdminConsole } from './support/admin-console';
import { boardGroups, deletedPeople, groups, ifeGuest, kofiAlias, kofiSecurity, northwind, people, units } from './support/admin-console-fixtures';
import { securityLoaded } from './support/admin-console-screens';

const kofi = `/users/${people.kofi._id}`;
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const quick = (page: Page, name: string) => page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name });
const bodyOf = (api: Awaited<ReturnType<typeof openAdminConsole>>, method: string, path: string) => api.calls.filter((call) => call.method === method && call.path === path).map((call) => call.body);

/** How many lines an element's text takes on screen. */
const linesIn = (locator: ReturnType<Page['locator']>) =>
  locator.evaluate((one) => {
    const range = document.createRange();
    range.selectNodeContents(one);
    return new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.bottom))).size;
  });
/** Refuses every request to an admin path with the backend's error, ahead of the console's mock. */
const refuse = (page: Page, path: string, status: number, code: string) =>
  page.route(`**/api${path}`, (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code }, meta: { requestId: 'refused' } }) }));

test.describe('Admin console: a person’s page', () => {
  test('the header shows the name, address, status, role, unit and when they signed in', async ({ page }) => {
    await openAdminConsole(page, kofi);

    await expect(page.getByRole('heading', { level: 1, name: 'Kofi Mensah' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy address' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unit: Lagos office. Change unit' })).toBeVisible();
    await expect(page.getByText(/^Last signed in yesterday · Added /)).toBeVisible();
    await expect(card(page, 'Addresses').getByText('1 primary and 1 alias')).toBeVisible();
    await expect(card(page, 'Addresses').getByText(kofiAlias.address)).toBeVisible();
    await expect(card(page, 'Profile').getByText('kofi.mensah@mail.example')).toBeVisible();
    await expect(card(page, 'Profile').getByText('+234 802 555 0187')).toBeVisible();
  });

  test('moving someone to another unit shows what changes first, then moves them', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await page.getByRole('button', { name: 'Unit: Lagos office. Change unit' }).click();
    const panel = page.getByRole('dialog', { name: 'Move Kofi to another unit' });
    await expect(panel.getByText('Units decide which settings apply to someone.')).toBeVisible();
    await expect(panel.getByRole('radio', { name: /^Lagos office/ })).toContainText('Now');
    await panel.getByRole('radio', { name: /^Guests/ }).click();
    await expect(panel.getByRole('button', { name: 'Move', exact: true })).toBeDisabled();
    await panel.getByRole('radio', { name: /^Design team/ }).click();
    await expect(panel.getByText('You’ll see what changes for Kofi before anything moves.')).toBeVisible();
    await panel.getByRole('button', { name: 'Move to Design team' }).click();

    const confirm = page.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' });
    await expect(confirm.getByText('Northwind Studio › Lagos office', { exact: true })).toBeVisible();
    await expect(confirm.getByText('Northwind Studio › Lagos office › Design team', { exact: true })).toBeVisible();
    await expect(confirm.getByText('Kofi gets Design team’s settings and apps instead of Lagos office’s. Apps turned off in Design team stop working for them.')).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/ou`)).toEqual([]);
    await confirm.getByRole('button', { name: 'Move Kofi' }).click();

    await expect(page.getByText('Kofi Mensah moved to Design team. Changes can take up to 24 hours to reach everyone.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unit: Design team. Change unit' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/ou`)).toEqual([{ ouId: units.design._id }]);
  });

  test('cancelling the move confirmation moves no one', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await page.getByRole('button', { name: 'Unit: Lagos office. Change unit' }).click();
    await page.getByRole('radio', { name: /^Northwind Studio/ }).click();
    await page.getByRole('button', { name: 'Move to Northwind Studio' }).click();
    await page.getByRole('dialog', { name: 'Move Kofi Mensah to Northwind Studio?' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog', { name: 'Move Kofi Mensah to Northwind Studio?' })).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Move Kofi to another unit' })).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/ou`)).toEqual([]);
  });

  test('a refused move says why, and the person stays where they were', async ({ page }) => {
    await openAdminConsole(page, kofi);
    await refuse(page, `/v1/admin/members/${people.kofi._id}/ou`, 403, 'MEMBER_SELF_ACTION_FORBIDDEN');

    await page.getByRole('button', { name: 'Unit: Lagos office. Change unit' }).click();
    await page.getByRole('radio', { name: /^Design team/ }).click();
    await page.getByRole('button', { name: 'Move to Design team' }).click();
    await page.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' }).getByRole('button', { name: 'Move Kofi' }).click();
    await expect(page.getByText('You can’t do this to your own account here. Use your Yahel Account instead.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unit: Lagos office. Change unit' })).toBeVisible();
  });

  test('a guest stays in Guests', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.chidi._id}`);

    await page.getByRole('button', { name: 'Unit: Guests. Change unit' }).click();
    await expect(page.getByText('Guests always stay in the Guests unit.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('the Edit panel changes the name, the address and the profile', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await page.getByRole('button', { name: 'Edit name and address' }).click();
    const panel = page.getByRole('dialog', { name: 'Edit Kofi’s details' });
    await panel.getByRole('textbox', { name: 'Last name' }).fill('Asante');
    await panel.getByRole('textbox', { name: 'Address' }).fill('kofi.asante');
    await expect(panel.getByText('kofi@northwind.example keeps working as an alias, so no mail is lost. Chat can take up to a day to catch up.')).toBeVisible();
    await panel.getByRole('textbox', { name: /^Phone/ }).fill('');
    await panel.getByRole('textbox', { name: /^Department/ }).fill('Field operations');
    await panel.getByRole('button', { name: 'Save and change address' }).click();

    await expect(page.getByText('Saved. kofi@northwind.example is now an alias, so no mail is lost.')).toBeVisible();
    expect(bodyOf(api, 'PUT', `/v1/admin/members/${people.kofi._id}/primary-address`)).toEqual([{ username: 'kofi.asante', domain: northwind.domain }]);
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}`)).toEqual([{ lastName: 'Asante', profile: { contact: { phone: null }, employee: { department: 'Field operations' } } }]);
    await expect(page.getByRole('heading', { level: 1, name: 'Kofi Asante' })).toBeVisible();
    await expect(card(page, 'Addresses').getByText('1 primary and 2 aliases')).toBeVisible();
    await expect(card(page, 'Profile').getByText('Add a phone number')).toBeVisible();
  });

  test('a taken address offers free ones', async ({ page }) => {
    await openAdminConsole(page, kofi);

    await page.getByRole('button', { name: 'Edit name and address' }).click();
    const panel = page.getByRole('dialog', { name: 'Edit Kofi’s details' });
    await panel.getByRole('textbox', { name: 'Address' }).fill('tunde');
    await panel.getByRole('button', { name: 'Save and change address' }).click();
    await expect(panel.getByText('tunde@northwind.example is already in use.')).toBeVisible();
    await panel.getByRole('button', { name: 'Use tunde1@northwind.example' }).click();
    await expect(panel.getByRole('textbox', { name: 'Address' })).toHaveValue('tunde1');
  });

  test('the Aliases panel lists, adds and removes aliases', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await card(page, 'Addresses').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Addresses for Kofi' });
    await expect(panel.getByText('1 alias · Up to 30, free.')).toBeVisible();
    await expect(panel.getByText('Primary · signs in')).toBeVisible();

    await panel.getByRole('textbox', { name: 'Add an alias' }).fill('priya');
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('priya@northwind.example is already in use.')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Use priya1@northwind.example' })).toBeVisible();

    await panel.getByRole('textbox', { name: 'Add an alias' }).fill('hello');
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('2 aliases · Up to 30, free.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/aliases`).at(-1)).toEqual({ username: 'hello', domain: northwind.domain });

    await panel.getByRole('button', { name: `Remove ${kofiAlias.address}` }).click();
    await expect(page.getByText(`${kofiAlias.address} removed.`)).toBeVisible();
    await expect(panel.getByText('1 alias · Up to 30, free.')).toBeVisible();
  });

  test('the Groups panel saves the whole set of groups in one request, and the card shows it', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);
    const [everyone, lagos, design, support] = groups;
    const groupsCard = card(page, 'Groups');
    await expect(groupsCard.getByText('3 groups')).toBeVisible();
    await expect(groupsCard.getByText(everyone!.email)).toBeVisible();

    await groupsCard.getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Groups for Kofi' });
    await expect(panel.getByRole('checkbox', { name: /^Everyone/ })).toBeChecked();
    await panel.getByRole('checkbox', { name: /^Design/ }).check();
    await panel.getByRole('checkbox', { name: /^Everyone/ }).uncheck();
    await panel.getByRole('button', { name: 'Save 3 groups' }).click();

    await expect(page.getByText('Kofi is in 3 groups.')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const sent = bodyOf(api, 'PUT', `/v1/admin/members/${people.kofi._id}/groups`) as { groups: { groupId: string; role: string }[] }[];
    expect(sent).toHaveLength(1);
    expect([...sent[0]!.groups].sort((x, y) => x.groupId.localeCompare(y.groupId))).toEqual([
      { groupId: lagos!._id, role: 'owner' },
      { groupId: design!._id, role: 'member' },
      { groupId: support!._id, role: 'manager' },
    ]);
    await expect(groupsCard.getByText(design!.email)).toBeVisible();
    await expect(groupsCard.getByText(everyone!.email)).toHaveCount(0);
    await expect(groupsCard.getByText('3 groups')).toBeVisible();
  });

  test('the Groups card shows each role and the group a membership comes through, and the panel locks it with the reason', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.priya._id}`);
    const [, lagos] = groups;
    const groupsCard = card(page, 'Groups');
    await expect(groupsCard.getByText(`${lagos!.email} · through Design`)).toBeVisible();
    await expect(groupsCard.getByText('Member').first()).toBeVisible();

    await groupsCard.getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Groups for Priya' });
    await expect(panel.getByRole('checkbox', { name: /^Lagos office/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /^Lagos office/ })).toBeDisabled();
    await expect(panel.getByText('Groups marked “through” come from a group Priya is in, so they can’t be unticked here. Change that group instead.')).toBeVisible();
  });

  test('the Groups card says when someone is in no groups, and when their groups could not be loaded', async ({ page }) => {
    await openAdminConsole(page, kofi, { groupSeats: {} });
    await expect(card(page, 'Groups').getByText('Not in any groups yet.')).toBeVisible();

    await page.route(/\/api\/v1\/admin\/members\/[^/]+\/groups\?/, (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR', message: 'x' }, meta: { requestId: 'refused' } }) }));
    await page.reload();
    await expect(card(page, 'Groups').getByText('Their groups could not be loaded.')).toBeVisible();
    await expect(card(page, 'Groups').getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('a guest isn’t offered security groups or groups that don’t allow people from outside', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.chidi._id}`);
    await card(page, 'Groups').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Groups for Chidi' });
    await expect(panel.getByRole('checkbox', { name: /^Finance/ })).toBeDisabled();
    await expect(panel.getByText('finance@northwind.example · Guests can’t join security groups.')).toBeVisible();
    await expect(panel.getByRole('checkbox', { name: /^Design/ })).toBeDisabled();
    await expect(panel.getByText('design@northwind.example · This group doesn’t allow people from outside.')).toBeVisible();
    await expect(panel.getByRole('checkbox', { name: /^Support/ })).toBeChecked();
    await expect(panel.getByRole('checkbox', { name: /^Support/ })).toBeEnabled();
  });

  test('the Groups panel searches the groups and shows more on request', async ({ page }) => {
    const more = Array.from({ length: 51 }, (_, n) => ({ ...boardGroups[0]!, _id: `64f0000000000000000009${String(n).padStart(2, '0')}`, name: `Project ${String(n).padStart(2, '0')}`, email: `project${n}@northwind.example`, emailLocalPart: `project${n}` }));
    await openAdminConsole(page, kofi, { groups: [...boardGroups, ...more] });
    await card(page, 'Groups').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Groups for Kofi' });
    await expect(panel.getByRole('checkbox')).toHaveCount(50);
    await panel.getByRole('button', { name: 'Show more groups' }).click();
    await expect(panel.getByRole('checkbox')).toHaveCount(56);

    await panel.getByRole('searchbox', { name: 'Search groups' }).fill('fin');
    await expect(panel.getByRole('checkbox')).toHaveCount(1);
    await expect(panel.getByRole('checkbox', { name: /^Finance/ })).toBeVisible();
    await panel.getByRole('searchbox', { name: 'Search groups' }).fill('zzz');
    await expect(panel.getByText('No groups match that search.')).toBeVisible();
  });

  test('saving groups without 2-step verification says what to do', async ({ page }) => {
    await openAdminConsole(page, kofi);
    await page.route(`**/api/v1/admin/members/${people.kofi._id}/groups`, (route) =>
      route.request().method() === 'PUT' ? route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'MFA_REQUIRED', message: 'x' }, meta: { requestId: 'refused' } }) }) : route.fallback(),
    );
    await card(page, 'Groups').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Groups for Kofi' });
    await panel.getByRole('checkbox', { name: /^Design/ }).check();
    await panel.getByRole('button', { name: 'Save 4 groups' }).click();
    await expect(panel.getByText('This needs 2-step verification on your own account. Turn it on, sign in again, then try again.')).toBeVisible();
  });

  test('Cancel discards the ticks, and pressing Save twice sends one request', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);
    const path = `/v1/admin/members/${people.kofi._id}/groups`;
    await card(page, 'Groups').getByRole('button', { name: 'Manage' }).click();
    let panel = page.getByRole('dialog', { name: 'Groups for Kofi' });
    await panel.getByRole('checkbox', { name: /^Design/ }).check();
    await panel.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await card(page, 'Groups').getByRole('button', { name: 'Manage' }).click();
    panel = page.getByRole('dialog', { name: 'Groups for Kofi' });
    await expect(panel.getByRole('checkbox', { name: /^Design/ })).not.toBeChecked();
    expect(bodyOf(api, 'PUT', path)).toEqual([]);

    await panel.getByRole('checkbox', { name: /^Design/ }).check();
    await panel.getByRole('button', { name: 'Save 4 groups' }).dblclick();
    await expect(page.getByText('Kofi is in 4 groups.')).toBeVisible();
    expect(bodyOf(api, 'PUT', path)).toHaveLength(1);
  });

  test('the alias limit is said plainly', async ({ page }) => {
    const thirty = Array.from({ length: 30 }, (_, n) => ({ ...kofiAlias, _id: `alias-${n}`, address: `kofi${n}@${northwind.domain}` }));
    await openAdminConsole(page, kofi, { aliases: { [people.kofi._id]: thirty } });

    await card(page, 'Addresses').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Addresses for Kofi' });
    await panel.getByRole('textbox', { name: 'Add an alias' }).fill('one.more');
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('That’s the limit of 30 aliases.')).toBeVisible();
  });

  test('the Security tab shows the password, the switch, 2-step, keys, recovery details and devices', async ({ page }) => {
    const api = await openAdminConsole(page, `${kofi}?tab=security`);
    await securityLoaded(page);

    await expect(card(page, 'Password').getByText('Last changed', { exact: false })).toBeVisible();
    const twoStep = card(page, '2-step verification');
    await expect(twoStep.getByText('On', { exact: true })).toBeVisible();
    await expect(twoStep.getByText(`${northwind.name} doesn’t require it yet.`)).toBeVisible();
    await expect(twoStep.getByText('8 unused codes left.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Allow for 10 minutes' })).toBeDisabled();
    const keys = card(page, 'Passkeys and security keys');
    await expect(keys.getByText('2 keys')).toBeVisible();
    await expect(keys.getByRole('listitem')).toHaveText([/Passkey on iPhone\s*Added (12 Oct|Oct 12)/, /YubiKey 5\s*Added (3 Nov|Nov 3)/]);
    const recovery = card(page, 'Recovery details');
    await expect(recovery.getByText(kofiSecurity.recovery.email!)).toBeVisible();
    await expect(recovery.getByText(kofiSecurity.recovery.phone!)).toBeVisible();
    const devices = card(page, 'Signed-in devices');
    await expect(devices.getByText('3 devices')).toBeVisible();
    await expect(devices.getByRole('listitem')).toHaveText([/Chrome on Mac\s*Lagos · Active now/, /Yahel app on iPhone\s*Lagos · Yesterday/, /Safari on iPad\s*Abuja · 4 days ago/]);
    await expect(devices.getByRole('button', { name: 'Sign out everywhere' })).toBeEnabled();

    const ask = page.getByRole('switch', { name: 'Ask for a new password at next sign-in' });
    await expect(ask).not.toBeChecked();
    await ask.click();
    await expect(ask).toBeChecked();
    await expect(card(page, 'Password').getByText('On. They’ll pick a new one when they next sign in.')).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/security`)).toEqual([{ requirePasswordChange: true }]);
  });

  test('removing a passkey asks first, then the tab and the Users list follow', async ({ page }) => {
    const onlyKey = { ...structuredClone(people.kofi), twoStep: { enrolled: true, methods: ['passkey' as const], required: false } };
    const api = await openAdminConsole(page, `${kofi}?tab=security`, {
      members: [onlyKey, ...Object.values(people).filter((one) => one !== people.kofi)],
      security: { [people.kofi._id]: { ...structuredClone(kofiSecurity), backupCodesRemaining: 0, passkeys: [kofiSecurity.passkeys[1]!] } },
    });
    const keys = card(page, 'Passkeys and security keys');
    await keys.getByRole('button', { name: 'Remove YubiKey 5' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Remove YubiKey 5?' });
    await expect(dialog.getByText('It’s their only way to do 2-step verification, so 2-step turns off for Kofi.')).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'DELETE')).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Remove' }).click();

    await expect(page.getByText('YubiKey 5 was removed.')).toBeVisible();
    await expect(keys.getByText('None yet')).toBeVisible();
    await expect(card(page, '2-step verification').getByText('Off', { exact: true })).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'DELETE').map((call) => call.path)).toEqual([`/v1/admin/members/${people.kofi._id}/passkeys/${kofiSecurity.passkeys[1]!._id}`]);

    await page.getByRole('link', { name: 'Users', exact: true }).filter({ visible: true }).first().click();
    await expect(page.getByRole('row', { name: /Kofi Mensah/ })).toContainText('Off');
  });

  test('backup codes are confirmed first, shown once, copied together, and gone after Done', async ({ page, context, browserName }) => {
    // Only Chromium lets a test grant and read the clipboard; elsewhere the copy is checked by its label.
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const api = await openAdminConsole(page, `${kofi}?tab=security`);
    await securityLoaded(page);

    await page.getByRole('button', { name: 'Get backup codes' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Get new backup codes for Kofi?' });
    await expect(confirm.getByText('Kofi’s 8 current codes will stop working. Yahel emails their personal address to say so.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/backup-codes`)).toHaveLength(0);
    await confirm.getByRole('button', { name: 'Get new codes' }).click();
    const dialog = page.getByRole('dialog', { name: 'Backup codes for Kofi' });
    await expect(dialog.getByRole('list', { name: 'Backup codes' }).getByRole('listitem')).toHaveText(exampleBackupCodes);
    await expect(dialog.getByText('Getting new codes cancels these ones.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Copy all' }).click();
    if (browserName === 'chromium') {
      await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exampleBackupCodes.join('\n'));
    }
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(exampleBackupCodes[0]!)).toHaveCount(0);
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/backup-codes`)).toHaveLength(1);
  });

  test('backup codes stay off without an authenticator app, with the reason', async ({ page }) => {
    const passkeyOnly = { ...structuredClone(people.kofi), twoStep: { enrolled: true, methods: ['passkey' as const], required: false } };
    await openAdminConsole(page, `${kofi}?tab=security`, { members: [passkeyOnly, ...Object.values(people).filter((one) => one !== people.kofi)] });
    await securityLoaded(page);
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toHaveAccessibleDescription('Kofi needs an authenticator app first: backup codes stand in for its codes.');
  });

  test('recovery details are edited in their panel and saved at once', async ({ page }) => {
    const api = await openAdminConsole(page, `${kofi}?tab=security`);
    await securityLoaded(page);

    await page.getByRole('button', { name: 'Edit recovery details' }).click();
    const panel = page.getByRole('dialog', { name: 'Recovery details for Kofi' });
    const email = panel.getByRole('textbox', { name: 'Recovery email' });
    await expect(email).toHaveValue(kofiSecurity.recovery.email!);
    await email.fill(`kofi.home@${northwind.domain}`);
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel.getByText(`Use an address outside ${northwind.name}: this one stops working if the account does.`)).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/recovery`)).toHaveLength(0);

    await email.fill('kofi.home@mail.example');
    await panel.getByRole('textbox', { name: 'Recovery phone' }).fill('');
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByText('Kofi’s recovery details were saved. Yahel emails their recovery address to say so.')).toBeVisible();
    const recovery = card(page, 'Recovery details');
    await expect(recovery.getByText('kofi.home@mail.example')).toBeVisible();
    await expect(recovery.getByText('Not added')).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/recovery`)).toEqual([{ email: 'kofi.home@mail.example', phone: null }]);
  });

  test('your own Security tab can be read but not changed here, with the reason', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.amara._id}?tab=security`);
    const keys = card(page, 'Passkeys and security keys');
    const remove = keys.getByRole('button', { name: /^Remove / });
    await expect(remove).toBeDisabled();
    const reason = 'You can’t do this to your own account here. Use your Yahel Account instead.';
    await expect(remove).toHaveAccessibleDescription(reason);
    await expect(page.getByRole('button', { name: 'Edit recovery details' })).toHaveAccessibleDescription(reason);
  });

  test('the owner’s keys, recovery details and backup codes stay off for another administrator, with the reason', async ({ page }) => {
    const owner = { ...structuredClone(people.kofi), role: 'OWNER' as const };
    const amaraAdmin = { ...structuredClone(people.amara), role: 'ADMIN' as const };
    await openAdminConsole(page, `${kofi}?tab=security`, { members: [amaraAdmin, owner, ...Object.values(people).filter((one) => one !== people.amara && one !== people.kofi)] });
    await securityLoaded(page);
    const reason = 'The owner’s password and sign-ins can’t be changed here.';
    for (const name of ['Remove YubiKey 5', 'Edit recovery details', 'Get backup codes']) {
      await expect(page.getByRole('button', { name })).toBeDisabled();
      await expect(page.getByRole('button', { name })).toHaveAccessibleDescription(reason);
    }
  });

  test('a guest account’s Security tab works as a member’s: reset password, keys, recovery and codes', async ({ page }) => {
    const ife = { ...structuredClone(ifeGuest), status: 'active' as const, person: { ...ifeGuest.person!, displayName: 'Ife Balogun', firstName: 'Ife', lastName: 'Balogun' }, twoStep: { enrolled: true, methods: ['totp' as const, 'passkey' as const], required: false } };
    const api = await openAdminConsole(page, `/users/${ife._id}?tab=security`, { members: [...Object.values(people), ife] });

    await expect(card(page, 'Passkeys and security keys').getByText('Passkey on Mac')).toBeVisible();
    await expect(page.getByText('theirs to manage')).toBeHidden();
    for (const name of ['Remove Passkey on Mac', 'Edit recovery details', 'Get backup codes']) await expect(page.getByRole('button', { name })).toBeEnabled();
    await expect(page.getByRole('tabpanel', { name: 'Security' }).getByRole('button', { name: 'Sign out everywhere' })).toBeEnabled();

    await card(page, 'Password').getByRole('button', { name: 'Reset password' }).click();
    const dialog = page.getByRole('dialog', { name: 'Reset Ife’s password' });
    await dialog.getByRole('button', { name: 'Reset password' }).click();
    await expect(dialog.getByText(generatedPassword)).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${ife._id}/password-reset`)).toHaveLength(1);
  });

  test('a guest from before guest IDs signs in with their own account: the server says so and changes stay off', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.chidi._id}?tab=security`);
    await expect(page.getByRole('status').filter({ hasText: 'Chidi signs in with their own Yahel account' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toBeDisabled();
  });

  test('reset password: generated, shown once with Copy, then emailed once', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await quick(page, 'Reset password').click();
    const dialog = page.getByRole('dialog', { name: 'Reset Kofi’s password' });
    await expect(dialog.getByRole('switch', { name: 'Ask them to change it when they sign in' })).toBeChecked();
    await dialog.getByRole('switch', { name: 'Sign them out of every device' }).click();
    await dialog.getByRole('button', { name: 'Reset password' }).click();

    await expect(dialog.getByText(generatedPassword)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Copy' })).toBeVisible();
    await expect(dialog.getByText('Password reset. Kofi will choose their own when they next sign in. They’re signed out everywhere.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/password-reset`)).toEqual([{ mode: 'generate', requireChangeAtNextSignIn: true, signOutEverywhere: true }]);

    await dialog.getByRole('button', { name: 'Email it to them' }).click();
    await expect(page.getByText('New password sent to Kofi’s personal email. It isn’t stored anywhere else.')).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/password-reset/reset-${people.kofi._id}/email`)).toEqual([{ sendTo: 'personal_email' }]);
  });

  test('reset password: typed, with the strength meter, and only with 8 or more characters', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await quick(page, 'Reset password').click();
    const dialog = page.getByRole('dialog', { name: 'Reset Kofi’s password' });
    await dialog.getByRole('radio', { name: /I’ll set it myself/ }).click();
    const field = dialog.getByRole('textbox', { name: 'New password' });
    await expect(dialog.getByText('8 characters or more. A short phrase like “sunny mango river 42” is easy to remember and hard to guess.')).toBeVisible();
    await field.fill('lagos26');
    await expect(dialog.getByText('Too weak · 7 characters')).toBeVisible();
    await dialog.getByRole('button', { name: 'Reset password' }).click();
    await expect(dialog.getByText('Use 8 or more characters.')).toBeVisible();
    await field.fill('sunny mango river 42');
    await expect(dialog.getByText('Strong · 20 characters')).toBeVisible();
    await dialog.getByRole('button', { name: 'Reset password' }).click();

    await expect(dialog.getByText('Password reset. Kofi will choose their own when they next sign in. Share it with them privately.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Email it to them' })).toHaveCount(0);
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/password-reset`)).toEqual([{ mode: 'set', password: 'sunny mango river 42', requireChangeAtNextSignIn: true, signOutEverywhere: false }]);
  });

  test('reset password and sign out stay off for yourself, with the reason', async ({ page }) => {
    await openAdminConsole(page, `/users/${people.amara._id}`);

    await expect(quick(page, 'Reset password')).toBeDisabled();
    await expect(quick(page, 'Reset password')).toHaveAccessibleDescription('You can’t do this to your own account here. Use your Yahel Account instead.');
    await expect(quick(page, 'Sign out everywhere')).toBeDisabled();
  });

  test('the owner’s password and sign-ins stay off for another administrator, with the reason', async ({ page }) => {
    const owner = { ...structuredClone(people.kofi), role: 'OWNER' as const };
    const amaraAdmin = { ...structuredClone(people.amara), role: 'ADMIN' as const };
    await openAdminConsole(page, kofi, { members: [amaraAdmin, owner, ...Object.values(people).filter((one) => one !== people.amara && one !== people.kofi)] });

    const reason = 'The owner’s password and sign-ins can’t be changed here.';
    await expect(quick(page, 'Reset password')).toBeDisabled();
    await expect(quick(page, 'Reset password')).toHaveAccessibleDescription(reason);
    await expect(quick(page, 'Sign out everywhere')).toHaveAccessibleDescription(reason);
    await page.getByRole('tab', { name: 'Security' }).click();
    await expect(page.getByRole('switch', { name: 'Ask for a new password at next sign-in' })).toBeDisabled();
  });

  test('sign out everywhere asks first', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await quick(page, 'Sign out everywhere').click();
    const dialog = page.getByRole('alertdialog', { name: 'Sign Kofi out everywhere?' });
    await expect(dialog).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/sign-out`)).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Sign out everywhere' }).click();
    await expect(page.getByText('Kofi is signed out on every device.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/sign-out`)).toHaveLength(1);
  });

  test('the invited banner says where the sign-in details went, with Resend', async ({ page }) => {
    const api = await openAdminConsole(page, `/users/${people.tunde._id}`);

    await expect(page.getByText('Tunde hasn’t signed in yet', { exact: true })).toBeVisible();
    await expect(page.getByText('Sign-in details went to tunde.bakare@mail.example.')).toBeVisible();
    await expect(quick(page, 'Reset password')).toHaveAccessibleDescription('Tunde hasn’t signed in yet, so there is no password to reset. Resend their sign-in details instead.');
    await page.getByRole('button', { name: 'Resend sign-in details' }).click();
    await expect(page.getByText('Sign-in details sent to Tunde again.')).toBeVisible();
    expect(api.calls.some((call) => call.method === 'POST' && call.path === `/v1/admin/members/${people.tunde._id}/resend-invite`)).toBe(true);
  });

  test('a manager who has left reads “Former member”', async ({ page }) => {
    const ngozi = structuredClone(people.ngozi);
    ngozi.profile.employee.manager = { memberId: 'gone', isFormerMember: true, displayName: 'Emeka Obi', email: null };
    await openAdminConsole(page, `/users/${ngozi._id}`, { members: [...Object.values(people).filter((one) => one._id !== ngozi._id), ngozi] });

    await expect(card(page, 'Profile').getByText('Emeka Obi · Former member')).toBeVisible();
  });

  test('Recently deleted shows the days left and restores someone, wording a refusal', async ({ page }) => {
    const removedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const emeka = { ...structuredClone(people.ngozi), _id: '64f000000000000000000599', status: 'removed' as const, removedAt: removedAt.toISOString(), restorableUntil: new Date(removedAt.getTime() + 20 * 24 * 60 * 60 * 1000).toISOString(), person: { ...people.ngozi.person!, displayName: 'Emeka Obi', firstName: 'Emeka', lastName: 'Obi', email: `emeka@${northwind.domain}` } };
    const api = await openAdminConsole(page, '/users', { members: [...Object.values(people), emeka] });
    await refuse(page, `/v1/admin/members/${emeka._id}/restore`, 402, 'SEAT_LIMIT_REACHED');

    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: /Recently deleted/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await expect(dialog.getByText(`emeka@${northwind.domain} · 17 days left to restore`)).toBeVisible();
    await dialog.getByRole('button', { name: 'Restore Emeka Obi' }).click();
    await expect(page.getByText('Every paid seat is taken, so they can’t be brought back. Free a seat or add seats in Billing first.')).toBeVisible();

    await page.unroute(`**/api/v1/admin/members/${emeka._id}/restore`);
    await dialog.getByRole('button', { name: 'Restore Emeka Obi' }).click();
    await expect(page.getByText('Emeka Obi was restored.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${emeka._id}/restore`)).toHaveLength(1);
    await expect(dialog.getByText('Emeka Obi')).toHaveCount(0);
  });

  test('deletes in three steps, with archive and moving data coming soon, and Undo brings them back', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await page.getByRole('button', { name: 'Remove user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Kofi Mensah' });
    await expect(dialog.getByRole('region', { name: 'Archive user' })).toContainText('Coming soon');
    await expect(dialog.getByRole('button', { name: 'Archive user' })).toHaveAttribute('aria-disabled', 'true');
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Continue to delete' }).click();

    await expect(dialog.getByRole('switch', { name: 'Move their data before deleting' })).toBeDisabled();
    const confirm = dialog.getByRole('button', { name: 'Delete Kofi' });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('checkbox', { name: 'I understand Kofi’s account will be deleted, and anything not moved to someone else is deleted for good after 20 days, including their mail and files.' }).check();
    await confirm.click();

    await expect(dialog.getByText('Kofi Mensah’s account is being deleted')).toBeVisible();
    await expect(dialog.getByText('Deleting', { exact: true })).toBeVisible();
    await expect(dialog).toContainText('Their data is deleted for good after 20 days. Until then you can restore them from Recently deleted on the Users page.');
    await expect(dialog).toContainText('Nothing was moved. Restore them within 20 days if you need anything they owned.');
    await dialog.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Kofi was restored.')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(api.calls.filter((call) => call.path === `/v1/admin/members/${people.kofi._id}` && call.method === 'DELETE')).toHaveLength(1);
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/restore`)).toHaveLength(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Kofi Mensah' })).toBeVisible();
  });

  test('the delete dialog keeps the board’s 860 px width on a 2560 px screen', async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await openAdminConsole(page, kofi);
    await page.getByRole('button', { name: 'Remove user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Kofi Mensah' });
    await expect(dialog.getByRole('button', { name: 'Continue to delete' })).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box?.width).toBe(860);
    expect(Math.round(box!.x + box!.width / 2)).toBe(1280);
    await dialog.getByRole('button', { name: 'Continue to delete' }).click();
    expect((await dialog.boundingBox())?.width).toBe(860);
  });

  test('an email-only guest is “this user” on a phone: no address in the buttons, one-line head, nothing wraps or overflows', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openAdminConsole(page, `/users/${ifeGuest._id}`, { members: [...Object.values(people), ifeGuest] });
    await page.getByRole('button', { name: 'Remove user' }).click();
    const dialog = page.getByRole('dialog', { name: 'ife.balogun@studio.example' });
    const fits = async () => {
      const overflow = await dialog.evaluate((one) => ({ scroll: one.scrollWidth, client: one.clientWidth, right: one.getBoundingClientRect().right }));
      expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
      expect(overflow.right).toBeLessThanOrEqual(375);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      for (const button of await dialog.getByRole('button').all()) {
        await expect(button).not.toContainText('@');
        expect(await linesIn(button), `${await button.textContent()} stays on one line`).toBeLessThanOrEqual(1);
      }
      expect(await linesIn(dialog.getByRole('heading', { name: 'ife.balogun@studio.example' }))).toBe(1);
      expect(await linesIn(dialog.getByText(ifeGuest.person!.email!, { exact: true }))).toBe(1);
    };

    await expect(dialog.getByRole('region', { name: 'Delete user' })).toContainText('This user can’t sign in to anything');
    await expect(dialog).not.toContainText('ife.balogun@studio.example can’t');
    await fits();
    await dialog.getByRole('button', { name: 'Continue to delete' }).click();
    await expect(dialog.getByRole('button', { name: 'Delete user', exact: true })).toBeVisible();
    await expect(dialog.getByRole('checkbox', { name: /^I understand this user’s account will be deleted/ })).toBeVisible();
    await fits();
  });

  test('an email-only user stays “this user” through to What happens next, with their Invited status a chip on the head', async ({ page }) => {
    const onlyAddress = { ...structuredClone(ifeGuest), _id: '64f00000000000000000059b', globalIdentityId: '64f00000000000000000069b', type: 'internal' as const, role: 'MEMBER' as const, ou: people.kofi.ou, ouPath: people.kofi.ouPath };
    await openAdminConsole(page, `/users/${onlyAddress._id}`, { members: [...Object.values(people), onlyAddress] });
    await page.getByRole('button', { name: 'Remove user' }).click();
    const dialog = page.getByRole('dialog', { name: 'ife.balogun@studio.example' });

    const chip = await dialog.getByText('Invited', { exact: true }).evaluate((one) => {
      const fill = (element: Element) => getComputedStyle(element).backgroundColor;
      let band = one.parentElement;
      while (band && ['rgba(0, 0, 0, 0)', 'transparent'].includes(fill(band))) band = band.parentElement;
      return { chip: fill(one), band: band ? fill(band) : null };
    });
    expect(chip.chip).not.toBe(chip.band);

    await dialog.getByRole('button', { name: 'Continue to delete' }).click();
    await dialog.getByRole('checkbox', { name: /^I understand this user’s account/ }).check();
    await dialog.getByRole('button', { name: 'Delete user', exact: true }).click();
    await expect(dialog.getByText('This user’s account is being deleted')).toBeVisible();
    await expect(dialog).toContainText('This user is signed out everywhere and can’t sign in from now on');
    await expect(dialog).not.toContainText('ife.balogun@studio.example’s');
    await expect(dialog).not.toContainText('ife.balogun@studio.example is');
  });

  test('a deleted person’s page says so, offers only Restore, and Restore brings them back', async ({ page }) => {
    const emeka = deletedPeople.emeka;
    const api = await openAdminConsole(page, `/users/${emeka._id}`, { members: [...Object.values(people), emeka] });

    await expect(page.getByRole('heading', { level: 1, name: 'Emeka Obi' })).toBeVisible();
    await expect(page.getByText('Deleted', { exact: true })).toBeVisible();
    await expect(page.getByText(/^\d+ days left to restore$/)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Emeka was deleted' })).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'Quick actions' })).toHaveCount(0);
    for (const name of ['Edit name and address', 'Remove user', 'Manage', 'Change', 'Edit', /^Unit: /])
      await expect(page.getByRole('button', { name })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Security' })).toHaveCount(0);

    await refuse(page, `/v1/admin/members/${emeka._id}/restore`, 402, 'SEAT_LIMIT_REACHED');
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByText('Every paid seat is taken, so they can’t be brought back. Free a seat or add seats in Billing first.')).toBeVisible();

    await page.unroute(`**/api/v1/admin/members/${emeka._id}/restore`);
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect(page.getByText('Emeka was restored.')).toBeVisible();
    expect(bodyOf(api, 'POST', `/v1/admin/members/${emeka._id}/restore`)).toHaveLength(1);
    await expect(page.getByRole('toolbar', { name: 'Quick actions' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove user' })).toBeVisible();
  });
});
