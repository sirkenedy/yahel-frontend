import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { MemberAlias, WorkspaceMember } from '@yahel/api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../toast';
import { actionMessages as a, securityMessages as sec, tabMessages as t, userMessages as m } from './messages';
import { admin, blankProfile, invited, member, owner, pageOf, securityOf, suspended, testSession } from './test-session';
import { UserPage } from './user-page';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

function Toast() {
  const toast = useToast();
  return toast ? <p role="status">{toast.text}</p> : null;
}

const kofi = member({
  _id: 'm-6',
  globalIdentityId: 'g-6',
  person: { displayName: 'Kofi Mensah', firstName: 'Kofi', lastName: 'Mensah', email: 'kofi@northwind.example', photoUrl: null, accountType: 'managed' },
  profile: { ...blankProfile, contact: { ...blankProfile.contact, email: 'kofi.mensah@example.com', phone: '+234 802 555 0187' }, employee: { ...blankProfile.employee, jobTitle: 'Operations lead' } },
  twoStep: { enrolled: true, methods: ['totp', 'passkey'], required: true },
});
const tunde = member({ _id: 'm-7', globalIdentityId: 'g-7', status: 'invited', inviteSentTo: 'tunde.bakare@example.com', person: { displayName: 'Tunde Bakare', firstName: 'Tunde', lastName: 'Bakare', email: 'tunde@northwind.example', photoUrl: null, accountType: 'managed' } });
const alias = (address: string): MemberAlias => ({ _id: `a-${address}`, address, domain: 'northwind.example', createdAt: '2026-11-03T10:00:00Z' });
const refused = (code: string, suggestions?: string[]) => new ApiError({ status: 409, code, message: code, suggestions });

const show = (id: string, overrides: Record<string, unknown> = {}, extra: WorkspaceMember[] = []) => {
  const aliases = { list: vi.fn(async () => pageOf([alias('k.mensah@northwind.example')] as unknown as WorkspaceMember[])), add: vi.fn(async () => alias('hello@northwind.example')), remove: vi.fn(async () => null) };
  const all = {
    update: vi.fn(async () => ({})),
    resetPassword: vi.fn(async () => ({ resetId: 'r-1', password: 'Harmattan-lagoon-47!', requireChangeAtNextSignIn: true })),
    emailPassword: vi.fn(async () => null),
    signOut: vi.fn(async () => ({ revokedSessions: 3 })),
    updateSecurity: vi.fn(async () => ({ requirePasswordChange: true })),
    changePrimaryAddress: vi.fn(async () => ({ email: 'kofi.mensah@northwind.example', previousEmailKeptAsAlias: 'kofi@northwind.example', signInDetailsResent: false })),
    resendInvite: vi.fn(async () => null),
    aliases,
    ...overrides,
  };
  const { session, wrapper, api } = testSession([owner, admin, invited, suspended, kofi, tunde, ...extra], all);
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

describe('the header', () => {
  it('shows the real name, the address with Copy, the status, role and when they last signed in', async () => {
    show('m-6');
    expect(await screen.findByRole('heading', { level: 1, name: 'Kofi Mensah' })).toBeInTheDocument();
    expect(screen.getAllByText('kofi@northwind.example')[0]).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.copyAddress })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: m.editName })).toBeInTheDocument();
    expect(screen.getByText(m.notSignedIn, { exact: false })).toHaveTextContent(/Added/);
  });

  it('tells where an invited person’s sign-in details went, with Resend', async () => {
    const api = show('m-7');
    expect(await screen.findByText(m.invitedSentTo('tunde.bakare@example.com'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: a.resend }));
    expect(api.resendInvite).toHaveBeenCalledWith('m-7');
  });
});

describe('reset password', () => {
  it('generates one, shows it once with Copy, and emails it to them', async () => {
    const api = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    const dialog = screen.getByRole('dialog', { name: a.reset.title('Kofi') });
    expect(within(dialog).getByRole('switch', { name: a.reset.askChange })).toBeChecked();
    expect(within(dialog).getByRole('switch', { name: a.reset.signOut })).not.toBeChecked();
    await userEvent.click(within(dialog).getByRole('switch', { name: a.reset.signOut }));
    await userEvent.click(within(dialog).getByRole('button', { name: a.resetPassword }));
    expect(api.resetPassword).toHaveBeenCalledWith('m-6', { mode: 'generate', requireChangeAtNextSignIn: true, signOutEverywhere: true });
    expect(await within(dialog).findByText('Harmattan-lagoon-47!')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: a.reset.copy })).toBeInTheDocument();
    expect(dialog).toHaveTextContent(a.reset.doneNote('Kofi', true, false));
    await userEvent.click(within(dialog).getByRole('button', { name: a.reset.emailIt }));
    expect(api.emailPassword).toHaveBeenCalledWith('m-6', 'r-1', { sendTo: 'personal_email' });
    expect(await screen.findByText(a.reset.emailed('Kofi'))).toBeInTheDocument();
  });

  it('takes a typed password of 8 to 128 characters of any kind, with the meter, and offers no email for it', async () => {
    const api = show('m-6', { resetPassword: vi.fn(async () => ({ resetId: null, requireChangeAtNextSignIn: false })) });
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    const dialog = screen.getByRole('dialog', { name: a.reset.title('Kofi') });
    await userEvent.click(within(dialog).getByRole('radio', { name: new RegExp(a.reset.own) }));
    const field = () => within(dialog).getByLabelText(a.reset.password, { selector: 'input' });
    await userEvent.type(field(), 'lagos26');
    expect(within(dialog).getByText(a.reset.strength(1, 7))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: a.resetPassword }));
    expect(within(dialog).getByText(a.reset.tooShort)).toBeInTheDocument();
    await userEvent.clear(field());
    await userEvent.click(field());
    await userEvent.paste('a'.repeat(129));
    await userEvent.click(within(dialog).getByRole('button', { name: a.resetPassword }));
    expect(within(dialog).getByText(a.reset.tooLong)).toBeInTheDocument();
    expect(api.resetPassword).not.toHaveBeenCalled();
    await userEvent.clear(field());
    await userEvent.type(field(), 'lagos lagoon');
    expect(within(dialog).getByText(a.reset.strength(3, 12))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('switch', { name: a.reset.askChange }));
    await userEvent.click(within(dialog).getByRole('button', { name: a.resetPassword }));
    expect(api.resetPassword).toHaveBeenCalledWith('m-6', { mode: 'set', password: 'lagos lagoon', requireChangeAtNextSignIn: false, signOutEverywhere: false });
    expect(await within(dialog).findByRole('button', { name: a.done })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: a.reset.emailIt })).not.toBeInTheDocument();
  });

  it('points to Resend sign-in details when they haven’t signed in yet', async () => {
    show('m-6', { resetPassword: vi.fn(async () => Promise.reject(refused('MEMBER_INVITE_PENDING'))) });
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: a.resetPassword }));
    expect(await screen.findByText(a.whyNot.resetInvited('Kofi'))).toBeInTheDocument();
  });

  it('says why an account the organisation doesn’t manage can’t be reset, and why an email can’t go', async () => {
    show('m-6', { resetPassword: vi.fn(async () => Promise.reject(refused('MEMBER_NOT_MANAGED'))) });
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: a.resetPassword }));
    expect(await screen.findByText(a.failed.notManaged)).toBeInTheDocument();
  });

  it('is off for someone invited, with the reason', async () => {
    show('m-7');
    expect(await screen.findByRole('button', { name: a.resetPassword })).toHaveAccessibleDescription(a.whyNot.resetInvited('Tunde'));
  });

  it('is off on your own page, with the reason', async () => {
    show('m-me');
    const reset = await screen.findByRole('button', { name: a.resetPassword });
    expect(reset).toBeDisabled();
    expect(reset).toHaveAccessibleDescription(a.whyNot.you);
    expect(screen.getByRole('button', { name: a.signOut })).toHaveAccessibleDescription(a.whyNot.you);
  });
});

describe('sign out everywhere', () => {
  it('asks first, then signs them out on every device', async () => {
    const api = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: a.signOut }));
    const dialog = screen.getByRole('alertdialog', { name: a.signOutDialog.title('Kofi') });
    expect(api.signOut).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: a.signOut }));
    expect(api.signOut).toHaveBeenCalledWith('m-6');
    expect(await screen.findByText(a.done_.signedOut('Kofi'))).toBeInTheDocument();
  });
});

describe('the Edit panel', () => {
  const open = async () => {
    await userEvent.click(await screen.findByRole('button', { name: m.editName }));
    return screen.getByRole('dialog', { name: a.edit.title('Kofi') });
  };

  it('changes the name and the address, keeping the old one as an alias', async () => {
    const api = show('m-6', { changePrimaryAddress: vi.fn(async () => ({ email: 'kofi.mensah@northwind.example', previousEmailKeptAsAlias: 'kofi@northwind.example', signInDetailsResent: true })) });
    const panel = await open();
    await userEvent.clear(within(panel).getByRole('textbox', { name: a.edit.last }));
    await userEvent.type(within(panel).getByRole('textbox', { name: a.edit.last }), 'Asante');
    const address = within(panel).getByRole('textbox', { name: a.edit.address });
    await userEvent.clear(address);
    await userEvent.type(address, 'kofi.mensah');
    expect(panel).toHaveTextContent(a.edit.keepsWorking('kofi@northwind.example'));
    await userEvent.click(within(panel).getByRole('button', { name: a.edit.saveAndChange }));
    expect(api.changePrimaryAddress).toHaveBeenCalledWith('m-6', { username: 'kofi.mensah', domain: 'northwind.example' });
    expect(api.update).toHaveBeenCalledWith('m-6', { lastName: 'Asante' });
    expect(await screen.findByText(a.edit.savedAlias('kofi@northwind.example') + a.edit.resent('Kofi'))).toBeInTheDocument();
  });

  it('offers free addresses when the one typed is taken', async () => {
    show('m-6', { changePrimaryAddress: vi.fn(async () => Promise.reject(refused('ADDRESS_UNAVAILABLE', ['kofi.m@northwind.example']))) });
    const panel = await open();
    const address = within(panel).getByRole('textbox', { name: a.edit.address });
    await userEvent.clear(address);
    await userEvent.type(address, 'ama');
    await userEvent.click(within(panel).getByRole('button', { name: a.edit.saveAndChange }));
    expect(await within(panel).findByText(a.edit.taken('ama@northwind.example'))).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: a.edit.useSuggestion('kofi.m@northwind.example') }));
    expect(address).toHaveValue('kofi.m');
  });

  it.each([
    ['MEMBER_SELF_ACTION_FORBIDDEN', a.edit.selfAddress],
    ['MEMBER_OWNER_PROTECTED', a.edit.ownerAddress],
  ])('says why the address can’t change (%s)', async (code, text) => {
    show('m-6', { changePrimaryAddress: vi.fn(async () => Promise.reject(new ApiError({ status: 403, code, message: code }))) });
    const panel = await open();
    const address = within(panel).getByRole('textbox', { name: a.edit.address });
    await userEvent.clear(address);
    await userEvent.type(address, 'k');
    await userEvent.click(within(panel).getByRole('button', { name: a.edit.saveAndChange }));
    expect(await within(panel).findByText(text)).toBeInTheDocument();
  });

  it('saves contact and employee details, clearing what is emptied, and the Profile card shows them', async () => {
    const api = show('m-6');
    const card = await screen.findByRole('region', { name: m.profile });
    expect(card).toHaveTextContent('kofi.mensah@example.com');
    expect(card).toHaveTextContent('+234 802 555 0187');
    const panel = await open();
    await userEvent.clear(within(panel).getByRole('textbox', { name: new RegExp(a.edit.phone) }));
    await userEvent.type(within(panel).getByRole('textbox', { name: new RegExp(a.edit.department) }), 'Operations');
    await userEvent.clear(within(panel).getByRole('textbox', { name: new RegExp(a.edit.personalEmail) }));
    await userEvent.type(within(panel).getByRole('textbox', { name: new RegExp(a.edit.personalEmail) }), 'kofi@example.com');
    await userEvent.click(within(panel).getByRole('button', { name: a.save }));
    expect(api.update).toHaveBeenCalledWith('m-6', { profile: { contact: { email: 'kofi@example.com', phone: null }, employee: { department: 'Operations' } } });
    expect(api.changePrimaryAddress).not.toHaveBeenCalled();
  });
});

describe('the Aliases panel', () => {
  it('lists the aliases with the count, and the Addresses card says how many', async () => {
    show('m-6');
    expect(await screen.findByText(m.aliasLine(1))).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('region', { name: m.addresses })).getByRole('button', { name: m.manage }));
    const panel = screen.getByRole('dialog', { name: a.aliases.title('Kofi') });
    expect(panel).toHaveTextContent(a.aliases.count(1));
    expect(panel).toHaveTextContent(a.aliases.primary);
  });

  it('adds one, and removes one', async () => {
    const api = show('m-6');
    await userEvent.click(within(await screen.findByRole('region', { name: m.addresses })).getByRole('button', { name: m.manage }));
    const panel = screen.getByRole('dialog', { name: a.aliases.title('Kofi') });
    await userEvent.type(within(panel).getByRole('textbox', { name: a.aliases.add }), 'Hello{Enter}');
    expect(api.aliases.add).toHaveBeenCalledWith('m-6', { username: 'hello', domain: 'northwind.example' });
    await userEvent.click(await within(panel).findByRole('button', { name: a.aliases.remove('k.mensah@northwind.example') }));
    expect(api.aliases.remove).toHaveBeenCalledWith('m-6', 'a-k.mensah@northwind.example');
    expect(await screen.findByText(a.aliases.removed('k.mensah@northwind.example'))).toBeInTheDocument();
  });

  it.each([
    ['ADDRESS_UNAVAILABLE', a.edit.taken('sales@northwind.example')],
    ['ALIAS_LIMIT_REACHED', a.aliases.limit],
    ['DOMAIN_NOT_VERIFIED', a.edit.domainNotVerified],
  ])('says why one can’t be added (%s)', async (code, text) => {
    const add = vi.fn(async () => Promise.reject(refused(code, code === 'ADDRESS_UNAVAILABLE' ? ['sales1@northwind.example'] : undefined)));
    const api = show('m-6');
    api.aliases.add = add;
    await userEvent.click(within(await screen.findByRole('region', { name: m.addresses })).getByRole('button', { name: m.manage }));
    const panel = screen.getByRole('dialog', { name: a.aliases.title('Kofi') });
    await userEvent.type(within(panel).getByRole('textbox', { name: a.aliases.add }), 'sales');
    await userEvent.click(within(panel).getByRole('button', { name: a.aliases.addButton }));
    expect(await within(panel).findByText(text)).toBeInTheDocument();
    if (code === 'ADDRESS_UNAVAILABLE') expect(within(panel).getByRole('button', { name: a.edit.useSuggestion('sales1@northwind.example') })).toBeInTheDocument();
  });

  it('refuses an alias with characters an address can’t have, before asking', async () => {
    const api = show('m-6');
    await userEvent.click(within(await screen.findByRole('region', { name: m.addresses })).getByRole('button', { name: m.manage }));
    const panel = screen.getByRole('dialog', { name: a.aliases.title('Kofi') });
    await userEvent.type(within(panel).getByRole('textbox', { name: a.aliases.add }), 'no way{Enter}');
    expect(within(panel).getByText(a.aliases.bad)).toBeInTheDocument();
    expect(api.aliases.add).not.toHaveBeenCalled();
  });
});

describe('the Security tab', () => {
  it('shows the password’s age, the switch, 2-step and its methods, and keeps the rest off', async () => {
    const changedAt = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const api = show('m-6', { security: vi.fn(async () => securityOf({ password: { lastChangedAt: changedAt, mustChangeAtNextSignIn: false }, twoStep: { enrolled: true, methods: ['totp', 'passkey'], required: true, backupCodesRemaining: 6 } })) });
    await userEvent.click(await screen.findByRole('tab', { name: t.security }));
    expect(await screen.findByText(sec.lastChanged('3 days ago'))).toBeInTheDocument();
    const twoStep = screen.getByRole('region', { name: sec.twoStep });
    expect(twoStep).toHaveTextContent(sec.on);
    expect(twoStep).toHaveTextContent(`${sec.methods.totp} · ${sec.methods.passkey}`);
    expect(twoStep).toHaveTextContent(sec.required('Northwind Studio'));
    expect(twoStep).toHaveTextContent(sec.backupLeft(6));
    expect(screen.getByRole('button', { name: sec.getBackup })).toBeEnabled();
    expect(screen.getByRole('button', { name: sec.allow })).toBeDisabled();
    const ask = screen.getByRole('switch', { name: sec.askNew });
    expect(ask).not.toBeChecked();
    await userEvent.click(ask);
    expect(api.updateSecurity).toHaveBeenCalledWith('m-6', { requirePasswordChange: true });
    await userEvent.click(within(screen.getByRole('region', { name: sec.password })).getByRole('button', { name: sec.reset }));
    expect(screen.getByRole('dialog', { name: a.reset.title('Kofi') })).toBeInTheDocument();
  });

  it('shows 2-step off when the account isn’t the organisation’s to read methods for', async () => {
    show('m-7', { get: vi.fn(async () => ({ ...tunde, twoStep: { enrolled: false, methods: null, required: false }, security: { requirePasswordChange: true, passwordChangedAt: null } })) });
    await userEvent.click(await screen.findByRole('tab', { name: t.security }));
    expect(screen.getByRole('region', { name: sec.twoStep })).toHaveTextContent(sec.notRequired('Northwind Studio'));
    expect(screen.getByRole('switch', { name: sec.askNew })).toBeChecked();
  });
});

describe('the manager', () => {
  it('says when the manager has left', async () => {
    const managed = member({ ...kofi, _id: 'm-8', profile: { ...kofi.profile, employee: { ...kofi.profile.employee, manager: { memberId: 'm-x', isFormerMember: true, displayName: 'Ama Owusu', email: null } } } });
    show('m-8', {}, [managed]);
    expect(await screen.findByText(m.managerFormer('Ama Owusu'))).toBeInTheDocument();
  });
});

describe('the one-time password', () => {
  it('is never kept in the query client, and is gone once the dialog closes', async () => {
    const { session, wrapper, client } = testSession([kofi], { resetPassword: vi.fn(async () => ({ resetId: 'r-1', password: 'Harmattan-lagoon-47!', requireChangeAtNextSignIn: true })), aliases: { list: vi.fn(async () => pageOf([])) } });
    render(<UserPage session={session} tenantId="t-1" memberId="m-6" slot="0" organisation="Northwind Studio" crumbs={[{ label: 'Users' }]} crumbsLabel="Breadcrumb" />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: a.resetPassword }));
    expect(await screen.findByText('Harmattan-lagoon-47!')).toBeInTheDocument();
    const cached = JSON.stringify([...client.getMutationCache().getAll().map((one) => one.state), ...client.getQueryCache().getAll().map((one) => one.state.data)]);
    expect(cached).not.toContain('Harmattan-lagoon-47!');
    await userEvent.click(screen.getByRole('button', { name: a.done }));
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    expect(screen.queryByText('Harmattan-lagoon-47!')).not.toBeInTheDocument();
  });
});

describe('half a save', () => {
  it('says the address changed when the details after it are refused', async () => {
    show('m-6', { update: vi.fn(async () => Promise.reject(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' }))) });
    await userEvent.click(await screen.findByRole('button', { name: m.editName }));
    const panel = screen.getByRole('dialog', { name: a.edit.title('Kofi') });
    const address = within(panel).getByRole('textbox', { name: a.edit.address });
    await userEvent.clear(address);
    await userEvent.type(address, 'kofi.mensah');
    await userEvent.type(within(panel).getByRole('textbox', { name: new RegExp(a.edit.department) }), 'Ops');
    await userEvent.click(within(panel).getByRole('button', { name: a.edit.saveAndChange }));
    expect(await within(panel).findByText(a.edit.halfSaved('kofi.mensah@northwind.example'))).toBeInTheDocument();
  });

  it('shows a refused reset as a notice, not as the password field’s error', async () => {
    show('m-6', { resetPassword: vi.fn(async () => Promise.reject(new ApiError({ status: 403, code: 'MEMBER_NOT_MANAGED', message: 'x' }))) });
    await userEvent.click(await screen.findByRole('button', { name: a.resetPassword }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('radio', { name: new RegExp(a.reset.own) }));
    const field = within(dialog).getByLabelText(a.reset.password, { selector: 'input' });
    await userEvent.type(field, 'Lagos2026!');
    await userEvent.click(within(dialog).getByRole('button', { name: a.resetPassword }));
    expect(await within(dialog).findByText(a.failed.notManaged)).toBeInTheDocument();
    expect(field).not.toHaveAccessibleDescription(a.failed.notManaged);
  });
});
