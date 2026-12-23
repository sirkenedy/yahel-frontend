import { credentials } from '../api';
import { openSecurity, passConfirm } from '../security';
import type { SecurityScreen } from '../security';

/** Amara as board 19 draws her: no passkey, 2-Step Verification off, a recovery email still to verify. */
export const boardAccount = { withoutPasskey: true, unverifiedRecoveryEmail: 'a***@mail.example' };

export const overviewScreens: SecurityScreen[] = [
  { board: '19-security', name: 'security: overview', open: (page) => openSecurity(page, '', boardAccount).then(() => page.getByRole('link', { name: /^Kanban Cloud/ }).waitFor()) },
  {
    board: '31-password',
    name: 'security: change password',
    open: async (page) => {
      const api = await openSecurity(page, 'password', boardAccount);
      await passConfirm(page, api);
      await page.getByLabel('New password', { exact: true }).fill('Sunrise-Lekki-2026');
      await page.getByLabel('Confirm new password').fill('Sunrise-Lekki-20');
      await page.getByRole('button', { name: 'Change password' }).click();
    },
  },
  {
    board: '32-password-stay',
    name: 'security: where you’ll stay signed in',
    open: async (page) => {
      const api = await openSecurity(page, 'password', boardAccount);
      await passConfirm(page, api);
      await page.getByRole('button', { name: 'Where you’ll stay signed in' }).click();
      await page.getByRole('dialog', { name: /You’ll stay signed in/ }).waitFor();
    },
  },
  { board: '46-two-step', name: 'security: 2-Step Verification, off', open: (page) => openSecurity(page, 'two-step', boardAccount).then(() => page.getByRole('button', { name: 'Turn on 2-Step Verification' }).waitFor()) },
  {
    board: '47-two-step-need',
    name: 'security: 2-Step Verification, add a step first',
    open: async (page) => {
      await openSecurity(page, 'two-step', boardAccount);
      await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
      await page.getByRole('dialog', { name: 'Add a second step first' }).waitFor();
    },
  },
  {
    board: '49-two-step-now-on',
    name: 'security: 2-Step Verification, now on',
    open: async (page) => {
      const api = await openSecurity(page, 'two-step');
      await page.getByRole('button', { name: 'Turn on 2-Step Verification' }).click();
      await passConfirm(page, api);
      await page.getByRole('dialog', { name: '2-Step Verification is on' }).waitFor();
    },
  },
  { board: '50-two-step-on', name: 'security: 2-Step Verification, on', open: (page) => openSecurity(page, 'two-step', { security: { [credentials.email]: { twoStepOn: true, authenticator: true, backupCodes: 8 } } }).then(() => page.getByRole('button', { name: 'Turn off' }).waitFor()) },
];
