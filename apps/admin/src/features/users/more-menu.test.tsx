import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { moreMessages as m } from './messages';
import { MoreMenu } from './more-menu';
import { member, pageOf, testSession } from './test-session';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

const emeka = member({ _id: 'm-9', globalIdentityId: 'g-9', status: 'removed', person: { displayName: 'Emeka Obi', firstName: 'Emeka', lastName: 'Obi', email: 'emeka@northwind.example', photoUrl: null, accountType: 'managed' } });

describe('Recently deleted', () => {
  it('names each removed person, with Restore off and its reason', async () => {
    const { session, wrapper } = testSession([], { listRemoved: vi.fn(async () => pageOf([emeka])) });
    render(<MoreMenu session={session} tenantId="t-1" slot="0" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: m.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(m.deleted) }));
    const dialog = screen.getByRole('dialog', { name: m.deletedTitle });
    expect(await within(dialog).findByText('Emeka Obi')).toBeInTheDocument();
    expect(dialog).toHaveTextContent(`emeka@northwind.example · ${m.daysLeftUnknown}`);
    expect(within(dialog).getByRole('button', { name: m.restore })).toHaveAccessibleDescription(m.restoreWhy);
  });
});
