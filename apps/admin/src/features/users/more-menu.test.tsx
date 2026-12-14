import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { notify } from '../../toast';
import type * as Toast from '../../toast';
import { actionMessages, moreMessages as m } from './messages';
import { MoreMenu } from './more-menu';
import { member, pageOf, testSession } from './test-session';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../toast', async (original) => ({ ...(await original<typeof Toast>()), notify: vi.fn() }));

const emeka = member({ _id: 'm-9', globalIdentityId: 'g-9', status: 'removed', person: { displayName: 'Emeka Obi', firstName: 'Emeka', lastName: 'Obi', email: 'emeka@northwind.example', photoUrl: null, accountType: 'managed' } });

describe('MoreMenu', () => {
  it('counts every removed account the server has, not only the ones on the first page', async () => {
    const first = member({ _id: 'm-9', status: 'removed' });
    const listRemoved = vi.fn(async () => ({ items: [first], meta: { page: 1, limit: 100, total: 130, totalPages: 2, nextPage: 2, previousPage: null } }));
    const { session, wrapper } = testSession([], { listRemoved });
    render(<MoreMenu session={session} tenantId="t-1" slot="0" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: m.more }));
    expect(await screen.findByText(m.deletedDetail(130))).toBeInTheDocument();
  });
});

describe('Recently deleted', () => {
  const now = Date.now();
  const inDays = (days: number) => new Date(now + days * 24 * 60 * 60 * 1000 - 60_000).toISOString();
  const ada = member({ _id: 'm-10', globalIdentityId: 'g-10', status: 'removed', restorableUntil: null, person: { displayName: 'Ada Eze', firstName: 'Ada', lastName: 'Eze', email: 'ada@northwind.example', photoUrl: null, accountType: 'managed' } });

  const openDeleted = async (overrides: Record<string, unknown>) => {
    const { session, wrapper, api } = testSession([], { listRemoved: vi.fn(async () => pageOf([{ ...emeka, restorableUntil: inDays(17) }, ada])), ...overrides });
    render(<MoreMenu session={session} tenantId="t-1" slot="0" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: m.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(m.deleted) }));
    const dialog = screen.getByRole('dialog', { name: m.deletedTitle });
    await within(dialog).findByText('Emeka Obi');
    return { dialog, api: api.tenants.members as Record<string, ReturnType<typeof vi.fn>> };
  };

  it('shows the days left and restores one person; past 20 days Restore is off', async () => {
    const { dialog, api } = await openDeleted({ restore: vi.fn(async () => ({})) });
    expect(dialog).toHaveTextContent(`emeka@northwind.example · ${m.daysLeft(17)}`);
    expect(dialog).toHaveTextContent(`ada@northwind.example · ${m.expired}`);
    expect(within(dialog).getByRole('button', { name: m.restoreName('Ada Eze') })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: m.restoreName('Emeka Obi') }));
    expect(api.restore).toHaveBeenCalledWith('m-9');
  });

  it('words a refused restore', async () => {
    const { dialog } = await openDeleted({ restore: vi.fn(async () => Promise.reject(new ApiError({ status: 402, code: 'SEAT_LIMIT_REACHED', message: 'full' }))) });
    await userEvent.click(within(dialog).getByRole('button', { name: m.restoreName('Emeka Obi') }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(actionMessages.failed.seats, 'danger'));
  });
});
