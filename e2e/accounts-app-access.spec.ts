import { expect, test } from './support/test';
import type { Page } from '@playwright/test';
import { accountsUrl, visit } from './support/accounts';
import { appCallback, mockApi, outsideApps } from './support/api';
import type { MockApi, OutsideApp } from './support/api';
import { forApp, openAppAccess, personalAccount, signInForApp, workAccount } from './support/app-access';

/** The app's own pages answer here, so every engine lands somewhere once it is sent back. */
const stubAppSites = (page: Page) => page.route(/^https:\/\/[a-z]+\.example\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>App</title>' }));
const callsTo = (api: MockApi, app: OutsideApp, action: 'approve' | 'deny' | 'decision') => api.calls.filter((call) => call.path === `/v1/oauth2/requests/${app.id}/${action}`);
const leftFor = async (page: Page, address: string) => {
  await page.waitForURL((url) => url.origin !== accountsUrl);
  expect(page.url()).toBe(address);
};

test.describe('accounts: signing in to an outside app', () => {
  test.beforeEach(async ({ page }) => {
    await stubAppSites(page);
  });

  test('an app that asks only to sign in shows what it gets, and Continue lets it in with nothing ticked', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.signInOnly;
    await visit(page, forApp(app));
    await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
    await expect(page.getByText(/Before you use Kanban Cloud, you can read its/)).toBeVisible();
    await expect(page.getByRole('link', { name: /^privacy policy/ })).toHaveAttribute('href', app.app.privacyPolicyUrl);

    await openAppAccess(page, app, 'Sign in to Kanban Cloud');
    await expect(page.getByText('If you continue, Yahel shares this with Kanban Cloud:')).toBeVisible();
    await expect(page.getByText(`Your email address, ${personalAccount.email}`)).toBeVisible();
    await expect(page.getByText('Your language, English (Nigeria)')).toBeVisible();
    await expect(page.getByText('Checked by Yahel')).toBeVisible();

    await page.getByRole('button', { name: 'Continue' }).click();
    await leftFor(page, appCallback(app, 'code=e2e-code&state=e2e-state&iss=yahel'));
    expect(callsTo(api, app, 'approve').map((call) => call.body)).toEqual([{ scopes: [] }]);
  });

  test('the app’s name opens who makes it', async ({ page }) => {
    await mockApi(page);
    await openAppAccess(page, outsideApps.signInOnly, 'Sign in to Kanban Cloud');

    await page.getByRole('button', { name: 'Kanban Cloud' }).click();
    const details = page.getByRole('dialog', { name: 'Kanban Cloud' });
    await expect(details.getByText('support@kanbancloud.example')).toBeVisible();
    await expect(details.getByRole('link', { name: /kanbancloud\.example/ })).toHaveAttribute('href', 'https://kanbancloud.example/');
    await expect(details.getByText('March 2026')).toBeVisible();
    await details.getByRole('button', { name: 'Close' }).first().click();
    await expect(details).toBeHidden();
  });

  test('consent sends only the boxes ticked', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.several;
    await openAppAccess(page, app, 'Kanban Cloud wants access to your Yahel Account');
    await expect(page.getByText(/^Nothing ticked\./)).toBeVisible();

    await page.getByRole('checkbox', { name: 'See, change and delete only the Drive files you use with this app' }).check();
    await expect(page.getByRole('checkbox', { name: 'Select all' })).toBeChecked({ indeterminate: true });
    await expect(page.getByText(/^Nothing ticked\./)).toBeHidden();
    await page.getByRole('button', { name: 'Continue' }).click();

    await leftFor(page, appCallback(app, 'code=e2e-code&state=e2e-state&iss=yahel'));
    expect(callsTo(api, app, 'approve').map((call) => call.body)).toEqual([{ scopes: ['drive.file'] }]);
  });

  test('Select all ticks every box', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.several;
    await openAppAccess(page, app, 'Kanban Cloud wants access to your Yahel Account');

    await page.getByRole('checkbox', { name: 'Select all' }).check();
    await page.getByRole('button', { name: 'Continue' }).click();

    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(callsTo(api, app, 'approve').map((call) => call.body)).toEqual([{ scopes: ['calendar.read', 'calendar.write', 'drive.file'] }]);
  });

  test('an app that has some access asks only for the rest, and says what it has', async ({ page }) => {
    const app = outsideApps.several;
    const api = await mockApi(page, { oauthGrants: { [personalAccount.email]: { [app.clientId]: ['openid', 'email', 'profile', 'calendar.read'] } } });
    await openAppAccess(page, app, 'Kanban Cloud wants more access to your Yahel Account');

    const asked = page.getByRole('list', { name: 'New permissions' });
    await expect(asked.getByRole('checkbox')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Kanban Cloud already has some access' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('See your calendars and events')).toBeVisible();

    await page.getByRole('checkbox', { name: 'Create, change and delete events in your calendars' }).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(callsTo(api, app, 'approve').map((call) => call.body)).toEqual([{ scopes: ['calendar.write'] }]);
  });

  test('an app Yahel hasn’t checked warns first, and goes on only through Advanced', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.unverified;
    await openAppAccess(page, app, 'Yahel hasn’t checked this app');
    await expect(page.getByText(/Notetaker Pro is asking for private information in your Yahel Account, such as your mail\./)).toBeVisible();
    await expect(page.getByText('dev@notetakerpro.example')).toBeVisible();
    await expect(page.getByRole('button', { name: /Go to Notetaker Pro/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Advanced' }).click();
    await expect(page.getByText(/^Continue only if you know the developer/)).toBeVisible();
    await page.getByRole('button', { name: 'Go to Notetaker Pro (unsafe)' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Notetaker Pro wants access to your Yahel Account' })).toBeVisible();
    await expect(page.getByText('Not checked by Yahel')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Read all your email' }).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL((url) => url.origin !== accountsUrl);
    expect(callsTo(api, app, 'approve').map((call) => call.body)).toEqual([{ scopes: ['mail.read'] }]);
  });

  test('Back to safety refuses the app and goes back to it', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.unverified;
    await openAppAccess(page, app, 'Yahel hasn’t checked this app');

    await page.getByRole('button', { name: 'Back to safety' }).click();
    await leftFor(page, appCallback(app, 'error=access_denied&state=e2e-state&iss=yahel'));
    expect(callsTo(api, app, 'deny')).toHaveLength(1);
    expect(callsTo(api, app, 'approve')).toHaveLength(0);
  });

  test('a work account its organisation hasn’t let use the app is blocked, and can pick another account', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.unverified;
    await openAppAccess(page, app, 'Access blocked: Northwind Studio hasn’t approved Notetaker Pro', workAccount);
    await expect(page.getByText('admin_policy_enforced')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Use another account' }).click();
    await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
    await expect(page).toHaveURL(/\/signin\/choose\?.*for=oauth/);
    expect(callsTo(api, app, 'approve')).toHaveLength(0);
  });

  test('Cancel refuses the app and follows the address it answers with', async ({ page }) => {
    const api = await mockApi(page);
    const app = outsideApps.several;
    await openAppAccess(page, app, 'Kanban Cloud wants access to your Yahel Account');

    await page.getByRole('button', { name: 'Cancel' }).click();
    await leftFor(page, appCallback(app, 'error=access_denied&state=e2e-state&iss=yahel'));
    expect(callsTo(api, app, 'deny')).toHaveLength(1);
    expect(callsTo(api, app, 'deny')[0]!.authorization).toBeUndefined();
  });

  test('the account chip goes back to the chooser for the same app', async ({ page }) => {
    await mockApi(page);
    const app = outsideApps.signInOnly;
    await openAppAccess(page, app, 'Sign in to Kanban Cloud');

    await page.getByRole('button', { name: /^Signed in as kemi\.adeyemi@yahel\.example\s?\. Choose another account$/ }).click();
    await expect(page.getByRole('heading', { name: 'Choose an account' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`request=${app.id}`));
  });

  test('signing in again for an app that has everything it asks for goes straight back to it', async ({ page }) => {
    const app = outsideApps.signInOnly;
    const api = await mockApi(page, { oauthGrants: { [personalAccount.email]: { [app.clientId]: ['openid', 'email', 'profile'] } } });
    await signInForApp(page, app);

    await leftFor(page, appCallback(app, 'code=e2e-code&state=e2e-state&iss=yahel'));
    expect(callsTo(api, app, 'approve')).toHaveLength(1);
  });

  test('a bad request shows what the app sent as text, and links to none of it', async ({ page }) => {
    await mockApi(page);
    const evil = 'javascript:alert(document.domain)';
    await visit(page, `/oauth/error?error=redirect_uri_mismatch&client_id=${encodeURIComponent('<b>kc-41f2a9</b>')}&redirect_uri=${encodeURIComponent(evil)}`);

    await expect(page.getByRole('heading', { name: 'Access blocked: this app’s request isn’t valid' })).toBeVisible();
    await expect(page.getByText('redirect_uri_mismatch')).toBeVisible();
    await page.getByRole('button', { name: 'Error details' }).click();
    await expect(page.getByText('<b>kc-41f2a9</b>')).toBeVisible();
    await expect(page.getByText(evil)).toBeVisible();
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  });
});
