import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { GuestInviteResult, GuestListQuery, GuestMember, WorkspaceMember } from '@yahel/api-client';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { saveFile } from '../../shared/save-file';
import { notify } from '../../toast';
import type * as Toast from '../../toast';
import { GuestsPage } from './guests-page';
import type { GuestsSearch } from './guests-page';
import { bulkMessages as b, guestsMessages as m, personWords as w } from './messages';
import { answerList, member, testSession } from './test-session';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../toast', async (original) => ({ ...(await original<typeof Toast>()), notify: vi.fn() }));
vi.mock('../../shared/save-file', () => ({ saveFile: vi.fn() }));

const guestsOu = { _id: 'ou-guests', name: 'Guests', path: '/guests' };
const idOf = (email: string) => `${email.replace('@', '_')}@northwind.example.guest.yahel.example`;
const guest = (id: string, email: string, over: Partial<GuestMember> & { name?: string } = {}): GuestMember => {
  const { name, ...rest } = over;
  const [firstName = null, lastName = null] = name ? name.split(' ') : [];
  return {
    ...member({ _id: id, globalIdentityId: `g-${id}`, role: 'GUEST', ou: guestsOu, ouPath: '/guests' }),
    type: 'guest',
    invitedBy: null,
    inviteSource: null,
    guestAddress: idOf(email),
    realEmail: email,
    person: { displayName: name ?? email, firstName, lastName, email: idOf(email), photoUrl: null, accountType: 'guest' },
    ...rest,
  };
};
const chidi = guest('m-chidi', 'chidi.eze@partner.example', { name: 'Chidi Eze', lastSignInAt: new Date(Date.now() - 72 * 3_600_000).toISOString(), invitedBy: { memberId: 'm-ngozi', isFormerMember: false, displayName: 'Ngozi Adeyemi', email: 'ngozi@northwind.example' }, inviteSource: 'chat' });
const ife = guest('m-ife', 'ife.balogun@studio.example', { status: 'invited', invitedBy: { memberId: 'm-kofi', isFormerMember: true, displayName: 'Kofi Mensah', email: null }, inviteSource: 'platform' });
const board = [chidi, ife];

const ok = (email: string, status: 'invited' | 'already_guest' = 'invited'): GuestInviteResult => ({ email, result: 'guest', status, memberId: `m-${email}`, identityId: `g-${email}`, guestAddress: idOf(email) });

function setup(guests: GuestMember[] = board, over: { invite?: ReturnType<typeof vi.fn>; export?: ReturnType<typeof vi.fn>; bulkSuspend?: ReturnType<typeof vi.fn> } = {}) {
  const list = vi.fn(async (query: GuestListQuery = {}) => answerList(guests as unknown as WorkspaceMember[], { ...query, type: 'guest' }));
  const invite = over.invite ?? vi.fn(async (asked: { email: string }[]) => ({ items: asked.map(({ email }) => ok(email)) }));
  const download = over.export ?? vi.fn(async () => ({ blob: new Blob(['First name\r\n']), filename: 'guests-2026-12-13.csv' }));
  const env = testSession(guests as unknown as WorkspaceMember[], { guests: { list, invite, export: download }, ...(over.bulkSuspend ? { bulkSuspend: over.bulkSuspend } : {}) });
  return { ...env, list, invite, download };
}

function Page({ env, start = {} }: { env: ReturnType<typeof setup>; start?: Partial<GuestsSearch> }) {
  const [search, setSearch] = useState<GuestsSearch>({ q: '', status: 'all', sort: 'ascending', ...start });
  return <GuestsPage session={env.session} tenantId="t-1" organisation="Northwind Studio" slot="0" crumbs={[]} crumbsLabel="Breadcrumb" search={search} onSearch={setSearch} />;
}

const bodyRows = () => within(screen.getByRole('table', { name: m.table })).getAllByRole('row').slice(1);
const rowOf = (name: string) => bodyRows().find((row) => row.textContent?.includes(name));
const chip = (name: RegExp) => screen.getByRole('radio', { name }).closest('label');
const open = async (guests: GuestMember[] = board, over: Parameters<typeof setup>[1] = {}, start: Partial<GuestsSearch> = {}) => {
  const env = setup(guests, over);
  render(<Page env={env} start={start} />, { wrapper: env.wrapper });
  await screen.findByRole('table', { name: m.table });
  return env;
};
const openInvite = async () => {
  await userEvent.click(screen.getAllByRole('button', { name: m.invite })[0]!);
  return screen.getByRole('dialog', { name: m.inviteDialog.title });
};
const typeAddresses = async (dialog: HTMLElement, text: string) => userEvent.type(within(dialog).getByRole('textbox', { name: m.inviteDialog.field }), text);

describe('GuestsPage', () => {
  it('lists each guest with their name, real email and guest ID, status and last sign-in, counted by the server', async () => {
    const { list } = await open();
    await waitFor(() => expect(chip(/^All/)).toHaveTextContent('2'));
    expect(screen.getByText(m.sub(2, 1))).toBeInTheDocument();
    expect(rowOf('Chidi Eze')).toHaveTextContent('chidi.eze@partner.example');
    expect(rowOf('Chidi Eze')).toHaveTextContent(m.guestId(idOf('chidi.eze@partner.example')));
    expect(rowOf('Chidi Eze')).toHaveTextContent(w.daysAgo(3));
    expect(rowOf('ife.balogun@studio.example')).toHaveTextContent(w.status.invited);
    expect(rowOf('ife.balogun@studio.example')).toHaveTextContent(m.notAccepted);
    expect(chip(/^Invited/)).toHaveTextContent('1');
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ sort: 'name', order: 'ASC', page: 1, limit: 50 }));
    expect(list).toHaveBeenCalledWith({ status: 'invited', limit: 1 });
    // One list and one count per chip; no request per guest.
    expect(list.mock.calls.length).toBe(5);
  });

  it('searches and filters on the server, and offers every guest again when none match', async () => {
    const { list } = await open();
    await userEvent.click(screen.getByRole('radio', { name: /^Invited/ }));
    await waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ status: 'invited', page: 1 }));
    await userEvent.type(screen.getByRole('searchbox', { name: m.search }), 'zainab');
    expect(await screen.findByText(m.noMatchTitle('zainab'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.showAll }));
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
  });

  it('with no guests yet, says so and offers Invite guests', async () => {
    await open([]);
    expect(await screen.findByText(m.noneTitle)).toBeInTheDocument();
    expect(screen.getByText(m.noneBody('Northwind Studio'))).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: m.invite })).toHaveLength(2);
  });

  it('flags an incomplete address and one on the organisation’s domains before sending, and sends only once they are gone', async () => {
    const { invite } = await open();
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example tunde@northwind.example ola{Enter}');
    const problems = within(dialog).getByRole('alert');
    expect(problems).toHaveTextContent(m.inviteDialog.problemsTitle(2));
    expect(problems).toHaveTextContent(m.inviteDialog.why.own('northwind.example'));
    expect(problems).toHaveTextContent(m.inviteDialog.why.format);
    expect(within(problems).getByRole('link', { name: m.inviteDialog.addAsUser })).toHaveAttribute('href', '/u/0/users/add');

    expect(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) })).toBeDisabled();
    expect(invite).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.removeAll }));
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    await waitFor(() => expect(invite).toHaveBeenCalledWith([{ email: 'ada@client.example' }], undefined));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: m.inviteDialog.title })).not.toBeInTheDocument());
    expect(notify).toHaveBeenCalledWith(m.inviteDialog.sent(1), 'success');
  });

  it('shows each address’s answer: invited, sent again, external, and refused ones kept with why', async () => {
    const invite = vi.fn(async () => ({
      items: [ok('ada@client.example'), ok('chidi.eze@partner.example', 'already_guest'), { email: 'femi@personal.example', result: 'external' }, { email: 'ola@client.example', result: 'refused', reason: 'limit_reached' }, { email: 'kofi@northwind-old.example', result: 'refused', reason: 'is_member' }] satisfies GuestInviteResult[],
    }));
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example, chidi.eze@partner.example, femi@personal.example, ola@client.example, kofi@northwind-old.example,');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(5) }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith([m.inviteDialog.sent(1), m.inviteDialog.resent(['chidi.eze@partner.example']), m.inviteDialog.external(['femi@personal.example'])].join(' '), 'success'));
    const tokens = within(within(dialog).getByRole('list', { name: m.inviteDialog.added })).getAllByRole('listitem');
    expect(tokens.map((one) => one.textContent)).toEqual([expect.stringContaining('ola@client.example'), expect.stringContaining('kofi@northwind-old.example')]);
    const problems = within(dialog).getAllByRole('alert')[0]!;
    expect(problems).toHaveTextContent(m.inviteDialog.why.limit_reached);
    expect(problems).toHaveTextContent(m.inviteDialog.why.is_member('Northwind Studio'));
    expect(within(problems).queryByRole('link')).not.toBeInTheDocument();
  });

  it('says how many guests are allowed when the server refuses the whole invitation', async () => {
    const invite = vi.fn(async () => {
      throw new ApiError({ status: 402, code: 'GUEST_LIMIT_REACHED', message: 'limit', details: { limit: 50, used: 48, requested: 3 } });
    });
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    expect(await within(dialog).findByText(m.failed_.limit(50, 48))).toBeInTheDocument();
    expect(within(dialog).getByRole('list', { name: m.inviteDialog.added })).toHaveTextContent('ada@client.example');
  });

  it('downloads the server’s CSV of the guests with the status chosen, counted first', async () => {
    const { download } = await open();
    await userEvent.click(screen.getByRole('button', { name: m.download }));
    const dialog = screen.getByRole('dialog', { name: m.downloadDialog.title });
    expect(await within(dialog).findByText(m.downloadDialog.count(2, 'all', ''))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Suspended/ }));
    expect(await within(dialog).findByText(m.downloadDialog.none)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: m.downloadDialog.download(0) })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('radio', { name: /^Invited/ }));
    await userEvent.click(await within(dialog).findByRole('button', { name: m.downloadDialog.download(1) }));
    await waitFor(() => expect(download).toHaveBeenCalledWith({ status: 'invited' }));
    expect(saveFile).toHaveBeenCalledWith('guests-2026-12-13.csv', expect.any(Blob));
    expect(notify).toHaveBeenCalledWith(m.downloadDialog.done('guests-2026-12-13.csv'), 'info');
  });

  it('suspends and deletes selected guests with the guests’ words, with no unit move or password reset', async () => {
    const bulkSuspend = vi.fn(async (ids: readonly string[]) => ({ succeeded: [...ids], failed: [] }));
    await open(board, { bulkSuspend });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Chidi Eze') }));
    const bar = screen.getByRole('toolbar', { name: m.bulk.label });
    expect(bar).toHaveTextContent(m.bulk.count(1));
    expect(within(bar).queryByRole('button', { name: b.move })).not.toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: b.resetPasswords })).not.toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: b.suspend }));
    const confirm = screen.getByRole('alertdialog', { name: m.bulk.suspendTitle(1) });
    expect(confirm).toHaveTextContent(m.bulk.suspendBody);
    await userEvent.click(within(confirm).getByRole('button', { name: b.suspend }));
    await waitFor(() => expect(bulkSuspend).toHaveBeenCalledWith(['m-chidi']));
    expect(notify).toHaveBeenCalledWith(m.bulk.suspended(1));
  });

  it('lets the download go ahead when the counts can’t be loaded, and asks for them again', async () => {
    const env = setup();
    let failing = true;
    const list = env.list.getMockImplementation()!;
    env.list.mockImplementation(async (query: GuestListQuery = {}) => {
      if (query.limit === 1 && failing) throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' });
      return list(query);
    });
    render(<Page env={env} />, { wrapper: env.wrapper });
    await screen.findByRole('table', { name: m.table });
    await userEvent.click(screen.getByRole('button', { name: m.download }));
    const dialog = screen.getByRole('dialog', { name: m.downloadDialog.title });
    expect(await within(dialog).findByText(m.downloadDialog.countFailed)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: m.downloadDialog.download(0) })).toBeEnabled();
    failing = false;
    await userEvent.click(within(dialog).getByRole('button', { name: m.tryAgain }));
    expect(await within(dialog).findByText(m.downloadDialog.count(2, 'all', ''))).toBeInTheDocument();
    expect(within(dialog).queryByText(m.downloadDialog.countFailed)).not.toBeInTheDocument();
  });

  it('downloads with the list’s search and status', async () => {
    const { download } = await open(board, {}, { q: 'chidi', status: 'active' });
    await userEvent.click(screen.getByRole('button', { name: m.download }));
    const dialog = screen.getByRole('dialog', { name: m.downloadDialog.title });
    expect(within(dialog).getByRole('radio', { name: /^Active/ })).toBeChecked();
    expect(await within(dialog).findByText(m.downloadDialog.count(1, 'active', 'chidi'))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: m.downloadDialog.download(1) }));
    await waitFor(() => expect(download).toHaveBeenCalledWith({ search: 'chidi', status: 'active' }));
  });

  it('says when no guest has the status picked, and offers every guest again', async () => {
    await open(board, {}, { status: 'suspended' });
    expect(await screen.findByText(m.noneWithStatus(w.status.suspended))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.showAll }));
    await waitFor(() => expect(bodyRows()).toHaveLength(2));
  });

  it('sends what is typed but not yet a token, and words the server’s own-domain and switched-off refusals', async () => {
    const invite = vi.fn(async () => ({ items: [{ email: 'ada@corp.example', result: 'refused', reason: 'own_domain' }, { email: 'femi@acme.example', result: 'refused', reason: 'guests_disabled' }] satisfies GuestInviteResult[] }));
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@corp.example femi@acme.example');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    await waitFor(() => expect(invite).toHaveBeenCalledWith([{ email: 'ada@corp.example' }, { email: 'femi@acme.example' }], undefined));
    const problems = await within(dialog).findByRole('alert');
    expect(problems).toHaveTextContent(m.inviteDialog.why.own_domain('corp.example'));
    expect(problems).toHaveTextContent(m.inviteDialog.why.guests_disabled('Northwind Studio'));
  });

  it('takes at most 50 addresses at a time', async () => {
    const { invite } = await open();
    const dialog = await openInvite();
    await userEvent.click(within(dialog).getByRole('textbox', { name: m.inviteDialog.field }));
    await userEvent.paste(Array.from({ length: 51 }, (_, i) => `p${i}@client.example`).join(', '));
    expect(within(dialog).getByText(m.inviteDialog.tooMany(50))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: m.inviteDialog.send(51) })).toBeDisabled();
    expect(invite).not.toHaveBeenCalled();
  });

  it('asks for the second step when the server wants it, and keeps the addresses', async () => {
    const invite = vi.fn(async () => {
      throw new ApiError({ status: 403, code: 'MFA_REQUIRED', message: 'second step' });
    });
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    expect(await within(dialog).findByText(m.failed_.secondStep)).toBeInTheDocument();
    expect(within(dialog).getByRole('list', { name: m.inviteDialog.added })).toHaveTextContent('ada@client.example');
  });

  it('says the organisation needs a verified domain before it can invite guests, and points to Domains', async () => {
    const invite = vi.fn(async () => {
      throw new ApiError({ status: 422, code: 'DOMAIN_NOT_VERIFIED', message: 'no domain' });
    });
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    expect(await within(dialog).findByText(m.failed_.noDomain)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: m.inviteDialog.toDomains })).toHaveAttribute('href', '/u/0/domains');
  });

  it('shows no guest ID for a guest from before guest IDs', async () => {
    await open([{ ...chidi, guestAddress: null }]);
    expect(rowOf('Chidi Eze')).toHaveTextContent('chidi.eze@partner.example');
    expect(rowOf('Chidi Eze')).not.toHaveTextContent('Guest ID');
  });

  it('shows who invited each guest and from where, naming a former member, and a dash when it isn’t known', async () => {
    await open([chidi, ife, guest('m-old', 'old@client.example')]);
    expect(rowOf('Chidi Eze')).toHaveTextContent(`Ngozi Adeyemi · ${m.source.chat}`);
    expect(rowOf('ife.balogun@studio.example')).toHaveTextContent(`Kofi Mensah · Former member · ${m.source.platform}`);
    expect(rowOf('old@client.example')).toHaveTextContent(m.unknownInviter);
    expect(rowOf('Chidi Eze')).toHaveTextContent('Invited by Ngozi Adeyemi in Chat');
  });

  it('sends the note with the invitation, and refuses a note over the limit before sending', async () => {
    const { invite } = await open();
    const dialog = await openInvite();
    await typeAddresses(dialog, 'ada@client.example{Enter}');
    const note = within(dialog).getByRole('textbox', { name: /Note/ });
    await userEvent.click(note);
    await userEvent.paste('x'.repeat(501));
    expect(within(dialog).getByText(m.inviteDialog.noteTooLong(500))).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) })).toBeDisabled();
    await userEvent.clear(note);
    await userEvent.type(note, 'Welcome to the Lagos project.');
    expect(within(dialog).getByText(m.inviteDialog.noteCount(29, 500))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    await waitFor(() => expect(invite).toHaveBeenCalledWith([{ email: 'ada@client.example' }], 'Welcome to the Lagos project.'));
  });

  it('words another organisation’s domain, and a refusal from the central rate limit as any other failure', async () => {
    const invite = vi
      .fn()
      .mockResolvedValueOnce({ items: [{ email: 'bisi@brightlaw.example', result: 'refused', reason: 'other_organisation' }] })
      .mockRejectedValueOnce(new ApiError({ status: 429, code: 'TOO_MANY_REQUESTS', message: 'slow down', details: { limit: 100 } }));
    await open(board, { invite });
    const dialog = await openInvite();
    await typeAddresses(dialog, 'bisi@brightlaw.example{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    expect(await within(dialog).findByText(m.inviteDialog.why.other_organisation('brightlaw.example'))).toBeInTheDocument();
    await userEvent.click(within(dialog).getAllByRole('button', { name: m.inviteDialog.remove('bisi@brightlaw.example') })[0]!);
    await typeAddresses(dialog, 'ada@client.example{Enter}');
    await userEvent.click(within(dialog).getByRole('button', { name: m.inviteDialog.send(1) }));
    expect(await within(dialog).findByText(m.failed_.server)).toBeInTheDocument();
  });

  it('offers each guest’s actions: Resend or Reset password and Send email on hover, the rest under ⋮', async () => {
    await open();
    const ifeRow = rowOf('ife.balogun@studio.example')!;
    expect(within(ifeRow).getByRole('button', { name: m.row.resend('ife.balogun@studio.example') })).toBeInTheDocument();
    expect(within(ifeRow).getByRole('link', { name: m.row.email('ife.balogun@studio.example') })).toHaveAttribute('href', 'mailto:ife.balogun%40studio.example');
    const chidiRow = rowOf('Chidi Eze')!;
    expect(within(chidiRow).getByRole('button', { name: m.row.reset('Chidi Eze') })).toBeInTheDocument();
    await userEvent.click(within(chidiRow).getByRole('button', { name: m.row.menu('Chidi Eze') }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([m.row.resetItem, m.row.emailItem, m.row.groups, m.row.signOut, m.row.suspend, m.row.remove]);
  });

  it('removes one guest from its row on the member route, after asking, and stays on the list', async () => {
    const remove = vi.fn(async () => null);
    const env = setup(board, {});
    Object.assign(env.api.tenants.members, { remove });
    render(<Page env={env} />, { wrapper: env.wrapper });
    await screen.findByRole('table', { name: m.table });
    await userEvent.click(within(rowOf('Chidi Eze')!).getByRole('button', { name: m.row.menu('Chidi Eze') }));
    await userEvent.click(await screen.findByRole('menuitem', { name: m.row.remove }));
    const confirm = screen.getByRole('alertdialog', { name: m.remove.title('Chidi Eze', 1) });
    expect(confirm).toHaveTextContent(m.remove.body(1, 'Northwind Studio'));
    await userEvent.click(within(confirm).getByRole('button', { name: m.remove.confirm(1) }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('m-chidi'));
    expect(env.navigate).not.toHaveBeenCalled();
  });

  it('resends a selected invited guest’s invitation and offers Send email and Add to group in the bar', async () => {
    const { invite } = await open();
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('ife.balogun@studio.example') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Chidi Eze') }));
    const bar = screen.getByRole('toolbar', { name: m.bulk.label });
    expect(within(bar).getByRole('link', { name: m.bulk.email })).toHaveAttribute('href', 'mailto:?bcc=ife.balogun%40studio.example,chidi.eze%40partner.example');
    expect(within(bar).getByRole('button', { name: m.bulk.addToGroup })).toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: m.bulk.resend }));
    await waitFor(() => expect(invite).toHaveBeenCalledWith([{ email: 'ife.balogun@studio.example' }]));
    expect(notify).toHaveBeenCalledWith(m.bulk.resent(1), 'success');
  });

  it('adds the selected guests to a group that takes outside members, and says who it didn’t take', async () => {
    const support = { _id: 'g-support', name: 'Support', email: 'support@northwind.example', allowExternalMembers: true, labels: ['mailing'] };
    const finance = { _id: 'g-finance', name: 'Finance', email: 'finance@northwind.example', allowExternalMembers: true, labels: ['security'] };
    const lagos = { _id: 'g-lagos', name: 'Lagos office', email: 'lagos@northwind.example', allowExternalMembers: false, labels: [] };
    const env = setup();
    const add = vi.fn(async () => ({ dryRun: false, added: [{ subject: 'user:g-m-chidi' }], alreadyMember: [], skipped: [{ email: idOf('ife.balogun@studio.example'), reason: 'EXTERNAL_NOT_ALLOWED' }] }));
    Object.assign(env.api.tenants.groups, { list: vi.fn(async () => ({ items: [finance, lagos, support], meta: { page: 1, limit: 100, total: 3, totalPages: 1, nextPage: null, previousPage: null } })), members: { add } });
    render(<Page env={env} />, { wrapper: env.wrapper });
    await screen.findByRole('table', { name: m.table });
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('Chidi Eze') }));
    await userEvent.click(screen.getByRole('checkbox', { name: m.select('ife.balogun@studio.example') }));
    await userEvent.click(within(screen.getByRole('toolbar', { name: m.bulk.label })).getByRole('button', { name: m.bulk.addToGroup }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Support']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Support' }));
    await waitFor(() => expect(add).toHaveBeenCalledWith('g-support', [{ email: idOf('chidi.eze@partner.example') }, { email: idOf('ife.balogun@studio.example') }]));
    expect(notify).toHaveBeenCalledWith(`${m.bulk.added(1, 'Support')} ${m.bulk.notAdded(1, 'Support')}`, 'info');
  });

  it('names the guests whose invitations weren’t sent again, and words a whole refusal', async () => {
    const third = guest('m-tolu', 'tolu@client.example', { status: 'invited' });
    const invite = vi
      .fn()
      .mockResolvedValueOnce({ items: [ok('ife.balogun@studio.example', 'already_guest'), { email: 'tolu@client.example', result: 'refused', reason: 'guests_disabled' }] })
      .mockRejectedValueOnce(new ApiError({ status: 429, code: 'TOO_MANY_REQUESTS', message: 'x', details: { limit: 100 } }));
    await open([chidi, ife, third], { invite });
    const pick = async () => {
      for (const name of ['ife.balogun@studio.example', 'tolu@client.example']) await userEvent.click(screen.getByRole('checkbox', { name: m.select(name) }));
      await userEvent.click(within(screen.getByRole('toolbar', { name: m.bulk.label })).getByRole('button', { name: m.bulk.resend }));
    };
    await pick();
    await waitFor(() => expect(notify).toHaveBeenCalledWith(`${m.bulk.resent(1)} ${m.bulk.notResent(['tolu@client.example'])}`, 'info'));
    await pick();
    await waitFor(() => expect(notify).toHaveBeenCalledWith(m.failed_.server, 'danger'));
  });
});
