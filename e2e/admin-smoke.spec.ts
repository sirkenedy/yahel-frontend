import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { northwind, people } from './support/admin-console-fixtures';

test.describe('Admin console', () => {
  test('Home loads for the workspace’s administrator', async ({ page }) => {
    await openAdminConsole(page, '/');

    await expect(page.getByRole('heading', { level: 1, name: 'Welcome, Amara' })).toBeVisible();
    await expect(page.getByText(`${northwind.name} · ${northwind.domain}`)).toBeVisible();
    await expect(page.getByText('Add your team')).toBeVisible();
  });

  test('the Users list loads everyone in the organisation', async ({ page }) => {
    await openAdminConsole(page, '/users');

    await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible();
    await expect(page.getByText(`5 people in ${northwind.name}`)).toBeVisible();
    for (const member of Object.values(people).filter((one) => one.type === 'internal')) await expect(page.getByText(member.person!.displayName!, { exact: true }).first()).toBeVisible();
  });

  test('a person’s page loads', async ({ page }) => {
    const api = await openAdminConsole(page, `/users/${people.kofi._id}`);

    await expect(page.getByRole('heading', { level: 1, name: 'Kofi Mensah' })).toBeVisible();
    await expect(page.getByText(people.kofi.person!.email!).first()).toBeVisible();
    expect(api.calls.some((call) => call.path === `/v1/admin/members/${people.kofi._id}`)).toBe(true);
  });
});
