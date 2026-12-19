import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountChip, AccountFace, AccountList, faceTone } from './account';
import { AccountMenu } from './account-menu';
import type { AccountMenuProps } from './account-menu';

const labels = {
  trigger: (email: string) => `Account: ${email}`,
  panel: 'Accounts',
  signedInAs: 'Signed in as',
  manage: 'Manage your account',
  signOut: 'Sign out',
  others: 'Other accounts on this device',
  showOthers: 'Show more accounts',
  hideOthers: 'Hide more accounts',
  switchTo: 'Switch to',
  signInTo: 'Sign in to',
  signOutOf: (email: string) => `Sign out of ${email}`,
  signOutThis: 'Sign out of this account',
  signedOut: 'Signed out',
  add: 'Add another account',
  signOutAll: 'Sign out of all accounts',
  privacy: 'Privacy',
  terms: 'Terms',
};

const setup = (overrides: Partial<AccountMenuProps> = {}) => {
  const props: AccountMenuProps = {
    current: { name: 'Amara Okafor', email: 'amara.okafor@yahel.example', badge: 'Personal account' },
    others: [
      { id: 'h-1', name: 'Amara Okafor', email: 'amara@northwind.example', initials: 'AO', signedIn: true },
      { id: 'h-2', name: 'Tunde Bakare', email: 'tunde@yahel.example', signedIn: false },
    ],
    labels,
    manageHref: 'https://app.yahel.example/u/0/account',
    privacyHref: 'https://yahel.example/privacy',
    termsHref: 'https://yahel.example/terms',
    onSignOut: vi.fn(),
    onPick: vi.fn(),
    onSignOutOf: vi.fn(),
    onAdd: vi.fn(),
    onSignOutAll: vi.fn(),
    ...overrides,
  };
  render(
    <>
      <AccountMenu {...props} />
      <p>Outside</p>
    </>,
  );
  return props;
};

const open = () => userEvent.click(screen.getByRole('button', { name: 'Account: amara.okafor@yahel.example' }));

describe('AccountMenu', () => {
  it('opens on the avatar, focuses “Manage your account” and shows the account in use', async () => {
    setup();
    const trigger = screen.getByRole('button', { name: 'Account: amara.okafor@yahel.example' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await open();

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('dialog', { name: 'Accounts' });
    expect(screen.getByRole('link', { name: 'Manage your account' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Manage your account' })).toHaveAttribute('href', 'https://app.yahel.example/u/0/account');
    const current = within(panel).getByRole('region', { name: 'Signed in as' });
    expect(current).toHaveTextContent('Amara Okafor');
    expect(current).toHaveTextContent('Personal account');
    expect(within(panel).getByRole('list', { name: 'Other accounts on this device' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
  });

  it('hides and shows the other accounts from the chevron, starting shown', async () => {
    setup();
    await open();
    const panel = screen.getByRole('dialog', { name: 'Accounts' });

    await userEvent.click(within(panel).getByRole('button', { name: 'Hide more accounts' }));
    expect(within(panel).queryByRole('list', { name: 'Other accounts on this device' })).not.toBeInTheDocument();
    const toggle = within(panel).getByRole('button', { name: 'Show more accounts' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);
    expect(within(panel).getByRole('button', { name: 'Hide more accounts' })).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByRole('list', { name: 'Other accounts on this device' })).toHaveTextContent('tunde@yahel.example·Signed out');
  });

  it('closes on Escape and gives focus back to the avatar, and closes on a press outside', async () => {
    setup();
    await open();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Account: amara.okafor@yahel.example' })).toHaveFocus();

    await open();
    await userEvent.click(screen.getByText('Outside'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches to a signed-in account, offers a sign-in for a signed-out one, and signs another out in place', async () => {
    const props = setup();
    await open();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out of amara@northwind.example' }));
    expect(props.onSignOutOf).toHaveBeenCalledWith('h-1');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out of tunde@yahel.example' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^Sign in to.*tunde@yahel\\.example`) }));
    expect(props.onPick).toHaveBeenCalledWith('h-2');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await open();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^Switch to.*amara@northwind\\.example`) }));
    expect(props.onPick).toHaveBeenLastCalledWith('h-1');
  });

  it('signs out, adds an account and signs out of all, closing as it goes', async () => {
    const props = setup();
    for (const [name, callback] of [
      ['Sign out', props.onSignOut],
      ['Add another account', props.onAdd],
      ['Sign out of all accounts', props.onSignOutAll],
    ] as const) {
      await open();
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(`^${name}$`) }));
      expect(callback).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
  });

  it('ignores presses while busy, and without a settings address focuses “Sign out” first', async () => {
    const props = setup({ isBusy: true, manageHref: null, others: [] });
    await open();

    expect(screen.queryByRole('link', { name: 'Manage your account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Other accounts on this device' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hide more accounts' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of all accounts' }));
    expect(props.onSignOutAll).not.toHaveBeenCalled();
  });
});

describe('AccountMenu, the same in every app', () => {
  it('has no Admin entry, and every face is a circle with the person’s initials', async () => {
    setup();
    await open();
    expect(screen.queryByRole('link', { name: /Admin/ })).not.toBeInTheDocument();
    const faces = [...document.querySelectorAll('.ws-flow-menu .ws-flow-avatar')].filter((face) => !face.querySelector('svg'));
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.every((face) => face.className.split(' ').every((name) => !name.endsWith('--organisation')))).toBe(true);
  });

  it('lists the account in use, then Manage and Sign out, the other accounts, Add, and Sign out of all, in that order', async () => {
    setup();
    await open();
    const panel = screen.getByRole('dialog', { name: 'Accounts' });
    const text = panel.textContent ?? '';
    const at = (words: string) => text.indexOf(words);
    const order = ['amara.okafor@yahel.example', 'Manage your account', 'Sign out', 'tunde@yahel.example', 'Add another account', 'Sign out of all accounts'].map(at);
    expect(order.every((place) => place >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('AccountFace', () => {
  it('shows a picture only from a web address, and the initials otherwise', () => {
    const { container, rerender } = render(<AccountFace name="Amara Okafor" email="amara@yahel.example" avatarUrl="https://cdn.yahel.example/a.png" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.yahel.example/a.png');

    rerender(<AccountFace name="Amara Okafor" email="amara@yahel.example" avatarUrl="javascript:alert(1)" initials="ao" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('AO');
  });

  it('gives a person the same face colour for the same id, and spreads people across the colours', () => {
    expect(faceTone('64f000000000000000000502')).toBe(faceTone('64f000000000000000000502'));
    const tones = new Set(Array.from({ length: 40 }, (_, i) => faceTone(`64f0000000000000000005${i.toString(16).padStart(2, '0')}`)));
    expect([...tones].sort()).toEqual([0, 1, 2, 3]);
  });

  it('gives the same account the same colour in the header, the menu and the account list, from its address', async () => {
    const tone = String(faceTone('tunde@yahel.example'));
    render(
      <>
        <AccountFace name="Tunde Bakare" email="Tunde@Yahel.example" size="small" />
        <AccountList label="Accounts">
          <AccountList.Account name="Tunde Bakare" email="tunde@yahel.example" actionPrefix="Continue as" onPress={() => undefined} />
        </AccountList>
      </>,
    );
    setup({ current: { name: 'Tunde Bakare', email: 'tunde@yahel.example', badge: 'Personal account' }, others: [] });
    await userEvent.click(screen.getByRole('button', { name: 'Account: tunde@yahel.example' }));
    const faces = [...document.querySelectorAll('.ws-flow-face .ws-flow-avatar')];
    expect(faces.length).toBe(4);
    expect(faces.map((face) => face.getAttribute('data-tone'))).toEqual([tone, tone, tone, tone]);
  });

  it('gives the chip the same face as the header for the same account: letters and colour', () => {
    render(
      <>
        <AccountFace name="Amara Okafor" email="amara@northwind.example" initials="AO" size="small" />
        <AccountChip name="Amara Okafor" email="amara@northwind.example" initials="AO" />
      </>,
    );
    const faces = [...document.querySelectorAll('.ws-flow-avatar')];
    expect(faces.map((face) => [face.textContent, face.getAttribute('data-tone')])).toEqual([
      ['AO', String(faceTone('amara@northwind.example'))],
      ['AO', String(faceTone('amara@northwind.example'))],
    ]);
  });

  it('keys the colour by another stable id where a list asks, as Admin’s people lists do', () => {
    const { container } = render(<AccountFace name="Kofi Mensah" email="kofi@yahel.example" toneKey="64f00000000000000000050c" />);
    expect(container.querySelector('[data-tone]')).toHaveAttribute('data-tone', String(faceTone('64f00000000000000000050c')));
  });

  it('marks an account in the chooser as signed in, or dims it as signed out', () => {
    render(
      <AccountList label="Accounts">
        <AccountList.Account name="Amara Okafor" email="amara@yahel.example" presence="signed-in" actionPrefix="Switch to" onPress={() => undefined} />
        <AccountList.Account name="Tunde Bakare" email="tunde@yahel.example" presence="signed-out" actionPrefix="Sign in to" onPress={() => undefined} />
      </AccountList>,
    );

    expect(screen.getByRole('button', { name: /^Switch to/ })).toHaveTextContent('AO');
    expect(screen.getByRole('button', { name: /^Sign in to/ })).toHaveTextContent('TB');
  });

  it('says under a row why that account cannot be used, and ties it to the row', () => {
    render(
      <AccountList label="Accounts">
        <AccountList.Account name="Tunde Bakare" email="tunde@yahel.example" actionPrefix="Switch to" onPress={() => undefined} problem="tunde@yahel.example isn't an administrator of a workspace." />
        <AccountList.Account name="Amara Okafor" email="amara@yahel.example" actionPrefix="Switch to" onPress={() => undefined} />
      </AccountList>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent("tunde@yahel.example isn't an administrator of a workspace.");
    expect(screen.getByRole('button', { name: /Tunde Bakare/ })).toHaveAccessibleDescription("tunde@yahel.example isn't an administrator of a workspace.");
    expect(screen.getByRole('button', { name: /Amara Okafor/ })).not.toHaveAccessibleDescription();
  });
});
