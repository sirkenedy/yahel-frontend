import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { northwind } from './support/admin-console-fixtures';
import { requestId } from './support/api';

const cell = (page: Page, column: string, row: number) => page.getByRole('textbox', { name: `${column}, row ${row}` });

/** Types one person into row `row`; the address is suggested from the name. */
async function typePerson(page: Page, row: number, first: string, last: string, sendTo?: string) {
  await cell(page, 'First name', row).fill(first);
  await cell(page, 'Last name', row).fill(last);
  if (sendTo) await cell(page, 'Send sign-in details to', row).fill(sendTo);
}

const TYPE_AHEAD = 'The address check is type-ahead: a newer set of addresses replaces the request still on its way.';

test.describe('Admin console: Add people', () => {
  test('checks the address as it is typed, and offers free ones when it is taken', async ({ page, requestGuard }) => {
    requestGuard.allowCancelledRequests(TYPE_AHEAD);
    const api = await openAdminConsole(page, '/users/add');

    await typePerson(page, 1, 'Kofi', '');
    await expect(cell(page, 'Their new address', 1)).toHaveValue('kofi');
    const problem = page.getByRole('alert').filter({ hasText: `kofi@${northwind.domain} is taken.` });
    await expect(problem).toBeVisible();
    await problem.getByRole('button', { name: 'kofi1' }).click();
    await expect(cell(page, 'Their new address', 1)).toHaveValue('kofi1');
    await expect(page.getByRole('alert').filter({ hasText: 'is taken' })).toHaveCount(0);
    expect(api.calls.some((call) => call.method === 'POST' && call.path === '/v1/admin/members/address-availability')).toBe(true);
  });

  test('says when the domain isn’t verified', async ({ page, requestGuard }) => {
    requestGuard.allowCancelledRequests(TYPE_AHEAD);
    await openAdminConsole(page, '/users/add');
    // The domain stopped being verified after the page listed it.
    await page.route('**/api/v1/admin/members/address-availability', (route) => {
      const { addresses } = route.request().postDataJSON() as { addresses: { username: string; domain: string }[] };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { items: addresses.map(({ username, domain }) => ({ address: `${username}@${domain}`, available: false, code: 'DOMAIN_NOT_VERIFIED', suggestions: [] })) }, meta: { requestId } }) });
    });

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await expect(page.getByRole('alert').filter({ hasText: `${northwind.domain} isn’t a verified domain of your organisation. Choose another, or verify it in Domains.` })).toBeVisible();
  });

  test('refuses past the seat limit, saying how many seats are used', async ({ page, requestGuard }) => {
    requestGuard.allowCancelledRequests(TYPE_AHEAD);
    const api = await openAdminConsole(page, '/users/add', { seatLimit: 5 });

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await expect(page.getByText('You’ve used 5 of 5 seats, so there’s no room for these people. Free some seats first.')).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members')).toHaveLength(1);
  });

  test('creates the accounts and shows where each one’s sign-in details went', async ({ page, requestGuard }) => {
    requestGuard.allowCancelledRequests(TYPE_AHEAD);
    const api = await openAdminConsole(page, '/users/add');

    await typePerson(page, 1, 'Femi', 'Adebayo', 'femi.a@mail.example');
    await typePerson(page, 2, 'Kwame', '');
    await page.getByRole('button', { name: 'Add 2 people' }).click();

    await expect(page.getByRole('heading', { level: 1, name: '2 people added' })).toBeVisible();
    const list = page.getByRole('list', { name: 'People added' });
    await expect(list.getByText('Femi Adebayo')).toBeVisible();
    await expect(list.getByText('Sent to femi.a@mail.example')).toBeVisible();
    await expect(list.getByText('Sent to you')).toBeVisible();
    const created = api.calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members');
    expect(created.map((call) => call.body)).toEqual([
      {
        people: [
          { firstName: 'Femi', lastName: 'Adebayo', username: 'femi.adebayo', domain: northwind.domain, sendTo: 'femi.a@mail.example' },
          { firstName: 'Kwame', username: 'kwame', domain: northwind.domain },
        ],
      },
    ]);

    await page.getByRole('link', { name: 'Back to Users' }).click();
    await expect(page.getByText('Femi Adebayo', { exact: true }).first()).toBeVisible();
  });
});
