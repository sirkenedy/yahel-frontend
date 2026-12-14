import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { deletedPeople, people, units } from './support/admin-console-fixtures';
import { compareBoard } from './support/board-compare';
import { securityLoaded } from './support/admin-console-screens';
import type { BoardSize, BoardTheme } from './support/board-compare';

// The boards draw Amara as an Admin, on a trial with 14 days left, with Emeka in Recently deleted.
const boardMembers = [...Object.values(people).map((one) => (one._id === people.amara._id ? { ...one, role: 'ADMIN' as const } : one)), ...Object.values(deletedPeople)];
const boardBilling = { trial: { plan: 'business' as const, startedAt: null, endsAt: null, daysLeft: 14, ended: false, convertedAt: null } };

/** Opens the Users list at `path`, with the boards' data, and waits for its people. */
const users = (path = '/users', then?: (page: Page) => Promise<void>) => async (page: Page) => {
  await openAdminConsole(page, path, { members: boardMembers, billing: boardBilling });
  await page.locator('.ws-skeleton').first().waitFor({ state: 'detached' });
  await page.getByRole('radiogroup', { name: 'Filter by status' }).waitFor();
  if (then) await then(page);
};

/** Ticks the two people the Selected board ticks, and goes back to the top as the board is drawn. */
const tickTwo = async (page: Page) => {
  for (const name of ['Kofi Mensah', 'Tunde Bakare']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  await page.evaluate(() => window.scrollTo(0, 0));
};

/** Opens a person's page with the boards' data, waits for it, then does what the board shows. */
const person = (member: { _id: string }, tab = '', then?: (page: Page) => Promise<void>) => async (page: Page) => {
  await openAdminConsole(page, `/users/${member._id}${tab}`, { members: boardMembers, billing: boardBilling });
  await page.locator('.ws-skeleton').first().waitFor({ state: 'detached' });
  await page.getByRole('toolbar', { name: 'Quick actions' }).waitFor();
  if (then) await then(page);
};
const openReset = async (page: Page) => {
  await page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name: 'Reset password' }).click();
  await page.getByRole('dialog', { name: /Reset .* password/ }).waitFor();
};

/** Opens the delete dialog, with the page behind it back at the top as the boards draw it. */
const openDelete = async (page: Page) => {
  await page.getByRole('button', { name: 'Remove user' }).click();
  await page.getByRole('button', { name: 'Continue to delete' }).waitFor();
  await page.evaluate(() => document.querySelectorAll('*').forEach((one) => one.scrollTop > 0 && !one.closest('[role="dialog"]') && one.scrollTo(0, 0)));
  await page.evaluate(() => window.scrollTo(0, 0));
};

/** Each Users board and how the app reaches the state it draws. */
const boards: { board: string; sizes?: BoardSize[]; open: (page: Page) => Promise<void> }[] = [
  { board: 'Users', open: users() },
  { board: 'UsersNoMatch', open: users('/users?q=zainab', (page) => page.getByText('No one matches').waitFor()) },
  { board: 'UsersUnit', open: users(`/users?units=${units.lagos._id}`) },
  { board: 'UsersMulti', open: users(`/users?units=${units.design._id},${units.guests._id}&pick=several`) },
  {
    board: 'UsersUnitsOpen',
    sizes: ['Tablet', 'Mobile'],
    open: users('/users', async (page) => {
      const show = page.getByRole('button', { name: 'Show units' });
      if (await show.isVisible()) await show.click();
      await page.getByRole('radiogroup', { name: 'Unit tree' }).waitFor();
    }),
  },
  { board: 'UsersSelected', open: users('/users', tickTwo) },
  {
    board: 'UsersMove',
    open: users('/users', async (page) => {
      await tickTwo(page);
      await page.getByRole('button', { name: 'Move to unit' }).click();
      await page.getByRole('menuitem', { name: 'Design team' }).waitFor();
    }),
  },
  {
    board: 'UsersDownload',
    open: users('/users', async (page) => {
      await tickTwo(page);
      await page.getByRole('button', { name: 'Download' }).click();
      await page.getByRole('dialog', { name: 'Download people' }).waitFor();
    }),
  },
  {
    board: 'UsersMore',
    open: users('/users', async (page) => {
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('menuitem', { name: /Recently deleted/ }).waitFor();
    }),
  },
  { board: 'UserDetails', open: person(people.kofi) },
  { board: 'UserInvited', open: person(people.tunde) },
  { board: 'UserSuspended', open: person(people.ngozi) },
  { board: 'UserSecurity', open: person(people.kofi, '?tab=security', securityLoaded) },
  {
    board: 'UserBackupCodes',
    open: person(people.kofi, '?tab=security', async (page) => {
      await securityLoaded(page);
      await page.getByRole('button', { name: 'Get backup codes' }).click();
      await page.getByRole('alertdialog', { name: 'Get new backup codes for Kofi?' }).getByRole('button', { name: 'Get new codes' }).click();
      await page.getByRole('dialog', { name: 'Backup codes for Kofi' }).getByRole('list', { name: 'Backup codes' }).waitFor();
    }),
  },
  {
    board: 'UserRecovery',
    open: person(people.kofi, '?tab=security', async (page) => {
      await securityLoaded(page);
      await page.getByRole('button', { name: 'Edit recovery details' }).click();
      await page.getByRole('dialog', { name: 'Recovery details for Kofi' }).waitFor();
    }),
  },
  {
    board: 'UserEdit',
    open: person(people.kofi, '', async (page) => {
      await page.getByRole('button', { name: 'Edit name and address' }).click();
      await page.getByRole('textbox', { name: 'Address' }).fill('kofi.mensah');
    }),
  },
  {
    board: 'UserAliases',
    open: person(people.kofi, '', async (page) => {
      await page.getByRole('region', { name: 'Addresses', exact: true }).getByRole('button', { name: 'Manage' }).click();
      await page.getByRole('dialog', { name: 'Addresses for Kofi' }).waitFor();
    }),
  },
  { board: 'ResetPassword', open: person(people.kofi, '', openReset) },
  {
    board: 'ResetPasswordOwn',
    open: person(people.kofi, '', async (page) => {
      await openReset(page);
      await page.getByRole('radio', { name: /I’ll set it myself/ }).click();
      await page.getByRole('textbox', { name: 'New password' }).fill('Lagos2026');
    }),
  },
  {
    board: 'ResetPasswordDone',
    open: person(people.kofi, '', async (page) => {
      await openReset(page);
      await page.getByRole('dialog').getByRole('button', { name: 'Reset password' }).click();
      await page.getByRole('button', { name: 'Email it to them' }).waitFor();
    }),
  },
  { board: 'UserDelete', open: person(people.kofi, '', openDelete) },
  {
    board: 'UserRemoveHandover',
    open: person(people.kofi, '', async (page) => {
      await openDelete(page);
      await page.getByRole('button', { name: 'Continue to delete' }).click();
      await page.getByRole('button', { name: 'Delete Kofi' }).waitFor();
    }),
  },
  {
    board: 'UserDeleted',
    open: person(people.kofi, '', async (page) => {
      await openDelete(page);
      await page.getByRole('button', { name: 'Continue to delete' }).click();
      await page.getByRole('checkbox', { name: /^I understand Kofi’s account/ }).check();
      await page.getByRole('button', { name: 'Delete Kofi' }).click();
      await page.getByRole('button', { name: 'Undo' }).waitFor();
    }),
  },
  {
    board: 'UsersAdd',
    open: async (page) => {
      await openAdminConsole(page, '/users/add', { members: boardMembers, billing: boardBilling });
      await page.getByRole('textbox', { name: 'First name, row 1' }).waitFor();
    },
  },
];

test.describe('Admin design boards @design', () => {
  test.skip(!process.env.BOARD_COMPARE, 'On demand: BOARD_COMPARE=1 npx playwright test --grep @design --project=desktop. CI fonts differ from the boards’.');

  for (const { board, sizes = ['Web', 'Tablet', 'Mobile'], open } of boards)
    for (const size of sizes)
      for (const theme of ['light', 'dark'] as BoardTheme[])
        test(`${board} ${size} ${theme}`, async ({ browser }) => {
          test.setTimeout(60_000);
          const result = await compareBoard(browser, board, size, theme, open);
          console.log(`${board}\t${size}\t${theme}\t${(result.ratio * 100).toFixed(2)}%\t${result.sheet}`);
          expect.soft(result.ratio, 'the owner’s bar: about 1% of pixels').toBeLessThanOrEqual(0.01);
        });
});
