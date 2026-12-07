import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { GroupListQuery, GroupMember, GroupMemberListQuery, Page, WorkspaceGroup } from '@yahel/api-client';
import { LinkRouter } from '@yahel/ui';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import type * as Toast from '../../toast';
import { presetOf } from './access';
import { CreateGroupPage } from './create-group-page';
import { GroupsPage } from './groups-page';
import { InspectGroupsPage } from './inspect-groups-page';
import type { GroupsSearch } from './groups-page';
import { MembersTab } from './members-tab';
import type { MemberFilter } from './members-tab';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../toast', async (original) => ({ ...(await original<typeof Toast>()), notify: vi.fn() }));

const pageOf = <T,>(items: T[]): Page<T> => ({ items, meta: { page: 1, limit: 50, total: items.length, totalPages: 1, nextPage: null, previousPage: null } });
const groupNamed = (name: string, over: Partial<WorkspaceGroup> = {}): WorkspaceGroup => ({
  _id: `g-${name.toLowerCase()}`,
  tenantId: 't-1',
  name,
  emailLocalPart: name.toLowerCase(),
  emailDomain: 'northwind.example',
  email: `${name.toLowerCase()}@northwind.example`,
  labels: ['mailing'],
  createdBy: 'G1',
  memberCount: 2,
  externalCount: 0,
  ...presetOf('public'),
  accessType: 'public',
  ...over,
});
const support = groupNamed('Support', { memberCount: 3, externalCount: 1, allowExternalMembers: true });
const finance = groupNamed('Finance', { labels: ['mailing', 'security'], memberCount: 1, accessType: 'restricted' });
const seat = (over: Partial<GroupMember>): GroupMember => ({ subject: 'user:g-1', kind: 'user', memberId: 'm-1', name: 'Kofi Mensah', email: 'kofi@northwind.example', role: 'member', isExternal: false, isFormerMember: false, delivery: 'each', ...over });

function setup() {
  const list = vi.fn(async (query: GroupListQuery = {}) => {
    const found = [support, finance].filter((one) => (!query.labels?.length || query.labels.some((label) => one.labels.includes(label))) && (query.hasExternal === undefined || one.externalCount > 0 === query.hasExternal));
    return pageOf(found);
  });
  const members = [seat({}), seat({ subject: 'user:g-2', memberId: 'm-2', name: 'Chidi Eze', email: 'chidi@partner.example', isExternal: true, delivery: 'digest' })];
  const admin = {
    tenants: {
      groups: {
        list,
        create: vi.fn(async () => groupNamed('Field marketers')),
        emailAvailability: vi.fn(async ({ local }: { local: string }) => (local === 'support' ? { available: false, reason: 'already_taken' } : { available: true })),
        members: {
          list: vi.fn(async () => ({ ...pageOf(members), meta: { ...pageOf(members).meta, counts: { all: 2, owners: 0, managers: 0, members: 2, external: 1, groups: 0 } } })),
          update: vi.fn(async () => {
            throw new ApiError({ status: 403, code: 'MFA_REQUIRED', message: 'no' });
          }),
        },
      },
      members: { list: vi.fn(async () => pageOf([])) },
      domains: { list: vi.fn(async () => [{ _id: 'd-1', domain: 'northwind.example', status: 'verified', isPrimary: true }]) },
    },
  };
  const session = { admin, store: createStore(() => ({ status: 'signed-in', profile: { email: 'amara@northwind.example', globalId: 'G1' } })) } as unknown as AdminSession;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <LinkRouter navigate={vi.fn()}>{children}</LinkRouter>
    </QueryClientProvider>
  );
  return { admin, session, wrapper };
}

function List({ session }: { session: AdminSession }) {
  const [search, setSearch] = useState<GroupsSearch>({ q: '', filter: 'all' });
  return <GroupsPage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" search={search} onSearch={setSearch} />;
}

describe('Groups', () => {
  it('lists groups with their counts, and asks the server for each filter', async () => {
    const { admin, session, wrapper } = setup();
    render(<List session={session} />, { wrapper });
    expect(await screen.findByText('2 groups · 1 security')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Groups' });
    expect(within(table).getByText('1 external')).toBeInTheDocument();
    expect(within(table).getByText('3 members')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /With external members/ }));
    await waitFor(() => expect(admin.tenants.groups.list).toHaveBeenCalledWith(expect.objectContaining({ hasExternal: true, page: 1 })));
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Groups' })).queryByText('Finance')).not.toBeInTheDocument());
  });

  it('won’t go on to access with a missing name or a taken address, and sends everything in one create', async () => {
    const { admin, session, wrapper } = setup();
    render(<CreateGroupPage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper });
    const address = await screen.findByRole('textbox', { name: 'Group address' });
    await userEvent.type(address, 'support');
    expect(await screen.findByText('support@northwind.example is already used. Try another.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next: access' }));
    expect(screen.getByText('Give the group a name.')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Access type' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: 'Group name' }), 'Field marketers');
    await userEvent.clear(address);
    await userEvent.type(address, 'Field-Marketers');
    await userEvent.click(screen.getByRole('button', { name: 'Next: access' }));
    await userEvent.click(await screen.findByRole('radio', { name: /^Restricted/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create group' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Field marketers is ready' })).toBeInTheDocument();
    expect(admin.tenants.groups.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Field marketers', emailLocalPart: 'field-marketers', emailDomain: 'northwind.example', joinPolicy: 'anyone_can_ask', owners: [] }));
  });

  it('shows a role change at once and puts it back, with the reason, when the server refuses', async () => {
    const { session, wrapper } = setup();
    render(<Tab session={session} />, { wrapper });
    const kofi = await screen.findByRole('button', { name: 'Role of Kofi Mensah in this group: Member' });
    expect(within(screen.getByRole('list', { name: 'Members' })).getByText('Daily summary')).toBeInTheDocument();
    // A guest can be a manager but never an owner.
    await userEvent.click(screen.getByRole('button', { name: 'Role of Chidi Eze in this group: Member' }));
    expect(screen.getByRole('menuitemradio', { name: 'Manager' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitemradio', { name: 'Owner' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(kofi);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Manager' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Confirm it’s you with your second step, then try again.', 'danger'));
    expect(await screen.findByRole('button', { name: 'Role of Kofi Mensah in this group: Member' })).toBeInTheDocument();
  });

  it('Inspect pages a group’s members 50 at a time and asks for the next page on Show more', async () => {
    const { admin, session, wrapper } = setup();
    const meta = (page: number, nextPage: number | null) => ({ page, limit: 50, total: 3, totalPages: 2, nextPage, previousPage: page > 1 ? page - 1 : null, counts: { all: 3, owners: 0, managers: 0, members: 3, external: 0, groups: 1 } });
    admin.tenants.groups.members.list.mockImplementation((async (_groupId: string, query: GroupMemberListQuery = {}) =>
      query.page === 2
        ? { items: [seat({ subject: 'user:g-2', memberId: 'm-2', name: 'Chidi Eze', email: 'chidi@northwind.example' })], meta: meta(2, null) }
        : { items: [seat({}), seat({ subject: 'group:g-finance#member', kind: 'group', memberId: null, name: 'Finance', email: 'finance@northwind.example' })], meta: meta(1, 2) }) as never);
    Object.assign(admin.tenants.groups, { get: vi.fn(async () => support) });
    render(<InspectGroupsPage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" groupId={support._id} />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'List members' }));
    expect(await screen.findByText('2 people in Support')).toBeInTheDocument();
    expect(admin.tenants.groups.members.list).toHaveBeenCalledWith(support._id, { scope: 'all', page: 1, limit: 50 });
    expect(screen.queryByText('Chidi Eze')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(admin.tenants.groups.members.list).toHaveBeenCalledWith(support._id, { scope: 'all', page: 2, limit: 50 }));
    expect(await screen.findByText('Chidi Eze')).toBeInTheDocument();
    expect(screen.getByText('Kofi Mensah')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
  });

  it('Inspect pages the groups a person is in and asks for the next page on Show more', async () => {
    const { admin, session, wrapper } = setup();
    const kofi = { _id: 'm-1', person: { displayName: 'Kofi Mensah', email: 'kofi@northwind.example' }, type: 'internal' };
    admin.tenants.members.list.mockImplementation((async () => pageOf([kofi])) as never);
    const row = (group: WorkspaceGroup) => ({ group: { _id: group._id, name: group.name, email: group.email }, how: 'direct', role: 'member' });
    const groups = vi.fn(async (_memberId: string, query: { page?: number }) =>
      query.page === 2
        ? { items: [row(support)], meta: { page: 2, limit: 50, total: 2, totalPages: 2, nextPage: null, previousPage: 1 } }
        : { items: [row(finance)], meta: { page: 1, limit: 50, total: 2, totalPages: 2, nextPage: 2, previousPage: null } },
    );
    Object.assign(admin.tenants.members, { groups });
    render(<InspectGroupsPage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" />, { wrapper });
    await userEvent.click(screen.getByRole('radio', { name: /Which groups is someone in/ }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Person' }), 'kofi');
    await userEvent.click(await screen.findByRole('button', { name: /Kofi Mensah/ }));
    await userEvent.click(screen.getByRole('button', { name: 'List groups' }));
    expect(await screen.findByText('2 groups for Kofi Mensah')).toBeInTheDocument();
    expect(groups).toHaveBeenCalledWith('m-1', { scope: 'all', page: 1, limit: 50 });
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(groups).toHaveBeenCalledWith('m-1', { scope: 'all', page: 2, limit: 50 }));
    expect(await screen.findByRole('link', { name: 'Support' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Finance' })).toBeInTheDocument();
  });

  it('saves a role only on a choice, once, and takes no second choice while it saves', async () => {
    const { admin, session, wrapper } = setup();
    let finish: (member: GroupMember) => void = () => undefined;
    admin.tenants.groups.members.update.mockImplementation(() => new Promise<GroupMember>((done) => (finish = done)) as never);
    render(<Tab session={session} />, { wrapper });
    const kofi = await screen.findByRole('button', { name: 'Role of Kofi Mensah in this group: Member' });

    kofi.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('menuitemradio', { name: 'Member' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.keyboard('{Home}{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Owner' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(admin.tenants.groups.members.update).not.toHaveBeenCalled();

    kofi.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('menuitemradio', { name: 'Owner' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(admin.tenants.groups.members.update).toHaveBeenCalledTimes(1));
    expect(admin.tenants.groups.members.update).toHaveBeenCalledWith('g-support', 'user:g-1', { role: 'owner' });

    const busy = screen.getByRole('button', { name: 'Role of Kofi Mensah in this group: Owner' });
    await userEvent.click(busy);
    await userEvent.click(screen.getByRole('button', { name: 'Role of Chidi Eze in this group: Member' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(admin.tenants.groups.members.update).toHaveBeenCalledTimes(1);

    finish(seat({ role: 'owner' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Kofi Mensah is now an owner of Support.', 'success'));
    expect(admin.tenants.groups.members.update).toHaveBeenCalledTimes(1);
  });
});

function Tab({ session }: { session: AdminSession }) {
  const [filter, setFilter] = useState<MemberFilter>('all');
  return <MembersTab session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" group={support} filter={filter} onFilter={setFilter} />;
}
