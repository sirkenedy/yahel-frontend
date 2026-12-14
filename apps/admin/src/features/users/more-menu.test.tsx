import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import { describe, expect, it, vi } from 'vitest';
import { notify } from '../../toast';
import type * as Toast from '../../toast';
import { actionMessages, bulkMessages, moreMessages as m } from './messages';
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

  it('restores everyone in batches of 50 and names who was refused, with why', async () => {
    const many = Array.from({ length: 51 }, (_, index) => member({ _id: `m-r${index}`, globalIdentityId: `g-r${index}`, status: 'removed', restorableUntil: inDays(5), person: { displayName: `Person ${index}`, firstName: 'Person', lastName: String(index), email: `p${index}@northwind.example`, photoUrl: null, accountType: 'managed' } }));
    const bulkRestore = vi.fn(async (ids: readonly string[]) => ({ succeeded: ids.filter((id) => id !== 'm-r3'), failed: ids.includes('m-r3') ? [{ memberId: 'm-r3', code: 'GUEST_LIMIT_REACHED' }] : [] }));
    const { session, wrapper } = testSession([], { listRemoved: vi.fn(async () => pageOf(many)), bulkRestore });
    render(<MoreMenu session={session} tenantId="t-1" slot="0" />, { wrapper });
    await userEvent.click(screen.getByRole('button', { name: m.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(m.deleted) }));
    const dialog = screen.getByRole('dialog', { name: m.deletedTitle });
    await userEvent.click(await within(dialog).findByRole('button', { name: m.restoreAll }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(`${m.notRestored(50, 51)} ${bulkMessages.failedFor('Person 3', bulkMessages.why.GUEST_LIMIT_REACHED)}`, 'danger'));
    expect(bulkRestore.mock.calls.map(([ids]) => ids.length)).toEqual([50, 1]);
  });

  it('words a refused restore', async () => {
    const { dialog } = await openDeleted({ restore: vi.fn(async () => Promise.reject(new ApiError({ status: 402, code: 'SEAT_LIMIT_REACHED', message: 'full' }))) });
    await userEvent.click(within(dialog).getByRole('button', { name: m.restoreName('Emeka Obi') }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(actionMessages.failed.seats, 'danger'));
  });
});
