import { render, screen, waitFor, within } from '@testing-library/react';
import { ApiError } from '@yahel/api-client';
import userEvent from '@testing-library/user-event';
import type { WorkspaceMember } from '@yahel/api-client';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { actionMessages as a, bulkMessages as b, downloadMessages as d, guestsMessages as gm, memberRowMessages as r, personWords as w, usersMessages as m } from './messages';
import { notify } from '../../toast';
import { saveFile } from './people-file';
import type * as PeopleFile from './people-file';
import type * as Toast from '../../toast';
import { answerList, member, owner, testSession } from './test-session';
import { UsersPage } from './users-page';
import type { UsersSearch } from './users-page';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../toast', async (original) => ({ ...(await original<typeof Toast>()), notify: vi.fn() }));
vi.mock('./people-file', async (original) => ({ ...(await original<typeof PeopleFile>()), saveFile: vi.fn() }));

const ou = { root: { _id: 'ou-root', name: 'Northwind Studio', path: '/' }, guests: { _id: 'ou-guests', name: 'Guests', path: '/guests' }, lagos: { _id: 'ou-lagos', name: 'Lagos office', path: '/lagos' }, design: { _id: 'ou-design', name: 'Design team', path: '/lagos/design' } };
const personNamed = (name: string, email: string) => {
  const [firstName = null, lastName = null] = name.split(' ');
  return { displayName: name, firstName, lastName, email, photoUrl: null, accountType: 'managed' as const };
};
const hours = (count: number) => new Date(Date.now() - count * 3_600_000).toISOString();

// The boards' six people.
const amara = { ...owner, role: 'ADMIN' as const, ou: ou.root, person: personNamed('Amara Okafor', 'amara@northwind.example'), twoStep: { enrolled: true, methods: ['passkey' as const], required: false } };
const chidi = member({ _id: 'm-chidi', globalIdentityId: 'g-chidi', role: 'GUEST', type: 'guest', ou: ou.guests, person: personNamed('Chidi Eze', 'chidi.eze@partner.example'), lastSignInAt: hours(72) });
const kofi = member({ _id: 'm-kofi', globalIdentityId: 'g-kofi', ou: ou.lagos, person: personNamed('Kofi Mensah', 'kofi@northwind.example'), twoStep: { enrolled: true, methods: ['totp'], required: false }, lastSignInAt: hours(24) });
const ngozi = member({ _id: 'm-ngozi', globalIdentityId: 'g-ngozi', status: 'suspended', ou: ou.design, person: personNamed('Ngozi Adeyemi', 'ngozi@northwind.example') });
const priya = member({ _id: 'm-priya', globalIdentityId: 'g-priya', status: 'invited', ou: ou.design, person: personNamed('Priya Nair', 'priya@northwind.example') });
const tunde = member({ _id: 'm-tunde', globalIdentityId: 'g-tunde', status: 'invited', ou: ou.lagos, person: personNamed('Tunde Bakare', 'tunde@northwind.example') });
const northwind = [amara, chidi, kofi, ngozi, priya, tunde];

function Page({ session, start = {} }: { session: ReturnType<typeof testSession>['session']; start?: Partial<UsersSearch> }) {
  const [search, setSearch] = useState<UsersSearch>({ q: '', status: 'all', units: [], pick: 'one', sort: 'ascending', ...start });
  return <UsersPage session={session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" search={search} onSearch={setSearch} />;
}

const bodyRows = () => within(screen.getByRole('table', { name: m.table })).getAllByRole('row').slice(1);
const rowOf = (name: string) => bodyRows().find((row) => row.textContent?.includes(name));
const chip = (name: RegExp) => screen.getByRole('radio', { name }).closest('label');
const open = async (people: WorkspaceMember[] = northwind, overrides: Record<string, unknown> = {}) => {
  const env = testSession(people, overrides);
  render(<Page session={env.session} />, { wrapper: env.wrapper });
  await screen.findByRole('table', { name: m.table });
  await waitFor(() => expect(chip(/^All/)).toHaveTextContent(String(people.filter((one) => one.type !== 'guest').length)));
  return env;
};

describe('UsersPage', () => {
  it('lists real names, addresses, units, roles, status, 2-step and last sign-in, counted by the server', async () => {
    await open();
    expect(bodyRows()[0]).toHaveTextContent('Amara Okafor');
    const kofiRow = rowOf('Kofi Mensah');
    expect(kofiRow).toHaveTextContent('kofi@northwind.example');
    expect(kofiRow).toHaveTextContent('Lagos office');
    expect(kofiRow).toHaveTextContent(w.role.MEMBER);
    expect(kofiRow).toHaveTextContent(w.twoStep.on);
    expect(kofiRow).toHaveTextContent(w.yesterday);
    expect(rowOf('Ngozi Adeyemi')).toHaveTextContent(w.status.suspended);
    expect(rowOf('Ngozi Adeyemi')).toHaveTextContent(w.twoStep.off);
    expect(rowOf('Kofi Mensah')).toHaveTextContent(w.yesterday);
    expect(rowOf('Priya Nair')).toHaveTextContent(w.notYet);
    expect(screen.getByText(m.count(5, 'Northwind Studio'))).toBeInTheDocument();
    expect(chip(/^Active/)).toHaveTextContent('2');
    expect(chip(/^Invited/)).toHaveTextContent('2');
    expect(chip(/^Suspended/)).toHaveTextContent('1');
    expect(screen.getByText(m.shown(5))).toBeInTheDocument();
  });

  it('asks the server for each count in one small request each, and for members only, never guests', async () => {
    const { api } = await open();
    expect(api.tenants.members.list).toHaveBeenCalledWith(expect.objectContaining({ type: 'internal', status: 'invited', limit: 1 }));
    expect(api.tenants.members.list).toHaveBeenCalledWith(expect.objectContaining({ type: 'internal', sort: 'name', order: 'ASC', page: 1 }));
    expect(api.tenants.members.list.mock.calls.every(([query]) => query?.type === 'internal')).toBe(true);
  });

  it('searches on the server once typing pauses, and offers everyone again when no one matches', async () => {
    const { api } = await open();
    await userEvent.type(screen.getByRole('searchbox', { name: m.search }), 'zainab');
    expect(await screen.findByText(m.noMatchTitle('zainab'))).toBeInTheDocument();
    expect(screen.getByText(m.noMatch)).toBeInTheDocument();
    expect(screen.getByText(m.shownOf(0, 5))).toBeInTheDocument();
    expect(chip(/^All/)).toHaveTextContent('5');
    const searches = api.tenants.members.list.mock.calls.map(([query]) => query?.search).filter(Boolean);
    expect(searches).toEqual(['zainab']);
    await userEvent.click(screen.getByRole('button', { name: m.showAll }));
    await waitFor(() => expect(bodyRows()).toHaveLength(5));
  });

  it('narrows by status on the server', async () => {
    await open();
    await userEvent.click(screen.getByRole('radio', { name: /^Invited/ }));
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    expect(screen.getByText(m.shownOf(2, 5))).toBeInTheDocument();
  });

  it('shows a unit with the units inside it, counting members only, then several units', async () => {
    const { api } = await open();
    const tree = screen.getByRole('radiogroup', { name: m.units.tree });
    await waitFor(() => expect(within(tree).getByRole('radio', { name: /Lagos office/ })).toHaveTextContent('4'));
    expect(within(tree).getByRole('radio', { name: /Northwind Studio/ })).toHaveTextContent('5');
    expect(api.tenants.members.list).toHaveBeenCalledWith({ type: 'internal', ouIds: ['ou-lagos'], includeSubUnits: true, limit: 1 });
    expect(api.tenants.members.list).not.toHaveBeenCalledWith(expect.objectContaining({ ouIds: ['ou-guests'] }));
    await userEvent.click(within(tree).getByRole('radio', { name: /Lagos office/ }));
    await waitFor(() => expect(bodyRows()).toHaveLength(4));
    expect(api.tenants.members.list).toHaveBeenCalledWith(expect.objectContaining({ type: 'internal', ouIds: ['ou-lagos'], includeSubUnits: true, page: 1 }));
    expect(screen.getByText(m.shownOf(4, 5))).toBeInTheDocument();
    await waitFor(() => expect(chip(/^All/)).toHaveTextContent('4'));
    expect(chip(/^Active/)).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: `${m.scope.withInside('Lagos office')}, ${m.scope.stop}` })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: m.units.several }));
    const group = screen.getByRole('group', { name: m.units.tree });
    await userEvent.click(within(group).getByRole('checkbox', { name: /Design team/ }));
    expect(screen.getByText(m.scope.several(2))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Lagos office, ${m.scope.stop}` }));
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
    expect(screen.getByText(m.shownOf(2, 5))).toBeInTheDocument();
  });

  it('never lists guests, and Guests in the units leads to the Guests page instead of being picked, in either mode', async () => {
    const { api } = await open();
    expect(rowOf('Chidi Eze')).toBeUndefined();
    const tree = screen.getByRole('radiogroup', { name: m.units.tree });
    expect(within(tree).queryByRole('radio', { name: /Guests/ })).not.toBeInTheDocument();
    expect(within(tree).getByRole('link', { name: 'Guests' })).toHaveAttribute('href', '/u/0/guests');
    await userEvent.click(screen.getByRole('radio', { name: m.units.several }));
    const group = screen.getByRole('group', { name: m.units.tree });
    expect(within(group).queryByRole('checkbox', { name: /Guests/ })).not.toBeInTheDocument();
    expect(within(group).getByRole('link', { name: 'Guests' })).toHaveAttribute('href', '/u/0/guests');
    expect(api.tenants.members.list).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'guest' }));
  });

  it('leaves out a Guests unit named in the address', async () => {
    const env = testSession(northwind);
    render(<Page session={env.session} start={{ units: ['ou-guests'] }} />, { wrapper: env.wrapper });
    await screen.findByRole('table', { name: m.table });
    expect(screen.getByText(m.scope.everyone('Northwind Studio'))).toBeInTheDocument();
    await waitFor(() => expect(bodyRows()).toHaveLength(5));
    expect(env.api.tenants.members.list).not.toHaveBeenCalledWith(expect.objectContaining({ ouIds: ['ou-guests'] }));
  });

  it('sorts by name on the server', async () => {
    const { api } = await open();
    const name = screen.getByRole('columnheader', { name: m.columns.name });
    expect(name).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(within(name).getByRole('button', { name: m.columns.name }));
    expect(name).toHaveAttribute('aria-sort', 'descending');
    await waitFor(() => expect(bodyRows()[0]).toHaveTextContent('Tunde Bakare'));
    expect(api.tenants.members.list).toHaveBeenCalledWith(expect.objectContaining({ order: 'DESC' }));
  });

  it('shows more people a page at a time', async () => {
    const many = Array.from({ length: 60 }, (_, index) => member({ _id: `m-${index}`, globalIdentityId: `g-${index}`, person: personNamed(`Person ${String(index).padStart(2, '0')}`, `p${index}@northwind.example`) }));
    await open(many);
    expect(bodyRows()).toHaveLength(50);
    await userEvent.click(screen.getByRole('button', { name: m.showMore }));
    await waitFor(() => expect(bodyRows()).toHaveLength(60));
    expect(screen.queryByRole('button', { name: m.showMore })).not.toBeInTheDocument();
    expect(screen.getByText(m.shown(60))).toBeInTheDocument();
  });

  it('confirms a move of the selected people, then moves them in one request, with Reset passwords off', async () => {
    const { api } = await open();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Ngozi Adeyemi') }));
    const bar = screen.getByRole('toolbar', { name: b.label });
    expect(bar).toHaveTextContent(b.count(2));
    expect(within(bar).getByRole('button', { name: b.resetPasswords })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: b.resetPasswords })).toHaveAccessibleDescription(b.resetLater);
    await userEvent.click(within(bar).getByRole('button', { name: b.move }));
    expect(screen.queryByRole('menuitem', { name: 'Guests' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Northwind Studio' }));
    expect(api.tenants.members.bulkMove).not.toHaveBeenCalled();

    const confirm = screen.getByRole('dialog', { name: 'Move 2 people to Northwind Studio?' });
    expect(within(confirm).getByRole('list', { name: 'People moving' })).toHaveTextContent('Kofi MensahNgozi Adeyemi');
    expect(confirm).toHaveTextContent('From2 different units');
    expect(confirm).toHaveTextContent('ToNorthwind Studio');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move 2 people' }));
    expect(api.tenants.members.bulkMove).toHaveBeenCalledTimes(1);
    expect(api.tenants.members.bulkMove).toHaveBeenCalledWith(['m-kofi', 'm-ngozi'], 'ou-root');
    await waitFor(() => expect(notify).toHaveBeenCalledWith('2 people moved to Northwind Studio. Changes can take up to 24 hours to reach everyone.'));
  });

  it('confirms a move showing four names then how many more', async () => {
    const { api } = await open();
    for (const name of ['Amara Okafor', 'Kofi Mensah', 'Ngozi Adeyemi', 'Priya Nair', 'Tunde Bakare']) await userEvent.click(screen.getByRole('checkbox', { name: m.select(name) }));
    await userEvent.click(screen.getByRole('button', { name: b.move }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Lagos office' }));
    const confirm = screen.getByRole('dialog', { name: 'Move 5 people to Lagos office?' });
    const chips = within(within(confirm).getByRole('list', { name: 'People moving' })).getAllByRole('listitem');
    expect(chips.map((one) => one.textContent)).toEqual(['Amara Okafor', 'Kofi Mensah', 'Ngozi Adeyemi', 'Priya Nair', '+1 more']);
    expect(confirm).toHaveTextContent('From3 different units');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move 5 people' }));
    expect(api.tenants.members.bulkMove).toHaveBeenCalledWith([amara._id, 'm-kofi', 'm-ngozi', 'm-priya', 'm-tunde'], 'ou-lagos');
  });

  it('names one unit as a path when everyone moving comes from it', async () => {
    await open();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Ngozi Adeyemi') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Priya Nair') }));
    await userEvent.click(screen.getByRole('button', { name: b.move }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Northwind Studio' }));
    const confirm = screen.getByRole('dialog', { name: 'Move 2 people to Northwind Studio?' });
    expect(confirm).toHaveTextContent('FromNorthwind Studio › Lagos office › Design team');
    expect(confirm).toHaveTextContent('They get Northwind Studio’s settings and apps instead of Design team’s.');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Move 2 people to Northwind Studio?' })).not.toBeInTheDocument();
  });

  it('links Manage units to the units page', async () => {
    await open();
    expect(screen.getByRole('link', { name: m.units.manage })).toHaveAttribute('href', '/u/0/units');
  });

  it('sends a bulk move once while it is under way', async () => {
    const bulkMove = vi.fn(() => new Promise(() => undefined));
    await open(northwind, { bulkMove });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('button', { name: b.move }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Design team' }));
    const confirm = screen.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move Kofi' }));
    await userEvent.click(await within(confirm).findByRole('button', { name: 'Moving…' }));
    expect(bulkMove).toHaveBeenCalledTimes(1);
  });

  it('names who a bulk move left behind, and why', async () => {
    const bulkMove = vi.fn(async () => ({ succeeded: ['m-kofi'], failed: [{ memberId: 'm-tunde', code: 'MEMBER_SELF_ACTION_FORBIDDEN' }] }));
    await open(northwind, { bulkMove });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Tunde Bakare') }));
    await userEvent.click(screen.getByRole('button', { name: b.move }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Design team' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Move 2 people to Design team?' })).getByRole('button', { name: 'Move 2 people' }));
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(b.partly(1, 2));
    expect(notice).toHaveTextContent(b.failedFor('Tunde Bakare', b.why.MEMBER_SELF_ACTION_FORBIDDEN));
  });

  it('keeps suspend off with yourself selected', async () => {
    await open();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Amara Okafor') }));
    const bar = screen.getByRole('toolbar', { name: b.label });
    expect(within(bar).getByRole('button', { name: b.suspend })).toBeDisabled();
    expect(within(bar).getByRole('button', { name: b.suspend })).toHaveAccessibleDescription(b.locked);
  });

  it('suspends after asking, and names each person the server refused with why', async () => {
    const bulkSuspend = vi.fn(async () => ({ succeeded: ['m-kofi'], failed: [{ memberId: 'm-tunde', code: 'VALIDATION_ERROR' }] }));
    await open(northwind, { bulkSuspend });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Tunde Bakare') }));
    await userEvent.click(screen.getByRole('button', { name: b.suspend }));
    const dialog = screen.getByRole('alertdialog', { name: b.suspendTitle(2) });
    await userEvent.click(within(dialog).getByRole('button', { name: b.suspend }));
    expect(bulkSuspend).toHaveBeenCalledWith(['m-kofi', 'm-tunde']);
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(b.partly(1, 2));
    expect(notice).toHaveTextContent(b.failedFor('Tunde Bakare', b.why.notActive));
    await userEvent.click(within(notice).getByRole('button', { name: b.dismiss }));
    expect(screen.queryByText(b.partly(1, 2))).not.toBeInTheDocument();
  });

  it('offers no bulk Delete, and explains the last administrator, the owner and unknown refusals', async () => {
    const bulkSuspend = vi.fn(async () => ({
      succeeded: [],
      failed: [
        { memberId: 'm-kofi', code: 'LAST_SUPER_ADMIN' },
        { memberId: 'm-tunde', code: 'MEMBER_OWNER_PROTECTED' },
        { memberId: 'm-priya', code: 'SOMETHING_NEW' },
      ],
    }));
    await open(northwind, { bulkSuspend });
    for (const name of ['Kofi Mensah', 'Tunde Bakare', 'Priya Nair']) await userEvent.click(screen.getByRole('checkbox', { name: m.select(name) }));
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: b.suspend }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: b.suspendTitle(3) })).getByRole('button', { name: b.suspend }));
    const notice = await screen.findByRole('alert');
    expect(notice).toHaveTextContent(b.failedFor('Kofi Mensah', b.why.LAST_SUPER_ADMIN));
    expect(notice).toHaveTextContent(b.failedFor('Tunde Bakare', b.why.MEMBER_OWNER_PROTECTED));
    expect(notice).toHaveTextContent(b.failedFor('Priya Nair', b.why.other));
  });

  it('downloads everyone shown as CSV; every field and Sheets stay off', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: m.download }));
    const dialog = screen.getByRole('dialog', { name: d.title });
    expect(within(dialog).getByText(d.shownDetail(5))).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: new RegExp(d.everyField) })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: d.download })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('radio', { name: d.csv }));
    await userEvent.click(within(dialog).getByRole('button', { name: d.download }));
    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    const [name, file] = vi.mocked(saveFile).mock.calls[0]!;
    expect(name).toBe(`${d.fileName('Northwind Studio')}.csv`);
    expect(file.text.trim().split('\r\n')).toHaveLength(6);
    expect(file.text).not.toContain('Chidi Eze');
    expect(file.text).toContain('Kofi Mensah,kofi@northwind.example,Lagos office,User,Active,On,');
  });
  it('says why a whole bulk action was refused, and clears an earlier report once everyone is changed', async () => {
    const bulkSuspend = vi.fn().mockResolvedValueOnce({ succeeded: ['m-kofi'], failed: [{ memberId: 'm-tunde', code: 'VALIDATION_ERROR' }] }).mockResolvedValueOnce({ succeeded: ['m-kofi'], failed: [] });
    const bulkMove = vi.fn(async () => {
      throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Target OU not found in this tenant' });
    });
    await open(northwind, { bulkSuspend, bulkMove });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Tunde Bakare') }));
    await userEvent.click(screen.getByRole('button', { name: b.suspend }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: b.suspend }));
    expect(await screen.findByText(b.partly(1, 2))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('button', { name: b.move }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Design team' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' })).getByRole('button', { name: 'Move Kofi' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith(b.refused.unitGone, 'danger'));
    await userEvent.click(screen.getByRole('button', { name: b.suspend }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: b.suspend }));
    await waitFor(() => expect(screen.queryByText(b.partly(1, 2))).not.toBeInTheDocument());
  });

  it('says when more people or the counts could not be loaded, and tries the next page again', async () => {
    const many = Array.from({ length: 60 }, (_, index) => member({ _id: `m-${index}`, globalIdentityId: `g-${index}`, person: personNamed(`Person ${String(index).padStart(2, '0')}`, `p${index}@northwind.example`) }));
    let failPage = true;
    const list = vi.fn(async (query: Parameters<typeof answerList>[1] = {}) => {
      if (query.page === 2 && failPage) throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' });
      if (query.status === 'suspended') throw new ApiError({ status: 500, code: 'INTERNAL', message: 'down' });
      return answerList(many, query);
    });
    const env = testSession(many, { list });
    render(<Page session={env.session} />, { wrapper: env.wrapper });
    await screen.findByRole('table', { name: m.table });
    expect(await screen.findByText(m.countsFailed)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.showMore }));
    expect(await screen.findByText(m.moreFailed)).toBeInTheDocument();
    failPage = false;
    await userEvent.click(screen.getByRole('button', { name: m.tryAgain }));
    await waitFor(() => expect(bodyRows()).toHaveLength(60));
  });

  it('offers each person’s actions under ⋮ as board 29 draws them, keeping yourself from locking yourself out', async () => {
    await open();
    await userEvent.click(within(rowOf('Kofi Mensah')!).getByRole('button', { name: gm.row.menu('Kofi Mensah') }));
    let menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      gm.row.resetItem,
      gm.row.emailItem,
      gm.row.groups,
      r.unit,
      gm.row.signOut,
      gm.row.suspend,
      r.remove,
    ]);
    await userEvent.click(within(menu).getByRole('menuitem', { name: r.unit }));
    expect(await screen.findByRole('dialog', { name: a.unit.title('Kofi') })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(within(rowOf('Amara Okafor')!).getByRole('button', { name: gm.row.menu('Amara Okafor') }));
    menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(r.remove) })).toHaveAttribute('aria-disabled', 'true');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(gm.row.suspend) })).toHaveAttribute('aria-disabled', 'true');
    // Yourself: Reset password is off too, and says why, as the person page does.
    const reset = within(menu).getByRole('menuitem', { name: new RegExp(gm.row.resetItem) });
    expect(reset).toHaveAttribute('aria-disabled', 'true');
    expect(reset).toHaveTextContent(a.whyNot.you);
  });

  it('lets another administrator be suspended when there are two', async () => {
    const bola = member({ _id: 'm-bola', globalIdentityId: 'g-bola', role: 'ADMIN', ou: ou.root, person: personNamed('Bola Ade', 'bola@northwind.example') });
    await open([...northwind, bola]);
    await userEvent.click(within(rowOf('Bola Ade')!).getByRole('button', { name: gm.row.menu('Bola Ade') }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(gm.row.suspend) })).not.toHaveAttribute('aria-disabled');
  });

  it('keeps the only administrator from being suspended, judged on the whole organisation only, not a search', async () => {
    const soleAdmin = { ...kofi, role: 'ADMIN' as const };
    await open([{ ...amara, status: 'suspended' as const }, soleAdmin, chidi]);
    await userEvent.click(within(rowOf('Kofi Mensah')!).getByRole('button', { name: gm.row.menu('Kofi Mensah') }));
    let menu = await screen.findByRole('menu');
    const suspend = within(menu).getByRole('menuitem', { name: new RegExp(gm.row.suspend) });
    expect(suspend).toHaveAttribute('aria-disabled', 'true');
    expect(suspend).toHaveTextContent(a.why.lastAdmin('Kofi'));
    await userEvent.keyboard('{Escape}');

    // A search narrows the list, so it says nothing about the organisation: the server decides.
    await userEvent.type(screen.getByRole('searchbox', { name: m.search }), 'kofi');
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    await userEvent.click(within(rowOf('Kofi Mensah')!).getByRole('button', { name: gm.row.menu('Kofi Mensah') }));
    menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(gm.row.suspend) })).not.toHaveAttribute('aria-disabled');
  });

  it('offers Add to group and Send email in Bcc for the people selected', async () => {
    await open();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Kofi Mensah') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Tunde Bakare') }));
    const bar = screen.getByRole('toolbar', { name: b.label });
    expect(within(bar).getByRole('link', { name: gm.bulk.email })).toHaveAttribute('href', 'mailto:?bcc=kofi%40northwind.example,tunde%40northwind.example');
    expect(within(bar).getByRole('button', { name: gm.bulk.addToGroup })).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: b.move })).toBeInTheDocument();
  });

  it('restores someone suspended and cancels an invitation from their rows, on the member routes, staying on the list', async () => {
    const reactivate = vi.fn(async () => ({}));
    const cancelInvite = vi.fn(async () => null);
    const env = await open(northwind, { reactivate, cancelInvite });
    await userEvent.click(within(rowOf('Ngozi Adeyemi')!).getByRole('button', { name: gm.row.menu('Ngozi Adeyemi') }));
    await userEvent.click(await screen.findByRole('menuitem', { name: gm.row.restore }));
    await waitFor(() => expect(reactivate).toHaveBeenCalledWith('m-ngozi'));
    await userEvent.click(within(rowOf('Tunde Bakare')!).getByRole('button', { name: gm.row.menu('Tunde Bakare') }));
    await userEvent.click(await screen.findByRole('menuitem', { name: gm.row.cancelInvite }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: a.cancelInvite }));
    await waitFor(() => expect(cancelInvite).toHaveBeenCalledWith('m-tunde'));
    expect(env.navigate).not.toHaveBeenCalled();
  });
});
