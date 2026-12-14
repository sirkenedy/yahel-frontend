import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@yahel/api-client';
import type { MemberDevice, MemberPasskey, Page, WorkspaceMember } from '@yahel/api-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissToast, useToast } from '../../toast';
import { actionMessages as a, securityMessages as sec } from './messages';
import { blankProfile, member, owner, pageOf, securityOf, testSession } from './test-session';
import { UserPage } from './user-page';

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

function Toast() {
  const toast = useToast();
  return toast ? <p role="status">{toast.text}</p> : null;
}

const kofi = member({
  _id: 'm-6',
  globalIdentityId: 'g-6',
  person: { displayName: 'Kofi Mensah', firstName: 'Kofi', lastName: 'Mensah', email: 'kofi@northwind.example', photoUrl: null, accountType: 'managed' },
  profile: blankProfile,
  twoStep: { enrolled: true, methods: ['totp', 'passkey'], required: false },
});
const otherOwner = member({ ...kofi, _id: 'm-10', globalIdentityId: 'g-10', role: 'OWNER' });
const guestAccount = member({ ...kofi, _id: 'm-11', globalIdentityId: 'g-11', type: 'guest', role: 'GUEST', person: { displayName: 'Ife Balogun', firstName: 'Ife', lastName: 'Balogun', email: 'ife.balogun_studio.example@northwind.example.guest.yahel.example', photoUrl: null, accountType: 'guest' } });

const iphone: MemberPasskey = { _id: 'pk-1', deviceName: 'Passkey on iPhone', createdAt: '2026-10-12T10:00:00Z', lastUsedAt: null };
const yubikey: MemberPasskey = { _id: 'pk-2', deviceName: 'YubiKey 5', createdAt: '2026-11-03T10:00:00Z', lastUsedAt: null };
const mac: MemberDevice = { _id: 'dv-1', name: 'Chrome on Mac', os: 'macOS', lastSeenAt: new Date().toISOString(), location: { city: 'Lagos', country: 'NG' }, signedIn: true };
const ipad: MemberDevice = { _id: 'dv-2', name: 'Safari on iPad', os: 'iPadOS', lastSeenAt: null, location: { city: null, country: 'NG' }, signedIn: false };
const kofiSecurity = securityOf({
  password: { lastChangedAt: null, mustChangeAtNextSignIn: false },
  twoStep: { enrolled: true, methods: ['totp', 'passkey'], required: false, backupCodesRemaining: 8 },
  recovery: { email: 'kofi.mensah@example.com', phone: '+234 802 555 0187', phoneVerified: true },
  counts: { passkeys: 2, devices: 2 },
});
const list = <T,>(items: T[]) => pageOf(items as unknown as WorkspaceMember[]) as unknown as Page<T>;
const refused = (status: number, code: string) => new ApiError({ status, code, message: code });

const show = (id: string, overrides: Record<string, unknown> = {}) => {
  const all = {
    security: vi.fn(async () => kofiSecurity),
    passkeys: vi.fn(async () => list([iphone, yubikey])),
    devices: vi.fn(async () => list([mac, ipad])),
    removePasskey: vi.fn(async () => null),
    backupCodes: vi.fn(async () => ({ codes: ['3f9a1c0b7e', 'a02d5e8c41'] })),
    updateRecovery: vi.fn(async () => ({ email: null, phone: null, phoneVerified: false })),
    aliases: { list: vi.fn(async () => pageOf([])) },
    ...overrides,
  };
  const harness = testSession([owner, kofi, otherOwner, guestAccount], all);
  render(
    <>
      <UserPage session={harness.session} tenantId="t-1" memberId={id} slot="0" organisation="Northwind Studio" crumbs={[{ label: 'Users' }]} crumbsLabel="Breadcrumb" tab="security" />
      <Toast />
    </>,
    { wrapper: harness.wrapper },
  );
  return { api: harness.api.tenants.members as typeof harness.api.tenants.members & typeof all, domains: harness.api.tenants.domains, client: harness.client };
};
const card = (name: string) => screen.getByRole('region', { name });

beforeEach(() => dismissToast());

describe('the Security tab’s data', () => {
  it('says it is loading until the security details come', async () => {
    show('m-6', { security: vi.fn(() => new Promise(() => undefined)) });
    expect(await screen.findByRole('region', { name: sec.keys })).toHaveTextContent(sec.loading);
    expect(screen.getByRole('button', { name: sec.getBackup })).toHaveAccessibleDescription(sec.loading);
  });

  it('lists the keys and devices, the recovery details and the codes left', async () => {
    show('m-6');
    const keys = await screen.findByRole('region', { name: sec.keys });
    expect(await within(keys).findByText('Passkey on iPhone')).toBeInTheDocument();
    expect(keys).toHaveTextContent(sec.keyCount(2));
    expect(within(keys).getByRole('button', { name: sec.removeKey('YubiKey 5') })).toBeEnabled();
    const devices = card(sec.devices);
    expect(await within(devices).findByText('Chrome on Mac')).toBeInTheDocument();
    expect(devices).toHaveTextContent(sec.deviceCount(2));
    expect(devices).toHaveTextContent('Lagos · Active now');
    expect(devices).toHaveTextContent(/Nigeria · Signed out/);
    expect(card(sec.recovery)).toHaveTextContent('kofi.mensah@example.com');
    expect(card(sec.recovery)).toHaveTextContent('+234 802 555 0187');
    expect(card(sec.recovery)).not.toHaveTextContent(sec.unconfirmed);
    expect(card(sec.twoStep)).toHaveTextContent(sec.backupLeft(8));
    expect(card(sec.password)).toHaveTextContent(sec.neverChanged);
  });

  it('says plainly when there are no keys, no devices and no recovery details, and an unconfirmed phone', async () => {
    show('m-6', { security: vi.fn(async () => securityOf({ recovery: { email: null, phone: '+233 20 123 4567', phoneVerified: false } })), passkeys: vi.fn(async () => list([])), devices: vi.fn(async () => list([])) });
    expect(await screen.findByText(sec.unconfirmed)).toBeInTheDocument();
    expect(card(sec.keys)).toHaveTextContent(sec.noKeys);
    expect(card(sec.devices)).toHaveTextContent(sec.noDevices);
    expect(card(sec.recovery)).toHaveTextContent(sec.notAdded);
  });

  it('says when the details could not be loaded, keeps changes off, and tries again', async () => {
    const security = vi.fn().mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR')).mockResolvedValue(kofiSecurity);
    show('m-6', { security });
    expect(await screen.findByRole('alert')).toHaveTextContent(sec.failed);
    expect(screen.getByRole('button', { name: sec.editRecovery })).toHaveAccessibleDescription(sec.failed);
    await userEvent.click(screen.getByRole('button', { name: sec.tryAgain }));
    expect(await screen.findByText('kofi.mensah@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('manages a guest account like a member: its keys, recovery details and codes load and can be changed', async () => {
    const { api } = show('m-11');
    const keys = await screen.findByRole('region', { name: sec.keys });
    expect(await within(keys).findByText('Passkey on iPhone')).toBeInTheDocument();
    expect(api.security).toHaveBeenCalledWith('m-11');
    expect(within(keys).getByRole('button', { name: sec.removeKey('YubiKey 5') })).toBeEnabled();
    expect(screen.getByRole('button', { name: sec.editRecovery })).toBeEnabled();
    expect(screen.getByRole('button', { name: sec.getBackup })).toBeEnabled();
    expect(screen.queryByText(sec.notManaged('Ife'))).not.toBeInTheDocument();
  });

  it('treats MEMBER_NOT_MANAGED from the server as an account its owner manages', async () => {
    show('m-6', { security: vi.fn(async () => Promise.reject(refused(403, 'MEMBER_NOT_MANAGED'))), passkeys: vi.fn(async () => Promise.reject(refused(403, 'MEMBER_NOT_MANAGED'))) });
    expect((await screen.findAllByText(sec.notManaged('Kofi')))[0]).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: sec.editRecovery })).toBeDisabled();
  });

  it('shows more keys when there is another page', async () => {
    const passkeys = vi.fn(async (_: string, query: { page: number }) => (query.page === 1 ? { items: [iphone], meta: { page: 1, limit: 20, total: 2, totalPages: 2, nextPage: 2, previousPage: null } } : { items: [yubikey], meta: { page: 2, limit: 20, total: 2, totalPages: 2, nextPage: null, previousPage: 1 } }));
    show('m-6', { passkeys });
    await userEvent.click(await within(await screen.findByRole('region', { name: sec.keys })).findByRole('button', { name: sec.showMore }));
    expect(await screen.findByText('YubiKey 5')).toBeInTheDocument();
    expect(passkeys).toHaveBeenLastCalledWith('m-6', { page: 2, limit: 20 });
  });
});

describe('who can be changed', () => {
  it('keeps every change off for your own account, with the reason read out, and still shows the details', async () => {
    show('m-me');
    expect(await screen.findByText('kofi.mensah@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: sec.getBackup })).toHaveAccessibleDescription(a.whyNot.you);
    expect(screen.getByRole('button', { name: sec.editRecovery })).toHaveAccessibleDescription(a.whyNot.you);
    expect(await screen.findByRole('button', { name: sec.removeKey('YubiKey 5') })).toHaveAccessibleDescription(a.whyNot.you);
  });

  it('keeps every change off for the owner, with the reason read out', async () => {
    show('m-10');
    expect(await screen.findByRole('button', { name: sec.removeKey('Passkey on iPhone') })).toBeDisabled();
    expect(screen.getByRole('button', { name: sec.removeKey('Passkey on iPhone') })).toHaveAccessibleDescription(a.whyNot.owner);
    expect(screen.getByRole('button', { name: sec.getBackup })).toHaveAccessibleDescription(a.whyNot.owner);
  });

  it('keeps backup codes off without an authenticator app, and says why', async () => {
    show('m-6', { security: vi.fn(async () => securityOf({ twoStep: { enrolled: true, methods: ['passkey'], required: false, backupCodesRemaining: 0 } })) });
    const button = await screen.findByRole('button', { name: sec.getBackup });
    await vi.waitFor(() => expect(button).toHaveAccessibleDescription(sec.backupNeedsApp('Kofi')));
    expect(button).toBeDisabled();
  });
});

describe('removing a passkey', () => {
  it('asks first, then removes it by its id and refreshes the tab and the people', async () => {
    const { api } = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: sec.removeKey('YubiKey 5') }));
    const dialog = screen.getByRole('alertdialog', { name: sec.removeTitle('YubiKey 5') });
    expect(dialog).toHaveTextContent(sec.removeBody('Kofi'));
    expect(dialog).not.toHaveTextContent(sec.removeLast('Kofi'));
    expect(api.removePasskey).not.toHaveBeenCalled();
    const before = api.security.mock.calls.length;
    await userEvent.click(within(dialog).getByRole('button', { name: sec.remove }));
    expect(api.removePasskey).toHaveBeenCalledWith('m-6', 'pk-2');
    expect(await screen.findByRole('status')).toHaveTextContent(sec.removed('YubiKey 5'));
    expect(api.security.mock.calls.length).toBeGreaterThan(before);
    expect(api.list).toHaveBeenCalled();
  });

  it('sends one request for a double press', async () => {
    const { api } = show('m-6', { removePasskey: vi.fn(() => new Promise(() => undefined)) });
    await userEvent.click(await screen.findByRole('button', { name: sec.removeKey('YubiKey 5') }));
    await userEvent.dblClick(within(screen.getByRole('alertdialog')).getByRole('button', { name: sec.remove }));
    expect(api.removePasskey).toHaveBeenCalledTimes(1);
  });

  it('warns that 2-step turns off when it is their only method', async () => {
    show('m-6', { security: vi.fn(async () => securityOf({ twoStep: { enrolled: true, methods: ['passkey'], required: false, backupCodesRemaining: 0 }, counts: { passkeys: 1, devices: 0 } })), passkeys: vi.fn(async () => list([iphone])) });
    await userEvent.click(await screen.findByRole('button', { name: sec.removeKey('Passkey on iPhone') }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(sec.removeLast('Kofi'));
  });

  it.each([
    ['PASSKEY_NOT_FOUND', 404, sec.keyGone],
    ['MEMBER_SELF_ACTION_FORBIDDEN', 403, a.failed.you],
    ['MEMBER_OWNER_PROTECTED', 403, a.failed.owner],
    ['MEMBER_NOT_MANAGED', 403, a.failed.notManaged],
    ['MFA_REQUIRED', 403, a.failed.secondStep],
  ])('says what %s means', async (code, status, words) => {
    show('m-6', { removePasskey: vi.fn(async () => Promise.reject(refused(status, code))) });
    await userEvent.click(await screen.findByRole('button', { name: sec.removeKey('YubiKey 5') }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: sec.remove }));
    expect(await screen.findByRole('status')).toHaveTextContent(words);
  });
});

describe('backup codes', () => {
  it('are made as the dialog opens, shown once, never cached, copied, and forgotten on Done', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { api, client } = show('m-6');
    await userEvent.click(await screen.findByRole('button', { name: sec.getBackup }));
    const confirm = screen.getByRole('alertdialog', { name: sec.confirmCodesTitle('Kofi') });
    expect(confirm).toHaveTextContent(sec.confirmCodesBody('Kofi', 8));
    expect(api.backupCodes).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole('button', { name: sec.newCodes }));
    const dialog = await screen.findByRole('dialog', { name: sec.codesTitle('Kofi') });
    const codes = await within(dialog).findByRole('list', { name: sec.codesLabel });
    expect(within(codes).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['3f9a1c0b7e', 'a02d5e8c41']);
    expect(dialog).toHaveTextContent(sec.codesNote);
    expect(api.backupCodes).toHaveBeenCalledTimes(1);
    const cached = JSON.stringify([...client.getMutationCache().getAll().map((one) => one.state), ...client.getQueryCache().getAll().map((one) => one.state.data)]);
    expect(cached).not.toContain('3f9a1c0b7e');
    await userEvent.click(within(dialog).getByRole('button', { name: sec.copyAll }));
    expect(writeText).toHaveBeenCalledWith('3f9a1c0b7e\na02d5e8c41');
    expect(within(dialog).getByRole('button', { name: sec.copied })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: sec.newCodes }));
    const again = screen.getByRole('alertdialog', { name: sec.confirmCodesTitle('Kofi') });
    expect(again).toHaveTextContent(sec.confirmCodesBody('Kofi', 2));
    await userEvent.click(within(again).getByRole('button', { name: sec.cancel }));
    expect(api.backupCodes).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('3f9a1c0b7e')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: sec.newCodes }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: sec.newCodes }));
    await vi.waitFor(() => expect(api.backupCodes).toHaveBeenCalledTimes(2));
    await userEvent.click(await screen.findByRole('button', { name: sec.done }));
    expect(screen.queryByText('3f9a1c0b7e')).not.toBeInTheDocument();
  });

  it('are made at once when none are left, as there are none to cancel', async () => {
    const { api } = show('m-6', { security: vi.fn(async () => ({ ...kofiSecurity, twoStep: { ...kofiSecurity.twoStep, backupCodesRemaining: 0 } })) });
    await userEvent.click(await screen.findByRole('button', { name: sec.getBackup }));
    expect(await screen.findByRole('list', { name: sec.codesLabel })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.backupCodes).toHaveBeenCalledTimes(1);
  });

  it('say when the authenticator app was turned off meanwhile, and can be asked for again', async () => {
    const { api } = show('m-6', { security: vi.fn(async () => ({ ...kofiSecurity, twoStep: { ...kofiSecurity.twoStep, backupCodesRemaining: 0 } })), backupCodes: vi.fn(async () => Promise.reject(refused(409, 'TWO_STEP_NOT_ENROLLED'))) });
    await userEvent.click(await screen.findByRole('button', { name: sec.getBackup }));
    expect(await screen.findByText(sec.noApp('Kofi'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: sec.copyAll })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: sec.newCodes }));
    await vi.waitFor(() => expect(api.backupCodes).toHaveBeenCalledTimes(2));
  });
});

describe('recovery details', () => {
  const open = async () => {
    await userEvent.click(await screen.findByRole('button', { name: sec.editRecovery }));
    return screen.getByRole('dialog', { name: sec.recoveryTitle('Kofi') });
  };

  it('sends only what changed, and an emptied field as null', async () => {
    const { api } = show('m-6');
    await screen.findByText('kofi.mensah@example.com');
    const panel = await open();
    const email = within(panel).getByRole('textbox', { name: sec.recoveryEmail });
    expect(email).toHaveValue('kofi.mensah@example.com');
    await userEvent.clear(within(panel).getByRole('textbox', { name: sec.recoveryPhone }));
    await userEvent.click(within(panel).getByRole('button', { name: sec.save }));
    expect(api.updateRecovery).toHaveBeenCalledWith('m-6', { phone: null });
    expect(await screen.findByRole('status')).toHaveTextContent(sec.recoverySaved('Kofi'));
  });

  it('refuses an address at the organisation’s own domain before asking the server', async () => {
    const { api, domains } = show('m-6');
    await screen.findByText('kofi.mensah@example.com');
    const panel = await open();
    const email = within(panel).getByRole('textbox', { name: sec.recoveryEmail });
    await userEvent.clear(email);
    await userEvent.type(email, 'kofi@northwind.example');
    expect(domains.list).not.toHaveBeenCalled();
    await userEvent.click(within(panel).getByRole('button', { name: sec.save }));
    await vi.waitFor(() => expect(email).toHaveAccessibleDescription(expect.stringContaining(sec.emailInside('Northwind Studio'))));
    expect(email).toHaveAccessibleDescription(expect.stringContaining(sec.emailInside('Northwind Studio')));
    expect(api.updateRecovery).not.toHaveBeenCalled();
  });

  it('refuses a malformed email and phone beside each field', async () => {
    const { api } = show('m-6');
    await screen.findByText('kofi.mensah@example.com');
    const panel = await open();
    const email = within(panel).getByRole('textbox', { name: sec.recoveryEmail });
    await userEvent.clear(email);
    await userEvent.type(email, 'not an address');
    const phone = within(panel).getByRole('textbox', { name: sec.recoveryPhone });
    await userEvent.clear(phone);
    await userEvent.type(phone, 'call me');
    await userEvent.click(within(panel).getByRole('button', { name: sec.save }));
    await vi.waitFor(() => expect(email).toHaveAccessibleDescription(expect.stringContaining(sec.emailInvalid)));
    expect(phone).toHaveAccessibleDescription(expect.stringContaining(sec.phoneInvalid));
    expect(email).toHaveFocus();
    expect(api.updateRecovery).not.toHaveBeenCalled();
  });

  it.each([
    ['VALIDATION_ERROR', 422, sec.recoveryRefused('Northwind Studio')],
    ['MEMBER_SELF_ACTION_FORBIDDEN', 403, a.failed.you],
    ['MEMBER_OWNER_PROTECTED', 403, a.failed.owner],
    ['MEMBER_NOT_MANAGED', 403, a.failed.notManaged],
  ])('keeps the panel open and says what %s means', async (code, status, words) => {
    show('m-6', { updateRecovery: vi.fn(async () => Promise.reject(refused(status, code))) });
    await screen.findByText('kofi.mensah@example.com');
    const panel = await open();
    await userEvent.type(within(panel).getByRole('textbox', { name: sec.recoveryEmail }), 'x');
    await userEvent.click(within(panel).getByRole('button', { name: sec.save }));
    expect(await within(panel).findByText(words)).toBeInTheDocument();
  });

  it('closes without a request when nothing changed', async () => {
    const { api } = show('m-6');
    await screen.findByText('kofi.mensah@example.com');
    const panel = await open();
    await userEvent.click(within(panel).getByRole('button', { name: sec.save }));
    expect(api.updateRecovery).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
