import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../toast';
import { actionMessages as a, activityMessages as act, personWords as w, roleWords as r, securityMessages as sec, tabMessages as t, userMessages as m } from './messages';
import { whenOf } from './people';
import { admin, blankProfile, invited, member, owner, suspended, testSession } from './test-session';
import { UserPage } from './user-page';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

function Toast() {
  const toast = useToast();
  return toast ? <p role="status">{toast.text}</p> : null;
}

const kofi = member({ _id: 'm-5', globalIdentityId: 'g-5', ouPath: '/lagos', profile: { ...blankProfile, employee: { ...blankProfile.employee, jobTitle: 'Operations lead' } } });

const named = member({ _id: 'm-6', globalIdentityId: 'g-6', lastSignInAt: '2026-11-03T10:00:00Z', person: { displayName: 'Kofi Asante', firstName: 'Kofi', lastName: 'Asante', email: 'kofi.asante@northwind.example', photoUrl: null, accountType: 'managed' } });

const show = (id: string, overrides: Record<string, unknown> = {}) => {
  const all = { update: vi.fn(async () => ({})), suspend: vi.fn(async () => ({})), reactivate: vi.fn(async () => ({})), remove: vi.fn(async () => null), resendInvite: vi.fn(async () => null), cancelInvite: vi.fn(async () => null), ...overrides };
  const { session, wrapper, api } = testSession([owner, admin, invited, suspended, kofi, named], all);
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
    expect(screen.queryByRole('status', { name: sec.later })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: sec.allow })).toHaveAccessibleDescription(sec.allowWhy);
    expect(screen.getByRole('button', { name: sec.getBackup })).toHaveAccessibleDescription(sec.backupWhy);
    expect(screen.getByRole('region', { name: sec.password })).toHaveTextContent(sec.notShared);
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

  it('deletes only after the person ticks that nothing is handed over, then goes back to Users', async () => {
    const api = show('m-5');
    await userEvent.click(await screen.findByRole('button', { name: m.removeUser }));
    await userEvent.click(screen.getByRole('button', { name: new RegExp(a.remove.delete) }));
    const confirm = screen.getByRole('button', { name: a.remove.confirm(a.thisPerson) });
    expect(confirm).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: a.remove.understand(a.thisPerson) }));
    await userEvent.click(confirm);
    expect(api.remove).toHaveBeenCalledWith('m-5');
    expect(navigate).toHaveBeenCalledWith({ to: '/u/$slot/users', params: { slot: '0' } });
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

  it('moves someone to another unit', async () => {
    const api = show('m-5');
    await userEvent.click(await screen.findByRole('button', { name: m.unitChip('Lagos office') }));
    await userEvent.click(screen.getByRole('radio', { name: /Design team/ }));
    await userEvent.click(screen.getByRole('button', { name: a.unit.move('Design team') }));
    expect(api.changeUnit).toHaveBeenCalledWith('m-5', 'ou-design');
  });

  it('resends sign-in details to someone invited', async () => {
    const api = show('m-2');
    await userEvent.click(await screen.findByRole('button', { name: a.resend }));
    expect(api.resendInvite).toHaveBeenCalled();
    expect(await screen.findByText(a.done_.resent(a.thisPerson).replace(/^s/, 'S'))).toBeInTheDocument();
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
