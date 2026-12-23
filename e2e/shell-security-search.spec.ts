import { expect, test } from './support/test';
import { openSecurity } from './support/security';
import { boardAccount } from './support/security-screens/overview';

test.describe('shell: searching Yahel Account', () => {
  test('finds the settings that match, says how each stands, and opens the one picked', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The header’s search leaves the header on a narrow screen, as Admin’s does.');
    await openSecurity(page, '', boardAccount);
    const search = page.getByRole('combobox', { name: 'Search your Yahel Account' });
    await search.fill('phone');
    const results = page.getByRole('listbox');
    await expect(results.getByRole('option')).toHaveText([/^Yahel prompt\s*Tap Yes on your phone to sign in$/, /^2-Step Verification phones\s*Get codes by text$/, /^Backup codes\s*One-time codes for when you lose your phone$/, /^Recovery phone\s*Not set$/, /^Find a lost device\s*Ring or sign out a phone$/]);
    await search.fill('zzz');
    await expect(page.getByText('No settings match')).toBeVisible();

    // The keyboard reaches every result: Down moves through them, Enter opens the one chosen.
    await search.fill('2-step');
    await search.press('ArrowDown');
    await expect(page.getByRole('option', { name: /^2-Step Verification\s*Off/ })).toHaveAttribute('aria-selected', 'true');
    await search.press('Enter');
    await expect(page).toHaveURL(/\/u\/0\/security\/two-step$/);
    await expect(page.getByRole('heading', { level: 1, name: '2-Step Verification' })).toBeVisible();
  });
});
