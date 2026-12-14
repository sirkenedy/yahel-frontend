import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { northwind, units } from './support/admin-console-fixtures';
import { requestId } from './support/api';

const cell = (page: Page, column: string, row: number) => page.getByRole('textbox', { name: `${column}, row ${row}` });

/** Types one person into row `row`; the address is suggested from the name. */
async function typePerson(page: Page, row: number, first: string, last: string, sendTo?: string) {
  await cell(page, 'First name', row).fill(first);
  await cell(page, 'Last name', row).fill(last);
  if (sendTo) await cell(page, 'Send sign-in details to', row).fill(sendTo);
}

test.describe('Admin console: Add people', () => {
  test('checks the address as it is typed, and offers free ones when it is taken', async ({ page }) => {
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

  test('says when the domain isn’t verified', async ({ page }) => {
    await openAdminConsole(page, '/users/add');
    // The domain stopped being verified after the page listed it.
    await page.route('**/api/v1/admin/members/address-availability', (route) => {
      const { addresses } = route.request().postDataJSON() as { addresses: { username: string; domain: string }[] };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { items: addresses.map(({ username, domain }) => ({ address: `${username}@${domain}`, available: false, code: 'DOMAIN_NOT_VERIFIED', suggestions: [] })) }, meta: { requestId } }) });
    });

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await expect(page.getByRole('alert').filter({ hasText: `${northwind.domain} isn’t a verified domain of your organisation. Choose another, or verify it in Domains.` })).toBeVisible();
  });

  test('refuses past the seat limit, saying how many seats are used', async ({ page }) => {
    const api = await openAdminConsole(page, '/users/add', { seatLimit: 5 });

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await expect(page.getByText('You’ve used 5 of 5 seats, so there’s no room for these people. Free some seats first.')).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members')).toHaveLength(1);
  });

  test('creates the accounts, shows each one’s credentials, and sends sign-in instructions with a new password each time', async ({ page }) => {
    const api = await openAdminConsole(page, '/users/add');

    await typePerson(page, 1, 'Femi', 'Adebayo', 'femi.a@mail.example');
    await typePerson(page, 2, 'Kwame', '');
    await page.getByRole('button', { name: 'Add 2 people' }).click();

    await expect(page.getByRole('heading', { level: 1, name: '2 people added' })).toBeVisible();
    await expect(page.getByText('Passwords are only shown on this page. If you leave before sharing one, reset that person’s password from their page.')).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members').map((call) => call.body)).toEqual([
      {
        // The unit the page opened on: the organisation itself.
        ouId: units.root._id,
        people: [
          { firstName: 'Femi', lastName: 'Adebayo', username: 'femi.adebayo', domain: northwind.domain, sendTo: 'femi.a@mail.example' },
          { firstName: 'Kwame', username: 'kwame', domain: northwind.domain },
        ],
      },
    ]);

    const list = page.getByRole('list', { name: 'People added' });
    const femi = list.getByRole('listitem', { name: 'Femi Adebayo' });
    await expect(femi.getByText('Instructions sent')).toBeVisible();
    await expect(femi.getByText('Sent to femi.a@mail.example · just now')).toBeVisible();

    const kwame = list.getByRole('listitem', { name: 'Kwame' });
    await expect(kwame.getByText('Not sent yet')).toBeVisible();
    await expect(kwame.getByText(`kwame@${northwind.domain}`)).toBeVisible();
    await expect(kwame.getByText('Temp-0002-Pw')).toBeHidden();
    await kwame.getByRole('button', { name: 'Show password' }).click();
    await expect(kwame.getByText('Temp-0002-Pw')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send sign-in instructions', exact: true })).toBeDisabled();

    const sendTo = kwame.getByRole('textbox', { name: 'Send sign-in instructions to' });
    const send = kwame.getByRole('button', { name: 'Send sign-in instructions to Kwame' });
    await sendTo.fill(`kwame.home@${northwind.domain}`);
    await send.click();
    await expect(kwame.getByRole('alert')).toHaveText(`They can’t open ${northwind.domain} mail until they sign in. Use an email they already have.`);
    await expect(kwame.getByText('Temp-0002-Pw')).toBeVisible();

    await sendTo.fill('kwame@mail.example');
    await send.click();
    await expect(page.getByText('Sign-in instructions sent to kwame@mail.example.')).toBeVisible();
    await expect(kwame.getByText('Sent to kwame@mail.example · just now')).toBeVisible();
    await expect(kwame.getByText('Instructions sent')).toBeVisible();
    await expect(kwame.getByText('Temp-0003-Pw')).toBeVisible();
    await expect(kwame.getByText('A new password was sent with the instructions. It replaces the earlier one, which no longer works.')).toBeVisible();

    await kwame.getByRole('button', { name: 'Send again' }).click();
    await expect(sendTo).toHaveValue('kwame@mail.example');
    await send.click();
    await expect(kwame.getByText('Temp-0004-Pw')).toBeVisible();
    await expect(kwame.getByText('Temp-0003-Pw')).toHaveCount(0);

    const sends = api.calls.filter((call) => call.method === 'POST' && call.path.endsWith('/sign-in-instructions'));
    expect(sends.map((call) => call.body)).toEqual([{ sendTo: `kwame.home@${northwind.domain}` }, { sendTo: 'kwame@mail.example' }, { sendTo: 'kwame@mail.example' }]);
    expect(new Set(sends.map((call) => call.path)).size).toBe(1);

    await page.getByRole('link', { name: 'Done' }).click();
    await expect(page.getByText('Femi Adebayo', { exact: true }).first()).toBeVisible();
  });

  test('a row’s own mistakes stop the batch before anything is sent', async ({ page }) => {
    const api = await openAdminConsole(page, '/users/add');

    await cell(page, 'Last name', 1).fill('Musa');
    await typePerson(page, 2, 'Kofi', 'Asante', 'kofi@example');
    await page.getByRole('button', { name: /^Add \d+ (person|people)$/ }).click();

    await expect(page.getByRole('alert').filter({ hasText: 'Add a first name for row 1.' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'Check the email for row 2: it needs a full domain, like name@example.com.' })).toBeVisible();
    expect(api.calls.filter((call) => call.method === 'POST' && call.path === '/v1/admin/members')).toHaveLength(0);
  });

  test('a refusal lands on the row the server names', async ({ page }) => {
    await openAdminConsole(page, '/users/add');
    // Taken between the last check and the create: the server names the row in `meta.rows`.
    await page.route('**/api/v1/admin/members', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Server said: VALIDATION_ERROR' }, meta: { rows: [{ index: 1, field: 'username', code: 'ADDRESS_UNAVAILABLE' }], requestId } }) })
        : route.fallback(),
    );

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await typePerson(page, 2, 'Kwame', '');
    await page.getByRole('button', { name: 'Add 2 people' }).click();

    await expect(page.getByRole('alert').filter({ hasText: `kwame@${northwind.domain} is taken.` })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: `femi.adebayo@${northwind.domain}` })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Add people' })).toBeVisible();
  });

  test('past the free trial’s seats, says how many it covers', async ({ page }) => {
    await openAdminConsole(page, '/users/add');
    await page.route('**/api/v1/admin/members', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'TRIAL_SEAT_LIMIT_EXCEEDED', message: 'Server said: TRIAL_SEAT_LIMIT_EXCEEDED' }, meta: { maxSeats: 10, requested: 11, requestId } }) })
        : route.fallback(),
    );

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await expect(page.getByText('The free trial covers up to 10 people. Adding more needs a paid subscription, which isn’t available yet.')).toBeVisible();
  });

  test('a refusal for want of a trial leads to Billing', async ({ page }) => {
    await openAdminConsole(page, '/users/add');
    // A 402 the console doesn't treat as "start your trial": the line says so and links to Billing.
    await page.route('**/api/v1/admin/members', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'PAYMENT_REQUIRED', message: 'Server said: PAYMENT_REQUIRED' }, meta: { requestId } }) })
        : route.fallback(),
    );

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    const line = page.getByRole('alert').filter({ hasText: 'Start your free trial in Billing to add people.' });
    await expect(line).toBeVisible();
    await expect(line.getByRole('link', { name: 'Go to Billing' })).toHaveAttribute('href', /\/billing$/);
  });

  test('before a trial starts, adding people asks for the trial, as every admin change does', async ({ page }) => {
    await openAdminConsole(page, '/users/add', { subscriptionRequired: ['/v1/admin/members'] });

    await typePerson(page, 1, 'Femi', 'Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await expect(page.getByRole('button', { name: 'Start your free trial' })).toBeVisible();
  });
});
