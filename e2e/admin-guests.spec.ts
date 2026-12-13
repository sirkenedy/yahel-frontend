import type { Download, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import type { AdminConsoleOptions } from './support/admin-console';
import type { WorkspaceMemberDetails } from '../packages/api-client/src/types';
import { guestAddressOf, ifeGuest, northwind, people } from './support/admin-console-fixtures';

/** The Guests board's two guests: Chidi, active, and Ife, invited and not named yet, beside the organisation's people. */
const withGuests = (more: AdminConsoleOptions = {}): AdminConsoleOptions => ({ members: [...Object.values(people), ifeGuest], ...more });
const open = (page: Page, more: AdminConsoleOptions = {}) => openAdminConsole(page, '/guests', withGuests(more));

const table = (page: Page) => page.getByRole('table', { name: 'Guests' });
const rows = (page: Page) => table(page).getByRole('row').filter({ has: page.getByRole('link') });
const row = (page: Page, text: string) => rows(page).filter({ hasText: text });
const chip = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) });
/** A status chip with its count, as drawn. */
const chipWithCount = (page: Page, name: string) => page.locator('label').filter({ has: chip(page, name) });
const inviteDialog = (page: Page) => page.getByRole('dialog', { name: 'Invite guests' });
const field = (page: Page) => inviteDialog(page).getByRole('textbox', { name: 'Email addresses' });
const inviteCalls = (calls: { method: string; path: string; body: unknown }[]) => calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members/guests/invite');

async function startInvite(page: Page, addresses: string) {
  await page.getByRole('button', { name: 'Invite guests' }).first().click();
  await field(page).fill(addresses);
  await field(page).press('Enter');
}

const downloaded = async (download: Promise<Download>) => {
  const file = await download;
  return { name: file.suggestedFilename(), text: Buffer.concat(await (await file.createReadStream()).toArray()).toString() };
};

test.describe('Admin console: Guests', () => {
  test('lists each guest with their guest ID and real email, counted, and is reached from the menu', async ({ page }) => {
    await openAdminConsole(page, '/users', withGuests());
    const menu = page.getByRole('navigation').getByRole('link', { name: 'Guests' });
    if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Show menu' }).first().click();
    await page.getByRole('navigation').getByRole('link', { name: 'Guests' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Guests' })).toBeVisible();
    await expect(page).toHaveURL(/\/u\/\d+\/guests$/);

    await expect(page.getByText('2 guests · 1 hasn’t accepted yet')).toBeVisible();
    await expect(rows(page)).toHaveCount(2);
    const chidi = row(page, 'Chidi Eze');
    await expect(chidi).toContainText('chidi.eze@partner.example');
    // Chidi is a guest from before guest IDs, so their row has no guest ID; Ife's has one.
    await expect(chidi).not.toContainText('Guest ID');
    await expect(chidi).toContainText('3 days ago');
    const ife = row(page, 'ife.balogun@studio.example');
    await expect(ife).toContainText('Invited');
    await expect(ife).toContainText(`Guest ID ${guestAddressOf('ife.balogun@studio.example')}`);
    await expect(ife).toContainText('Hasn’t accepted');
    await expect(chipWithCount(page, 'All')).toContainText('2');
    await expect(chipWithCount(page, 'Invited')).toContainText('1');
    await expect(chipWithCount(page, 'Suspended')).toContainText('0');
    // Users stay off this list: it keeps to guests.
    await expect(rows(page).filter({ hasText: 'kofi@northwind.example' })).toHaveCount(0);
  });

  test('filters by status and searches on the server, and offers every guest again', async ({ page }) => {
    await open(page);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await chip(page, 'Invited').click();
    await expect(rows(page)).toHaveCount(1);
    await expect(page).toHaveURL(/status=invited/);
    await chip(page, 'All').click();
    await page.getByRole('searchbox', { name: 'Search guests' }).fill('zainab');
    await expect(page.getByText('No guests match “zainab”')).toBeVisible();
    expect(asked.some((url) => new URL(url).pathname === '/api/v1/admin/members' && new URL(url).searchParams.get('type') === 'guest' && new URL(url).searchParams.get('search') === 'zainab')).toBe(true);
    await page.getByRole('button', { name: 'Show all guests' }).click();
    await expect(rows(page)).toHaveCount(2);
  });

  test('with no guests yet, says so and offers Invite guests', async ({ page }) => {
    await openAdminConsole(page, '/guests', { members: Object.values(people).filter((one) => one.type !== 'guest') });
    await expect(page.getByText('No guests yet')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Invite guests' })).toHaveCount(2);
  });

  test('flags addresses that can’t be guests before sending, then invites the rest, who appear as Invited', async ({ page }) => {
    const api = await open(page);
    await startInvite(page, `ada@client.example tunde@${northwind.domain} ola`);
    const problems = inviteDialog(page).getByRole('alert').filter({ hasText: '2 addresses can’t be invited' });
    await expect(problems).toContainText(`${northwind.domain} is one of your domains. Add them as a user instead.`);
    await expect(problems).toContainText('This isn’t a complete email address.');
    await expect(problems.getByRole('link', { name: 'Add as a user' })).toBeVisible();

    await expect(inviteDialog(page).getByRole('button', { name: 'Send invitation' })).toBeDisabled();
    expect(inviteCalls(api.calls)).toHaveLength(0);

    await problems.getByRole('button', { name: 'Remove them all' }).click();
    await field(page).fill('femi@acme.example');
    await field(page).press('Enter');
    await inviteDialog(page).getByRole('button', { name: 'Send 2 invitations' }).click();
    await expect(inviteDialog(page)).toBeHidden();
    await expect(page.getByText('2 invitations sent. They’ll show as Invited until they accept.')).toBeVisible();
    expect(inviteCalls(api.calls).map((call) => call.body)).toEqual([{ guests: [{ email: 'ada@client.example' }, { email: 'femi@acme.example' }] }]);

    await expect(rows(page)).toHaveCount(4);
    await expect(row(page, 'ada@client.example')).toContainText(`Guest ID ${guestAddressOf('ada@client.example')}`);
    await expect(row(page, 'ada@client.example')).toContainText('Invited');
    await expect(page.getByText('4 guests · 3 haven’t accepted yet')).toBeVisible();
  });

  test('keeps the addresses past the free guests with why, and says which were invited, already guests or external', async ({ page }) => {
    await open(page, { guestLimit: 3 });
    await startInvite(page, 'ife.balogun@studio.example femi@personal.example ada@client.example ola@client.example');
    await inviteDialog(page).getByRole('button', { name: 'Send 4 invitations' }).click();
    await expect(page.getByText('Invitation sent. They’ll show as Invited until they accept. ife.balogun@studio.example is already a guest, so the invitation was sent again. femi@personal.example already has a Yahel account, so they aren’t added as guests. They appear as External wherever you share with them.')).toBeVisible();
    // Only Ola is left, with why: Ada took the last free guest.
    await expect(inviteDialog(page).getByRole('list', { name: 'Addresses added' }).getByRole('listitem')).toHaveCount(1);
    await expect(inviteDialog(page).getByRole('list', { name: 'Addresses added' })).toContainText('ola@client.example');
    await expect(inviteDialog(page).getByRole('alert').filter({ hasText: '1 address can’t be invited' })).toContainText('You’ve used all your free guests: 5 for each paid seat.');
    await expect(rows(page)).toHaveCount(3);
    await expect(row(page, 'femi@personal.example')).toHaveCount(0);
  });

  test('says how many guests are allowed when another invitation took the last free ones at the same moment', async ({ page }) => {
    await open(page, { guestLimit: 3, guestLimitRace: 1 });
    await startInvite(page, 'ada@client.example');
    await inviteDialog(page).getByRole('button', { name: 'Send invitation' }).click();
    await expect(inviteDialog(page).getByText('No one was invited: you can have up to 3 guests, 5 for each paid seat, and you have 3.')).toBeVisible();
    await expect(inviteDialog(page).getByRole('list', { name: 'Addresses added' })).toContainText('ada@client.example');
    await expect(rows(page)).toHaveCount(2);
  });

  test('says an organisation without a verified domain can’t invite guests yet, and points to Domains', async ({ page }) => {
    await openAdminConsole(page, '/guests', withGuests({ domains: [] }));
    await startInvite(page, 'ada@client.example');
    await inviteDialog(page).getByRole('button', { name: 'Send invitation' }).click();
    await expect(inviteDialog(page).getByText('Your organisation has no verified domain yet, so it can’t invite guests. Add and verify a domain in Domains first.')).toBeVisible();
    await expect(inviteDialog(page).getByRole('link', { name: 'Go to Domains' })).toHaveAttribute('href', /\/u\/\d+\/domains$/);
  });

  test('downloads the guests with the status chosen as the server’s CSV', async ({ page }) => {
    const api = await open(page);
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Download guests' });
    await expect(dialog.getByText('2 guests, every status')).toBeVisible();
    await dialog.getByRole('radio', { name: /^Suspended/ }).click();
    await expect(dialog.getByText('No guests have this status.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Download', exact: true })).toBeDisabled();
    await dialog.getByRole('radio', { name: /^Invited/ }).click();

    const file = await downloaded(Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download 1 guest' }).click()]).then(([one]) => one));
    expect(file.name).toMatch(/^members-\d{4}-\d{2}-\d{2}\.csv$/);
    const lines = file.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toBe('First name,Last name,Guest ID,Email,Status,Last signed in,Added,Invited by');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`${guestAddressOf('ife.balogun@studio.example')},ife.balogun@studio.example,invited,`);
    expect(lines[1]).toMatch(/,Kofi Mensah$/);
    expect(api.calls.find((call) => call.path === '/v1/admin/members/export')).toBeDefined();
    await expect(page.getByText(`${file.name} is downloading.`)).toBeVisible();
  });

  test('suspends and removes selected guests, with no unit move or password reset', async ({ page }) => {
    const api = await open(page);
    await page.getByRole('checkbox', { name: 'Select Chidi Eze' }).check();
    const bar = page.getByRole('toolbar', { name: 'Actions for the selected guests' });
    await expect(bar).toContainText('1 guest selected');
    await expect(bar.getByRole('button', { name: 'Move to unit' })).toHaveCount(0);
    await expect(bar.getByRole('button', { name: 'Reset passwords' })).toHaveCount(0);

    await bar.getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('alertdialog', { name: 'Suspend 1 guest?' }).getByRole('button', { name: 'Suspend' }).click();
    await expect(page.getByText('1 guest is suspended and signed out everywhere.')).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/admin/members/bulk-suspend').map((call) => call.body)).toEqual([{ memberIds: [people.chidi._id] }]);

    await page.getByRole('checkbox', { name: 'Select ife.balogun@studio.example' }).check();
    await page.getByRole('toolbar', { name: 'Actions for the selected guests' }).getByRole('button', { name: 'Remove' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Remove ife.balogun@studio.example?' });
    await expect(confirm).toContainText('Their own email account isn’t affected, and you can invite them again later.');
    await confirm.getByRole('button', { name: 'Remove guest' }).click();
    await expect(page.getByText('1 guest was removed.')).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/admin/members/bulk-remove').map((call) => call.body)).toEqual([{ memberIds: [ifeGuest._id] }]);
  });

  test('opens a guest who hasn’t accepted, and sends their invitation again', async ({ page }) => {
    const api = await open(page);
    await row(page, 'ife.balogun@studio.example').getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'ife.balogun@studio.example' })).toBeVisible();
    await page.getByRole('button', { name: 'Resend sign-in details' }).click();
    await expect(page.getByText('Invitation sent again to ife.balogun@studio.example.')).toBeVisible();
    expect(inviteCalls(api.calls).map((call) => call.body)).toEqual([{ guests: [{ email: 'ife.balogun@studio.example' }] }]);
    expect(api.calls.some((call) => call.path.endsWith('/resend-invite'))).toBe(false);
  });

  test('suspends a guest and cancels an invitation from the guest’s page, on the member routes', async ({ page }) => {
    const api = await open(page);
    await row(page, 'Chidi Eze').getByRole('link').first().click();
    await page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click();
    await expect.poll(() => api.calls.some((call) => call.method === 'POST' && call.path === `/v1/admin/members/${people.chidi._id}/suspend`)).toBe(true);

    await page.goto(page.url().replace(/\/users\/[^/]+$/, `/users/${ifeGuest._id}`));
    await page.getByRole('button', { name: 'Cancel invitation' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel invitation' }).click();
    await expect.poll(() => api.calls.some((call) => call.method === 'DELETE' && call.path === `/v1/admin/members/${ifeGuest._id}/invite`)).toBe(true);
  });

  test('shows more guests a page at a time', async ({ page }) => {
    const many: WorkspaceMemberDetails[] = Array.from({ length: 60 }, (_, index) => {
      const email = `guest${String(index).padStart(2, '0')}@client.example`;
      return { ...structuredClone(ifeGuest), _id: `64f0000000000000000016${String(index).padStart(2, '0')}`, globalIdentityId: `64f0000000000000000017${String(index).padStart(2, '0')}`, person: { ...ifeGuest.person!, displayName: email, email } };
    });
    await openAdminConsole(page, '/guests', { members: [...Object.values(people), ...many] });
    await expect(rows(page)).toHaveCount(50);
    await expect(page.getByText('61 guests', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show more guests' }).click();
    await expect(rows(page)).toHaveCount(61);
    await expect(page.getByRole('button', { name: 'Show more guests' })).toHaveCount(0);
  });

  test('says when the list can’t be loaded, and tries again', async ({ page }) => {
    await openAdminConsole(page, '/users', withGuests());
    let failures = 0;
    // Ahead of the console's mock: the list's first page fails as a server error, and so does the app's one retry.
    await page.route(/\/api\/v1\/admin\/members\?/, (route) => {
      const asked = new URL(route.request().url()).searchParams;
      if (failures >= 2 || asked.get('type') !== 'guest' || !asked.has('page')) return route.fallback();
      failures += 1;
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'INTERNAL_ERROR', message: 'x' }, meta: { requestId: 'r' } }) });
    });
    await page.goto(page.url().replace(/\/users$/, '/guests'));
    await expect(page.getByText('Guests could not be loaded. Check your connection, then try again.')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(rows(page)).toHaveCount(2);
  });

  test('fits a tablet, upright and on its side, with the list and Invite guests', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Tablet sizes on the desktop project.');
    for (const viewport of [{ width: 768, height: 1024 }, { width: 1024, height: 768 }]) {
      await page.setViewportSize(viewport);
      await open(page);
      await expect(rows(page)).toHaveCount(2);
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(await sideways()).toBeLessThanOrEqual(0);
      await startInvite(page, 'ada@client.example a.very.long.address.for.a.guest@an-unusually-long-client-domain.example');
      await expect(inviteDialog(page).getByRole('list', { name: 'Addresses added' }).getByRole('listitem')).toHaveCount(2);
      expect(await sideways()).toBeLessThanOrEqual(0);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    }
  });

  test('shows who invited each guest, with actions on each row: quick icons on a computer, ⋮ everywhere', async ({ page, isMobile }) => {
    const api = await open(page);
    const ife = row(page, 'ife.balogun@studio.example');
    await expect(ife).toContainText('Kofi Mensah · Chat');
    await expect(row(page, 'Chidi Eze')).toContainText('—');
    const resend = ife.getByRole('button', { name: 'Resend invitation to ife.balogun@studio.example' });
    if (isMobile) await expect(resend).toBeHidden();
    else {
      await ife.hover();
      await expect(resend).toBeVisible();
      await resend.click();
      await expect(page.getByText('Invitation sent again to ife.balogun@studio.example.')).toBeVisible();
      expect(inviteCalls(api.calls).map((call) => call.body)).toEqual([{ guests: [{ email: 'ife.balogun@studio.example' }] }]);
    }
    await row(page, 'Chidi Eze').getByRole('button', { name: 'More actions for Chidi Eze' }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Reset password', 'Send email', 'Add to groups', 'Sign out everywhere', 'Suspend', 'Remove guest']);
    await page.getByRole('menuitem', { name: 'Remove guest' }).click();
    await page.getByRole('alertdialog', { name: 'Remove Chidi Eze?' }).getByRole('button', { name: 'Remove guest' }).click();
    await expect(rows(page)).toHaveCount(1);
    expect(api.calls.some((call) => call.method === 'DELETE' && call.path === `/v1/admin/members/${people.chidi._id}`)).toBe(true);
    await expect(page).toHaveURL(/\/guests$/);
  });

  test('in a small window, a mouse press on ⋮ opens its sheet and chooses nothing, though the sheet rises under the pointer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page);
    const more = row(page, 'Chidi Eze').getByRole('button', { name: 'More actions for Chidi Eze' });
    const button = (await more.boundingBox())!;
    const pointer = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    await page.mouse.move(pointer.x, pointer.y);
    await page.mouse.down();
    const sheet = page.getByRole('menu');
    await expect(sheet).toBeVisible();
    const drawn = (await sheet.boundingBox())!;
    expect(pointer.y).toBeGreaterThan(drawn.y);
    await page.mouse.up();
    await expect(page.getByRole('menuitem')).toHaveText(['Reset password', 'Send email', 'Add to groups', 'Sign out everywhere', 'Suspend', 'Remove guest']);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page.getByRole('menuitem', { name: 'Suspend' }).click();
    await expect(page.getByRole('alertdialog', { name: /Suspend/ })).toBeVisible();
  });

  test('sends a note with the invitation, and words another organisation’s domain', async ({ page }) => {
    const api = await open(page);
    await startInvite(page, 'bisi@brightlaw.example ada@client.example');
    await inviteDialog(page).getByRole('textbox', { name: /Note/ }).fill('Welcome to the Lagos project.');
    await inviteDialog(page).getByRole('button', { name: 'Send 2 invitations' }).click();
    await expect(inviteDialog(page).getByRole('alert').filter({ hasText: '1 address can’t be invited' })).toContainText('brightlaw.example belongs to another organisation on Yahel.');
    expect(inviteCalls(api.calls).map((call) => call.body)).toEqual([{ guests: [{ email: 'bisi@brightlaw.example' }, { email: 'ada@client.example' }], note: 'Welcome to the Lagos project.' }]);
  });

  test('adds selected guests to a group that takes outside members, emails them in Bcc and resends invitations', async ({ page }) => {
    const api = await open(page);
    for (const name of ['Chidi Eze', 'ife.balogun@studio.example']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    const bar = page.getByRole('toolbar', { name: 'Actions for the selected guests' });
    await expect(bar.getByRole('link', { name: 'Send email' })).toHaveAttribute('href', 'mailto:?bcc=chidi.eze%40partner.example,ife.balogun%40studio.example');

    await bar.getByRole('button', { name: 'Add to group' }).click();
    // Only Support takes outside members and isn't a security group.
    await expect(page.getByRole('menuitem')).toHaveText(['Support']);
    await page.getByRole('menuitem', { name: 'Support' }).click();
    await expect(page.getByText('1 guest added to Support.')).toBeVisible();
    const added = api.calls.filter((call) => call.method === 'POST' && /^\/v1\/admin\/groups\/[^/]+\/members$/.test(call.path));
    expect(added.map((call) => call.body)).toEqual([{ members: [{ email: 'chidi.eze@partner.example' }, { email: guestAddressOf('ife.balogun@studio.example') }] }]);

    for (const name of ['Chidi Eze', 'ife.balogun@studio.example']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    await page.getByRole('toolbar', { name: 'Actions for the selected guests' }).getByRole('button', { name: 'Resend invitations' }).click();
    await expect(page.getByText('Invitations sent again to 1 guest.')).toBeVisible();
    expect(inviteCalls(api.calls).map((call) => call.body)).toEqual([{ guests: [{ email: 'ife.balogun@studio.example' }] }]);
  });
});
