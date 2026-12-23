import { openSecurity } from '../security';
import type { SecurityScreen } from '../security';
import { boardAccount } from './overview';

export const searchScreens: SecurityScreen[] = [
  {
    board: '03-home-search',
    name: 'security: search your Yahel Account',
    open: async (page) => {
      await openSecurity(page, '', boardAccount);
      // The header's search leaves the header at 900 px and below, as Admin's does.
      if ((page.viewportSize()?.width ?? 0) <= 900) return;
      await page.getByRole('combobox', { name: 'Search your Yahel Account' }).fill('phone');
      await page.getByRole('listbox').waitFor();
    },
  },
];
