import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import type { AdminConsoleOptions } from './support/admin-console';
import { northwind } from './support/admin-console-fixtures';

type SetupId = NonNullable<AdminConsoleOptions['setup']>[number]['id'];
const allSteps: SetupId[] = ['account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail'];
/** Every step of Home's setup available, as on the Home boards, with `done` of them finished. */
const setupOf = (...done: SetupId[]) => allSteps.map((id) => ({ id, available: true, done: done.includes(id) }));
const noTrial = { plan: null, startedAt: null, endsAt: null, daysLeft: null, ended: false, convertedAt: null };

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** The side menu's Upgrade link: in view on a desktop, in the drawer on a phone. */
async function upgradeLink(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('button', { name: 'Show menu' }).click();
  return page.getByRole('navigation', { name: 'Admin console' }).getByRole('link', { name: /^Upgrade/ });
}

test.describe('Admin console: Home', () => {
  test('shows the dashboard’s numbers from one request', async ({ page }) => {
    const api = await openAdminConsole(page, '/');

    await expect(page.getByText(`${northwind.name} · ${northwind.domain}`)).toBeVisible();
    const users = card(page, 'Users');
    await expect(users.getByText('5 people · 2 invited')).toBeVisible();
    await expect(users.getByText('AO')).toBeVisible();
    await expect(users.getByText('KM')).toBeVisible();
    await expect(users.getByRole('link', { name: 'Reset a password' })).toHaveAttribute('href', /\/users$/);
    const domain = card(page, 'Domain');
    await expect(domain.getByText(northwind.domain)).toBeVisible();
    await expect(domain.getByText('Verified')).toBeVisible();
    await expect(domain.getByText('Off')).toBeVisible();
    await expect(domain.getByText('Not set up')).toBeVisible();
    const billing = card(page, 'Billing');
    await expect(billing.getByText('Free trial · 12 days left')).toBeVisible();
    await expect(billing.getByText('Yahel Business, 5 of 10 people. First payment: Not available yet.')).toBeVisible();
    await expect(billing).not.toContainText('₦');
    await expect(card(page, 'Security').getByText('2-step verification: 2 of 2 people')).toBeVisible();

    expect(api.calls.filter((call) => call.path === '/v1/admin/dashboard')).toHaveLength(1);
    expect(api.calls.some((call) => call.path.startsWith('/v1/admin/members'))).toBe(false);
  });

  test('counts only the steps that exist: 3 of 3 done, mail and protection coming soon', async ({ page }) => {
    await openAdminConsole(page, '/');

    await expect(page.getByRole('img', { name: '3 of 3 steps done' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Setup complete' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Setup steps' }).getByText('Coming soon')).toHaveCount(2);
    await expect(page.getByRole('region', { name: `Switch on mail for ${northwind.domain}` })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Switch on' })).toHaveCount(0);
  });

  test('with no step available yet, setup reads as complete, not as 0 steps left', async ({ page }) => {
    await openAdminConsole(page, '/', { setup: [] });

    await expect(page.getByRole('heading', { level: 2, name: 'Setup complete' })).toBeVisible();
    await expect(page.getByText('Everything’s in place. Nice work.')).toBeVisible();
    await expect(page.getByText(/0 steps left/)).toHaveCount(0);
  });

  test('names the plan being trialled, while the plan paid for is still free', async ({ page }) => {
    await openAdminConsole(page, '/');

    await expect(card(page, 'Billing').getByText(/^Yahel Business, /)).toBeVisible();
    await expect(card(page, 'Billing')).not.toContainText('Yahel Free');
  });

  test('names the plan paid for once there is no trial', async ({ page }) => {
    await openAdminConsole(page, '/', { billing: { status: 'active', plan: 'starter', trial: { ...noTrial, plan: 'business', ended: true } } });

    await expect(card(page, 'Billing').getByText('Yahel Starter', { exact: true })).toBeVisible();
    await expect(card(page, 'Billing')).not.toContainText('Yahel Business');
  });

  test('setup with 2 of 5 done asks to verify the domain', async ({ page }) => {
    await openAdminConsole(page, '/', { setup: setupOf('account', 'add_team') });

    await expect(page.getByRole('img', { name: '2 of 5 steps done' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: `Set up ${northwind.name}` })).toBeVisible();
    await expect(page.getByText('3 steps left · about 20 minutes')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Setup steps' }).getByText('To do')).toHaveCount(3);
  });

  test('setup with 3 of 5 done offers mail next, off with its reason', async ({ page }) => {
    await openAdminConsole(page, '/', { setup: setupOf('account', 'verify_domain', 'add_team') });

    await expect(page.getByRole('img', { name: '3 of 5 steps done' })).toBeVisible();
    await expect(page.getByText('2 steps left · about 15 minutes')).toBeVisible();
    const banner = page.getByRole('region', { name: `Switch on mail for ${northwind.domain}` });
    await expect(banner.getByRole('button', { name: 'Switch on mail' })).toBeDisabled();
    await expect(page.getByRole('list', { name: 'Setup steps' }).getByRole('button', { name: 'Switch on' })).toBeDisabled();
  });

  test('setup with every step done says so', async ({ page }) => {
    await openAdminConsole(page, '/', { setup: setupOf(...allSteps) });

    await expect(page.getByRole('img', { name: '5 of 5 steps done' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Setup complete' })).toBeVisible();
    await expect(page.getByText('Everything’s in place. Nice work.')).toBeVisible();
    await expect(page.getByRole('region', { name: `Switch on mail for ${northwind.domain}` })).toHaveCount(0);
  });

  test('the menu shows Upgrade with the trial’s days left, leading to Billing', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/');

    const upgrade = await upgradeLink(page, isMobile);
    await expect(upgrade).toContainText('Free trial · 12 days left');
    await upgrade.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Billing' })).toBeVisible();
    await expect(page.getByText(/Your free trial runs until /)).toBeVisible();
  });

  test('once the trial has ended, the menu and the Billing card say so', async ({ page, isMobile }) => {
    await openAdminConsole(page, '/', { billing: { status: 'trial_ended', trial: { ...noTrial, plan: 'business', daysLeft: 0, ended: true } } });

    await expect(card(page, 'Billing').getByText('Free trial ended')).toBeVisible();
    await expect(card(page, 'Billing').getByText(/^Yahel Business, /)).toBeVisible();
    await expect(card(page, 'Billing')).not.toContainText('days left');
    await expect(await upgradeLink(page, isMobile)).toContainText('Free trial ended');
  });

  test('a workspace with no trial yet is asked to start one, on every page', async ({ page }) => {
    await openAdminConsole(page, '/', { billing: { status: 'none', trial: noTrial }, subscriptionRequired: ['/v1/admin/dashboard', '/v1/admin/members'] });

    await expect(page.getByRole('heading', { level: 1, name: 'Billing' })).toBeVisible();
    await expect(page.getByText(`Setting up ${northwind.name} unlocks once your free trial starts.`)).toBeVisible();
    const start = page.getByRole('button', { name: 'Start your free trial' });
    await expect(start).toBeDisabled();
    await expect(start).toHaveAccessibleDescription('Starting your free trial here is coming soon.');
    await expect(page.getByRole('link', { name: /^Upgrade/ })).toHaveCount(0);

    await page.goto(page.url().replace(/\/$/, '/users'));
    await expect(page.getByRole('button', { name: 'Start your free trial' })).toBeVisible();
  });

  test('a 402 answer to an admin request shows the same screen', async ({ page }) => {
    const api = await openAdminConsole(page, '/', { subscriptionRequired: ['/v1/admin/dashboard'] });

    await expect(page.getByRole('button', { name: 'Start your free trial' })).toBeDisabled();
    await expect(page.getByText(`Setting up ${northwind.name} unlocks once your free trial starts.`)).toBeVisible();
    expect(api.calls.filter((call) => call.path === '/v1/admin/tenants/me')).toHaveLength(1);
  });
});
