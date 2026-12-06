import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { PersonGroup, WorkspaceGroup, WorkspaceMember } from '@yahel/api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../toast';
import { actionMessages as a, userMessages as m } from './messages';
import { member, owner, pageOf, testSession } from './test-session';
import { UserPage } from './user-page';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

const g = a.groups;

function Toast() {
  const toast = useToast();
  return toast ? <p data-testid="toast">{toast.text}</p> : null;
}

const kofi = member({ _id: 'm-6', globalIdentityId: 'g-6', person: { displayName: 'Kofi Mensah', firstName: 'Kofi', lastName: 'Mensah', email: 'kofi@northwind.example', photoUrl: null, accountType: 'managed' } });
const chidi = member({ _id: 'm-8', globalIdentityId: 'g-8', type: 'guest', role: 'GUEST', person: { displayName: 'Chidi Eze', firstName: 'Chidi', lastName: 'Eze', email: 'chidi@mail.example', photoUrl: null, accountType: 'personal' } });

const group = (id: string, name: string, over: Partial<WorkspaceGroup> = {}) => ({ _id: id, name, email: `${id}@northwind.example`, labels: ['mailing'], allowExternalMembers: false, memberCount: 2, ...over }) as WorkspaceGroup;
const everyone = group('everyone', 'Everyone');
const lagos = group('lagos', 'Lagos office');
const design = group('design', 'Design');
const support = group('support', 'Support', { allowExternalMembers: true });
const finance = group('finance', 'Finance', { labels: ['mailing', 'security'], allowExternalMembers: true });
const all = [design, everyone, finance, lagos, support];

const ref = (one: WorkspaceGroup) => ({ _id: one._id, name: one.name, email: one.email });
const kofisGroups: PersonGroup[] = [
  { group: ref(design), how: { via: { _id: lagos._id, name: lagos.name } }, role: 'member' },
  { group: ref(everyone), how: 'direct', role: 'member' },
  { group: ref(lagos), how: 'direct', role: 'owner' },
  { group: ref(support), how: 'direct', role: 'manager' },
];

const show = (person: WorkspaceMember, mine: PersonGroup[], setGroups: () => Promise<{ items: PersonGroup[] }> = vi.fn(async () => ({ items: [] }))) => {
  const { session, wrapper, api } = testSession([owner, kofi, chidi], { groups: vi.fn(async () => pageOf(mine)), setGroups });
  api.tenants.groups.list.mockImplementation(async () => pageOf(all));
  render(
    <>
      <UserPage session={session} tenantId="t-1" memberId={person._id} slot="0" organisation="Northwind Studio" crumbs={[{ label: 'Users' }]} crumbsLabel="Breadcrumb" />
      <Toast />
    </>,
    { wrapper },
  );
  return api.tenants.members;
};

const openPanel = async (name: string) => {
  await userEvent.click(within(await screen.findByRole('region', { name: m.groups })).getByRole('button', { name: m.manage }));
  const panel = await screen.findByRole('dialog', { name: g.title(name) });
  await within(panel).findByRole('checkbox', { name: /^Everyone/ });
  return panel;
};

beforeEach(() => dismissToast());

describe('the Groups card', () => {
  it('lists each group with its address and role, and the group an indirect one comes through', async () => {
    show(kofi, kofisGroups);
    const card = await screen.findByRole('region', { name: m.groups });
    expect(await within(card).findByText(m.groupLine(4))).toBeInTheDocument();
    expect(within(card).getByText('lagos@northwind.example')).toBeInTheDocument();
    expect(within(card).getByText(`design@northwind.example · ${m.through('Lagos office')}`)).toBeInTheDocument();
    expect(within(card).getByText('Owner')).toBeInTheDocument();
    expect(within(card).getByText('Manager')).toBeInTheDocument();
  });

  it('says when there are none', async () => {
    show(kofi, []);
    expect(await within(await screen.findByRole('region', { name: m.groups })).findByText(m.noGroups)).toBeInTheDocument();
  });

  it('says when their groups could not be loaded, with Try again', async () => {
    const { session, wrapper } = testSession([owner, kofi], { groups: vi.fn(async () => Promise.reject(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' }))) });
    render(<UserPage session={session} tenantId="t-1" memberId={kofi._id} slot="0" organisation="Northwind Studio" crumbs={[{ label: 'Users' }]} crumbsLabel="Breadcrumb" />, { wrapper });
    const card = await screen.findByRole('region', { name: m.groups });
    expect(await within(card).findByText(m.groupsFailed)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: m.tryAgain })).toBeInTheDocument();
  });
});

describe('the Groups panel', () => {
  it('ticks the direct groups, and saves the whole new set in one request, keeping roles and adding as Member', async () => {
    const api = show(kofi, kofisGroups);
    const panel = await openPanel('Kofi');
    expect(within(panel).getByRole('checkbox', { name: /^Everyone/ })).toBeChecked();
    expect(within(panel).getByRole('checkbox', { name: /^Finance/ })).not.toBeChecked();
    expect(within(panel).getByRole('button', { name: g.save(3) })).toBeDisabled();

    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Finance/ }));
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Everyone/ }));
    await userEvent.click(within(panel).getByRole('button', { name: g.save(3) }));

    expect(await screen.findByTestId('toast')).toHaveTextContent(g.saved('Kofi', 3));
    expect(api.setGroups).toHaveBeenCalledTimes(1);
    expect(api.setGroups).toHaveBeenCalledWith('m-6', [
      { groupId: 'lagos', role: 'owner' },
      { groupId: 'support', role: 'manager' },
      { groupId: 'finance', role: 'member' },
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(api.groups.mock.calls.length).toBeGreaterThan(1));
  });

  it('keeps a group they are in through another group ticked and locked, and says why', async () => {
    show(kofi, kofisGroups);
    const panel = await openPanel('Kofi');
    const through = within(panel).getByRole('checkbox', { name: /^Design/ });
    expect(through).toBeChecked();
    expect(through).toBeDisabled();
    expect(within(panel).getByText(`design@northwind.example · ${m.through('Lagos office')}`)).toBeInTheDocument();
    expect(within(panel).getByText(g.throughNote('Kofi'))).toBeInTheDocument();
  });

  it('doesn’t offer a guest security groups or groups that don’t allow people from outside', async () => {
    show(chidi, [{ group: ref(everyone), how: 'direct', role: 'member' }]);
    const panel = await openPanel('Chidi');
    expect(within(panel).getByRole('checkbox', { name: /^Finance/ })).toBeDisabled();
    expect(within(panel).getByText(`finance@northwind.example · ${g.guestSecurity}`)).toBeInTheDocument();
    expect(within(panel).getByRole('checkbox', { name: /^Lagos office/ })).toBeDisabled();
    expect(within(panel).getByText(`lagos@northwind.example · ${g.guestOutside}`)).toBeInTheDocument();
    expect(within(panel).getByRole('checkbox', { name: /^Support/ })).toBeEnabled();
    // A group they are already in can still be left.
    expect(within(panel).getByRole('checkbox', { name: /^Everyone/ })).toBeEnabled();
  });

  it('sends once and keeps Save off while saving', async () => {
    let finish: (value: { items: PersonGroup[] }) => void = () => undefined;
    const setGroups = vi.fn(() => new Promise<{ items: PersonGroup[] }>((resolve) => (finish = resolve)));
    show(kofi, kofisGroups, setGroups);
    const panel = await openPanel('Kofi');
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Finance/ }));
    const save = within(panel).getByRole('button', { name: g.save(4) });
    await userEvent.click(save);
    expect(within(panel).getByRole('button', { name: a.working })).toBeDisabled();
    await userEvent.click(within(panel).getByRole('button', { name: a.working }));
    expect(setGroups).toHaveBeenCalledTimes(1);
    finish({ items: [] });
    expect(await screen.findByTestId('toast')).toHaveTextContent(g.saved('Kofi', 4));
  });

  it('applies this admin’s changes to the person’s groups as the server has them when Save is pressed', async () => {
    const api = show(kofi, kofisGroups);
    const panel = await openPanel('Kofi');
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Finance/ }));
    // Meanwhile another admin took Kofi out of Support.
    api.groups.mockResolvedValue(pageOf(kofisGroups.filter((one) => one.group._id !== 'support')));
    await userEvent.click(within(panel).getByRole('button', { name: g.save(4) }));
    expect(await screen.findByTestId('toast')).toHaveTextContent(g.saved('Kofi', 3));
    expect(api.setGroups).toHaveBeenCalledWith('m-6', [
      { groupId: 'everyone', role: 'member' },
      { groupId: 'lagos', role: 'owner' },
      { groupId: 'finance', role: 'member' },
    ]);
  });

  it('unticks a group the server says no longer exists, so the rest can be saved again', async () => {
    const setGroups = vi.fn(async (): Promise<{ items: PersonGroup[] }> => ({ items: [] }));
    setGroups.mockRejectedValueOnce(new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'x', details: { unknownGroupIds: ['finance'] } }));
    show(kofi, kofisGroups, setGroups);
    const panel = await openPanel('Kofi');
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Finance/ }));
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Everyone/ }));
    await userEvent.click(within(panel).getByRole('button', { name: g.save(3) }));
    expect(await within(panel).findByText(g.unknown('Finance'))).toBeInTheDocument();
    await userEvent.click(await within(panel).findByRole('button', { name: g.save(2) }));
    expect(setGroups).toHaveBeenLastCalledWith('m-6', [
      { groupId: 'lagos', role: 'owner' },
      { groupId: 'support', role: 'manager' },
    ]);
  });

  it('lets a guest leave a group ticked for them even when guests can no longer join it', async () => {
    show(chidi, [{ group: ref(finance), how: 'direct', role: 'member' }]);
    const panel = await openPanel('Chidi');
    const box = within(panel).getByRole('checkbox', { name: /^Finance/ });
    expect(box).toBeChecked();
    expect(box).toBeEnabled();
    await userEvent.click(box);
    expect(box).not.toBeChecked();
    expect(box).toBeDisabled();
  });

  const refusal = (status: number, code: string, details: Record<string, unknown> = {}) => new ApiError({ status, code, message: code, details });
  it.each([
    ['unknown groups', refusal(422, 'VALIDATION_ERROR', { unknownGroupIds: ['finance'] }), g.unknown('Finance')],
    ['a guest refused', refusal(422, 'VALIDATION_ERROR', { refusedGroupIds: ['finance', 'lagos'] }), g.refused('Kofi', 'Finance and Lagos office')],
    ['the last owner', refusal(409, 'GROUP_LAST_OWNER', { groupIds: ['lagos'] }), g.lastOwner('Kofi', 'Lagos office')],
    ['a security group blocked', refusal(409, 'GROUP_SECURITY_BLOCKED'), g.securityBlocked],
    ['the second step', refusal(403, 'MFA_REQUIRED'), a.failed.secondStep],
    ['the person gone', refusal(404, 'RESOURCE_NOT_FOUND'), a.failed.gone],
  ])('says plainly when the save is refused for %s', async (_, error, words) => {
    const api = show(kofi, kofisGroups, vi.fn(async () => Promise.reject(error)));
    const panel = await openPanel('Kofi');
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Finance/ }));
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Lagos office/ }));
    await userEvent.click(within(panel).getByRole('button', { name: g.save(3) }));
    expect(await within(panel).findByText(words)).toBeInTheDocument();
    expect(api.setGroups).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: g.title('Kofi') })).toBeInTheDocument();
  });
});
