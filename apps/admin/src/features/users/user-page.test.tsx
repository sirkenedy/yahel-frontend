import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../toast';
import { actionMessages as a, activityMessages as act, personWords as w, roleWords as r, securityMessages as sec, tabMessages as t, userMessages as m } from './messages';
import { whenOf } from './people';
import { admin, blankProfile, invited, member, owner, suspended, testSession } from './test-session';
import { guestEmailOf } from './guests';
import { UserPage } from './user-page';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

function Toast() {
  const toast = useToast();
  return toast ? <p role="status">{toast.text}</p> : null;
}

const kofi = member({ _id: 'm-5', globalIdentityId: 'g-5', ouPath: '/lagos', profile: { ...blankProfile, employee: { ...blankProfile.employee, jobTitle: 'Operations lead' } } });

const ownAccount = member({ _id: 'm-own', globalIdentityId: 'g-own', person: { displayName: 'Bisi Ade', firstName: 'Bisi', lastName: 'Ade', email: 'bisi@mail.example', photoUrl: null, accountType: 'personal' } });
const named = member({ _id: 'm-6', globalIdentityId: 'g-6', lastSignInAt: '2026-11-03T10:00:00Z', person: { displayName: 'Kofi Asante', firstName: 'Kofi', lastName: 'Asante', email: 'kofi.asante@northwind.example', photoUrl: null, accountType: 'managed' } });

const guest = member({ _id: 'm-guest', globalIdentityId: 'g-guest', role: 'GUEST', type: 'guest', ou: { _id: 'ou-guests', name: 'Guests', path: '/guests' }, person: { displayName: 'Chidi Eze', firstName: 'Chidi', lastName: 'Eze', email: 'chidi.eze@partner.example', photoUrl: null, accountType: 'personal' } });

const invitedGuest = member({ _id: 'm-ife', globalIdentityId: 'g-ife', role: 'GUEST', type: 'guest', status: 'invited', realEmail: 'ife.balogun@studio.example', ou: { _id: 'ou-guests', name: 'Guests', path: '/guests' }, person: { displayName: 'ife.balogun@studio.example', firstName: null, lastName: null, email: 'ife.balogun_studio.example@northwind.example.guest.yahel.example', photoUrl: null, accountType: 'guest' } });

const removed = (id: string, restorableUntil: string | null) => member({ _id: id, globalIdentityId: `g-${id}`, status: 'removed', removedAt: '2026-11-01T10:00:00Z', restorableUntil, person: { displayName: 'Emeka Obi', firstName: 'Emeka', lastName: 'Obi', email: 'emeka@northwind.example', photoUrl: null, accountType: 'managed' } });
const restorable = removed('m-del', new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString());
const expired = removed('m-old', '2026-01-01T00:00:00Z');

const show = (id: string, overrides: Record<string, unknown> = {}) => {
  const all = { update: vi.fn(async () => ({})), suspend: vi.fn(async () => ({})), reactivate: vi.fn(async () => ({})), remove: vi.fn(async () => null), restore: vi.fn(async () => ({})), resendInvite: vi.fn(async () => null), cancelInvite: vi.fn(async () => null), ...overrides };
  const { session, wrapper, api } = testSession([owner, admin, invited, suspended, kofi, named, ownAccount, guest, invitedGuest, restorable, expired], all);
  render(
    <>
      <UserPage session={session} tenantId="t-1" memberId={id} slot="0" organisation="Northwind Studio" crumbs={[{ label: 'Users' }]} crumbsLabel="Breadcrumb" />
      <Toast />
    </>,
    { wrapper },
  );
  return api.tenants.members as typeof api.tenants.members & typeof all;
};

beforeEach(() => {
  dismissToast();
  navigate.mockReset();
});

describe('UserPage', () => {
  it('shows the person with their unit, role card and profile, and the parts that come later', async () => {
    show('m-5');
    expect(await screen.findByRole('heading', { level: 1, name: w.unnamed })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: m.unitChip('Lagos office') })).toBeInTheDocument();
    expect(screen.getByText(r.MEMBER.name)).toBeInTheDocument();
    expect(screen.getByText('Operations lead')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: a.signOut })).toBeEnabled();
    expect(screen.getByRole('button', { name: a.resetPassword })).toBeEnabled();
    await userEvent.click(screen.getByRole('tab', { name: t.security }));
    expect(screen.getByRole('button', { name: sec.allow })).toHaveAccessibleDescription(sec.allowWhy);
    expect(await screen.findByRole('button', { name: sec.getBackup })).toHaveAccessibleDescription(/needs an authenticator app first/);
    expect(screen.getByRole('region', { name: sec.password })).toHaveTextContent(sec.neverChanged);
    await userEvent.click(screen.getByRole('tab', { name: t.activity }));
    expect(screen.getByRole('link', { name: act.viewLabel(act.checks('Northwind Studio')[0]!) })).toHaveAttribute('href', '/u/0/later/alerts');
  });

  it('hides what can’t be done to your own account, as the prototype does', async () => {
    show('m-me');
    expect(await screen.findByRole('heading', { level: 1, name: 'Amara Okafor' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: a.suspend })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.change })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.removeUser })).not.toBeInTheDocument();
    expect(screen.getAllByRole('toolbar', { name: m.quick })[0]!.querySelectorAll('button, a')).toHaveLength(3);
  });

  it('keeps the Remove card for someone invited, with Cancel invitation as its own action', async () => {
    show('m-2');
    expect(await screen.findByRole('button', { name: m.removeUser })).toBeEnabled();
    expect(screen.getByRole('button', { name: a.cancelInvite })).toBeEnabled();
  });

  it('suspends after listing what it means', async () => {
    const api = show('m-5');
    await userEvent.click(await screen.findByRole('button', { name: a.suspend }));
    const dialog = screen.getByRole('alertdialog', { name: a.suspendDialog.title(a.thisPerson) });
    expect(dialog).toHaveTextContent(a.suspendDialog.points(null)[3]!);
    await userEvent.click(within(dialog).getByRole('button', { name: a.suspend }));
    expect(api.suspend).toHaveBeenCalledWith('m-5');
  });

  it('deletes in three steps with archive and moving data coming soon, then Undo restores them', async () => {
    const api = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: m.removeUser }));
    const dialog = screen.getByRole('dialog', { name: 'Kofi Asante' });
    expect(within(dialog).getByRole('button', { name: a.remove.archive })).toHaveAttribute('aria-disabled', 'true');
    expect(dialog).toHaveTextContent(a.remove.soon);
    expect(within(dialog).queryByRole('button', { name: a.cancel })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: a.remove.continue }));
    expect(within(dialog).getByRole('switch', { name: a.remove.move })).toBeDisabled();
    const confirm = within(dialog).getByRole('button', { name: a.remove.confirm('Kofi') });
    expect(confirm).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('checkbox', { name: a.remove.understand('Kofi') }));
    await userEvent.click(confirm);
    expect(api.remove).toHaveBeenCalledWith('m-6');
    expect(await within(dialog).findByText(a.remove.beingDeleted('Kofi Asante'))).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: a.remove.undo }));
    expect(api.restore).toHaveBeenCalledWith('m-6');
  });

  it('shows a deleted person as deleted, with only Restore, and restores them', async () => {
    const api = show('m-del');
    expect(await screen.findByRole('region', { name: m.deletedTitle('Emeka') })).toHaveTextContent(m.deletedBody);
    expect(screen.getByText(m.deletedChip)).toBeInTheDocument();
    expect(screen.getByText(/^\d+ days left to restore$/)).toBeInTheDocument();
    for (const name of [m.removeUser, m.editName, m.change, m.edit, m.manage]) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: m.quick })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: t.security })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.restore }));
    expect(api.restore).toHaveBeenCalledWith('m-del');
  });

  it('offers no Restore once a deleted person can’t be restored', async () => {
    show('m-old');
    expect(await screen.findByRole('region', { name: m.deletedTitle('Emeka') })).toHaveTextContent(m.deletedGone);
    expect(screen.queryByRole('button', { name: m.restore })).not.toBeInTheDocument();
  });

  it('words a refused Undo', async () => {
    show('m-6', { restore: vi.fn(async () => Promise.reject(new ApiError({ status: 410, code: 'MEMBER_RESTORE_EXPIRED', message: 'expired' }))) });
    await userEvent.click(await screen.findByRole('button', { name: m.removeUser }));
    await userEvent.click(screen.getByRole('button', { name: a.remove.continue }));
    await userEvent.click(screen.getByRole('checkbox', { name: a.remove.understand('Kofi') }));
    await userEvent.click(screen.getByRole('button', { name: a.remove.confirm('Kofi') }));
    await userEvent.click(await screen.findByRole('button', { name: a.remove.undo }));
    expect(await screen.findByText(a.failed.expired)).toBeInTheDocument();
  });

  it('makes someone a super admin from the role panel', async () => {
    const api = show('m-5');
    await userEvent.click(await screen.findByRole('button', { name: m.change }));
    await userEvent.click(screen.getByRole('radio', { name: new RegExp(r.ADMIN.name) }));
    await userEvent.click(screen.getByRole('button', { name: a.role.saveRole }));
    expect(api.update).toHaveBeenCalledWith('m-5', { role: 'ADMIN' });
  });

  it('saves the job title and department as employee information, clearing what is emptied', async () => {
    const api = show('m-5');
    await userEvent.click(await screen.findByRole('button', { name: m.edit }));
    const panel = screen.getByRole('dialog', { name: a.edit.title(a.thisPerson) });
    await userEvent.clear(within(panel).getByRole('textbox', { name: new RegExp(a.edit.jobTitle) }));
    await userEvent.type(within(panel).getByRole('textbox', { name: new RegExp(a.edit.department) }), 'Operations');
    await userEvent.click(within(panel).getByRole('button', { name: a.save }));
    expect(api.update).toHaveBeenCalledWith('m-5', { profile: { employee: { jobTitle: null, department: 'Operations' } } });
  });

  it('names someone and shows their last sign-in from what the membership carries', async () => {
    show('m-6');
    expect(await screen.findByRole('heading', { level: 1, name: 'Kofi Asante' })).toBeInTheDocument();
    expect(screen.getByText(m.lastSignedIn(whenOf('2026-11-03T10:00:00Z') ?? ''), { exact: false })).toBeInTheDocument();
  });

  it('picks a unit, says the move is checked first, and moves only once it is confirmed', async () => {
    const api = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Northwind Studio') }));
    const panel = screen.getByRole('dialog', { name: a.unit.title('Kofi') });
    expect(panel).toHaveTextContent(a.unit.lede);
    expect(within(panel).getByRole('radio', { name: /^Northwind Studio/ })).toHaveTextContent(a.unit.now);
    expect(within(panel).getByRole('button', { name: a.unit.moveNothing })).toBeDisabled();
    expect(panel).not.toHaveTextContent(a.unit.note('Kofi'));

    await userEvent.click(within(panel).getByRole('radio', { name: /^Guests/ }));
    expect(within(panel).getByRole('radio', { name: /^Guests/ })).toHaveAttribute('aria-checked', 'false');
    expect(within(panel).getByRole('button', { name: a.unit.moveNothing })).toBeDisabled();

    await userEvent.click(within(panel).getByRole('radio', { name: /^Design team/ }));
    expect(panel).toHaveTextContent(a.unit.note('Kofi'));
    expect(panel).not.toHaveTextContent('straight away');
    await userEvent.click(within(panel).getByRole('button', { name: a.unit.move('Design team') }));
    expect(api.changeUnit).not.toHaveBeenCalled();

    const confirm = screen.getByRole('dialog', { name: 'Move Kofi Asante to Design team?' });
    expect(confirm).toHaveTextContent('FromNorthwind Studio');
    expect(confirm).toHaveTextContent('ToNorthwind Studio › Lagos office › Design team');
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move Kofi' }));
    expect(api.changeUnit).toHaveBeenCalledWith('m-6', 'ou-design');
    expect(await screen.findByText('Kofi Asante moved to Design team. Changes can take up to 24 hours to reach everyone.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: a.unit.title('Kofi') })).not.toBeInTheDocument();
  });

  it('goes back to the panel when the confirmation is cancelled', async () => {
    const api = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Northwind Studio') }));
    await userEvent.click(screen.getByRole('radio', { name: /^Lagos office/ }));
    await userEvent.click(screen.getByRole('button', { name: a.unit.move('Lagos office') }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Move Kofi Asante to Lagos office?' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Move Kofi Asante to Lagos office?' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: a.unit.title('Kofi') })).toBeInTheDocument();
    expect(api.changeUnit).not.toHaveBeenCalled();
  });

  it('sends a move once while it is under way', async () => {
    const api = show('m-6', { changeUnit: vi.fn(() => new Promise(() => undefined)) });
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Northwind Studio') }));
    await userEvent.click(screen.getByRole('radio', { name: /^Lagos office/ }));
    await userEvent.click(screen.getByRole('button', { name: a.unit.move('Lagos office') }));
    const confirm = screen.getByRole('dialog', { name: 'Move Kofi Asante to Lagos office?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Move Kofi' }));
    const pending = await within(confirm).findByRole('button', { name: 'Moving…' });
    await userEvent.click(pending);
    expect(api.changeUnit).toHaveBeenCalledTimes(1);
    expect(within(confirm).getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('says why a move was refused', async () => {
    show('m-6', { changeUnit: vi.fn(async () => Promise.reject(new ApiError({ status: 403, code: 'MEMBER_SELF_ACTION_FORBIDDEN', message: 'x' }))) });
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Northwind Studio') }));
    await userEvent.click(screen.getByRole('radio', { name: /^Lagos office/ }));
    await userEvent.click(screen.getByRole('button', { name: a.unit.move('Lagos office') }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Move Kofi Asante to Lagos office?' })).getByRole('button', { name: 'Move Kofi' }));
    expect(await screen.findByText(a.failed.you)).toBeInTheDocument();
  });

  it('keeps a guest in Guests instead of opening the panel', async () => {
    show('m-guest');
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Guests') }));
    expect(await screen.findByText(a.unit.guestStays)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets a guest’s name and profile be edited, but not their address or aliases', async () => {
    show('m-ife');
    expect(within(await screen.findByRole('region', { name: m.addresses })).queryByRole('button', { name: m.manage })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.editGuestName }));
    const panel = await screen.findByRole('dialog');
    expect(within(panel).getByRole('textbox', { name: a.edit.first })).toBeEnabled();
    expect(within(panel).queryByRole('textbox', { name: a.edit.address })).not.toBeInTheDocument();
  });

  it('leaves a personal account’s name and address to its owner, but lets its profile be edited', async () => {
    show('m-own');
    expect(within(await screen.findByRole('region', { name: m.addresses })).queryByRole('button', { name: m.manage })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.editGuestName })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: m.editName })).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('region', { name: m.profile })).getByRole('button', { name: m.edit }));
    const panel = await screen.findByRole('dialog');
    expect(within(panel).queryByRole('textbox', { name: a.edit.first })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('textbox', { name: a.edit.address })).not.toBeInTheDocument();
    expect(within(panel).getByText(a.edit.ledePersonal)).toBeInTheDocument();
    expect(within(panel).getByRole('textbox', { name: new RegExp(a.edit.jobTitle) })).toBeEnabled();
  });

  it('resends sign-in details to someone invited', async () => {
    const api = show('m-2');
    await userEvent.click(await screen.findByRole('button', { name: a.resend }));
    expect(api.resendInvite).toHaveBeenCalled();
    expect(await screen.findByText(a.done_.resent(a.thisPerson).replace(/^s/, 'S'))).toBeInTheDocument();
  });

  it('sends a guest’s invitation again through the invite route, to their real email', async () => {
    const invite = vi.fn(async () => ({ items: [{ email: 'ife.balogun@studio.example', result: 'guest', status: 'already_guest', memberId: 'm-ife', identityId: 'g-ife', guestAddress: null }] }));
    const api = show('m-ife', { guests: { invite } });
    await userEvent.click(await screen.findByRole('button', { name: a.resend }));
    expect(invite).toHaveBeenCalledWith([{ email: 'ife.balogun@studio.example' }]);
    expect(api.resendInvite).not.toHaveBeenCalled();
    expect(await screen.findByText(a.done_.inviteResent('ife.balogun@studio.example'))).toBeInTheDocument();
  });

  it('never sends a guest account’s invitation to its guest ID, and says when the person now has their own account', async () => {
    const invite = vi.fn(async () => ({ items: [{ email: 'x', result: 'external' }] }));
    const noEmail = { ...invitedGuest, realEmail: undefined, inviteSentTo: null };
    expect(guestEmailOf(noEmail)).toBeNull();
    expect(guestEmailOf({ ...noEmail, person: { ...noEmail.person!, accountType: 'personal', email: 'chidi.eze@partner.example' } })).toBe('chidi.eze@partner.example');
    show('m-ife', { guests: { invite } });
    await userEvent.click(await screen.findByRole('button', { name: a.resend }));
    expect(await screen.findByText(a.failed.resendRefused.external)).toBeInTheDocument();
  });

  it('says why a guest’s invitation couldn’t go again', async () => {
    const invite = vi.fn(async () => ({ items: [{ email: 'ife.balogun@studio.example', result: 'refused', reason: 'guests_disabled' }] }));
    show('m-ife', { guests: { invite } });
    await userEvent.click(await screen.findByRole('button', { name: a.resend }));
    expect(await screen.findByText(a.failed.resendRefused.guests_disabled)).toBeInTheDocument();
  });

  it('restores access for someone suspended', async () => {
    const api = show('m-4');
    await userEvent.click(await screen.findByRole('button', { name: a.restoreAccess }));
    expect(api.reactivate).toHaveBeenCalledWith('m-4');
  });

  it('says when the person is no longer in the organisation', async () => {
    show('m-gone');
    expect(await screen.findByText(m.gone)).toBeInTheDocument();
  });
});
