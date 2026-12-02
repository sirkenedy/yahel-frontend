import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { generatedPassword, openAdminConsole } from './support/admin-console';
import { kofiAlias, northwind, people } from './support/admin-console-fixtures';

const kofi = `/users/${people.kofi._id}`;
const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const quick = (page: Page, name: string) => page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name });
const bodyOf = (api: Awaited<ReturnType<typeof openAdminConsole>>, method: string, path: string) => api.calls.filter((call) => call.method === method && call.path === path).map((call) => call.body);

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

  test('the alias limit is said plainly', async ({ page }) => {
    const thirty = Array.from({ length: 30 }, (_, n) => ({ ...kofiAlias, _id: `alias-${n}`, address: `kofi${n}@${northwind.domain}` }));
    await openAdminConsole(page, kofi, { aliases: { [people.kofi._id]: thirty } });

    await card(page, 'Addresses').getByRole('button', { name: 'Manage' }).click();
    const panel = page.getByRole('dialog', { name: 'Addresses for Kofi' });
    await panel.getByRole('textbox', { name: 'Add an alias' }).fill('one.more');
    await panel.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(panel.getByText('That’s the limit of 30 aliases.')).toBeVisible();
  });

  test('the Security tab shows the password, the switch and 2-step, and keeps the rest off', async ({ page }) => {
    const api = await openAdminConsole(page, `${kofi}?tab=security`);

    await expect(card(page, 'Password').getByText(/^Last changed /)).toBeVisible();
    const twoStep = card(page, '2-step verification');
    await expect(twoStep.getByText('On', { exact: true })).toBeVisible();
    await expect(twoStep.getByText(`${northwind.name} doesn’t require it yet.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Get backup codes' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Allow for 10 minutes' })).toBeDisabled();

    const ask = page.getByRole('switch', { name: 'Ask for a new password at next sign-in' });
    await expect(ask).not.toBeChecked();
    await ask.click();
    await expect(ask).toBeChecked();
    await expect(card(page, 'Password').getByText('On. They’ll pick a new one when they next sign in.')).toBeVisible();
    expect(bodyOf(api, 'PATCH', `/v1/admin/members/${people.kofi._id}/security`)).toEqual([{ requirePasswordChange: true }]);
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

  test('reset password: typed, with the strength meter, and only when strong', async ({ page }) => {
    const api = await openAdminConsole(page, kofi);

    await quick(page, 'Reset password').click();
    const dialog = page.getByRole('dialog', { name: 'Reset Kofi’s password' });
    await dialog.getByRole('radio', { name: /I’ll set it myself/ }).click();
    const field = dialog.getByRole('textbox', { name: 'New password' });
    await field.fill('Lagos2026');
    await expect(dialog.getByText('Almost · 9 characters')).toBeVisible();
    await dialog.getByRole('button', { name: 'Reset password' }).click();
    await expect(dialog.getByText('Use at least 8 characters with a capital, a lowercase letter, a number and a symbol.')).toBeVisible();
    await field.fill('Lagos2026!');
    await expect(dialog.getByText('Strong · 10 characters')).toBeVisible();
    await dialog.getByRole('button', { name: 'Reset password' }).click();

    await expect(dialog.getByText('Password reset. Kofi will choose their own when they next sign in. Share it with them privately.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Email it to them' })).toHaveCount(0);
    expect(bodyOf(api, 'POST', `/v1/admin/members/${people.kofi._id}/password-reset`)).toEqual([{ mode: 'set', password: 'Lagos2026!', requireChangeAtNextSignIn: true, signOutEverywhere: false }]);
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

  test('Recently deleted names each removed person, and Restore stays off', async ({ page }) => {
    const emeka = { ...structuredClone(people.ngozi), _id: '64f000000000000000000599', status: 'removed' as const, person: { ...people.ngozi.person!, displayName: 'Emeka Obi', firstName: 'Emeka', lastName: 'Obi', email: `emeka@${northwind.domain}` } };
    await openAdminConsole(page, '/users', { members: [...Object.values(people), emeka] });

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: /Recently deleted/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Recently deleted' });
    await expect(dialog.getByText('Emeka Obi')).toBeVisible();
    await expect(dialog.getByText(`emeka@${northwind.domain} · Days left to restore not available yet`)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Restore' })).toBeDisabled();
  });
});
