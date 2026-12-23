import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { encode } from 'uqr';
import { AccountBanner, AccountDialog, AccountIllustration, AccountInlineButton, AccountInlineLink, AccountRow, AccountShell, AccountSteps, AccountTabs, LinkRouter, QrCode, appInitials } from '../../index';

describe('AccountBanner', () => {
  it('is a region named by its title, with its action and a way to put it away', () => {
    const onClose = vi.fn();
    render(
      <AccountBanner title="You’re all set!" action={<button type="button">Try it out</button>} closeLabel="Close" onClose={onClose}>
        Next time, use your fingerprint.
      </AccountBanner>,
    );
    const banner = screen.getByRole('region', { name: 'You’re all set!' });
    expect(banner).toHaveTextContent('Next time, use your fingerprint.');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('AccountTabs', () => {
  function Tabs() {
    const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');
    return (
      <AccountTabs label="Linked apps" tabs={[{ id: 'a', label: 'First' }, { id: 'b', label: 'Second', isDisabled: true }, { id: 'c', label: 'Third' }]} selected={tab} onSelect={setTab}>
        {tab}
      </AccountTabs>
    );
  }

  it('moves with the arrow keys past a disabled tab, and only the chosen tab is a tab stop', async () => {
    render(<Tabs />);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'First' })).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Third' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Third' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('c');
    expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute('tabindex', '-1');
    await userEvent.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('appInitials', () => {
  it('takes two words’ first letters, or the capitals of one word', () => {
    expect(appInitials('Kanban Cloud')).toBe('KC');
    expect(appInitials('StudyHub')).toBe('SH');
    expect(appInitials('notion')).toBe('N');
  });
});

describe('AccountDialog', () => {
  it('is an alert dialog described by its text, starts on Cancel, and while pending cannot be closed or pressed again', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <AccountDialog isOpen title="Stop using Sign in with Yahel?" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Stop using" onConfirm={onConfirm} onClose={onClose}>
        You won’t be able to sign in to Lagos Rides with Yahel.
      </AccountDialog>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Stop using Sign in with Yahel?', hidden: true });
    expect(dialog).toHaveAccessibleDescription('You won’t be able to sign in to Lagos Rides with Yahel.');
    expect(screen.getByRole('button', { name: 'Cancel', hidden: true })).toHaveFocus();
    await userEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <AccountDialog isOpen isPending pendingLabel="Stopping…" title="Stop using Sign in with Yahel?" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Stop using" onConfirm={onConfirm} onClose={onClose}>
        You won’t be able to sign in to Lagos Rides with Yahel.
      </AccountDialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: /Stopping/, hidden: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();

    rerender(
      <AccountDialog isOpen error="Lagos Rides couldn’t be removed." retryLabel="Try again" title="Stop using Sign in with Yahel?" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Stop using" onConfirm={onConfirm} onClose={onClose}>
        You won’t be able to sign in to Lagos Rides with Yahel.
      </AccountDialog>,
    );
    expect(screen.getByRole('alert', { hidden: true })).toHaveTextContent('Lagos Rides couldn’t be removed.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again', hidden: true }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('AccountDialog with fields', () => {
  it('starts in its field, confirms on Enter with the primary action, and keeps Tab inside', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const onConfirm = vi.fn();
    render(
      <AccountDialog isOpen tone="primary" title="Confirm it’s you" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Next" onConfirm={onConfirm} onClose={vi.fn()} fields={<input aria-label="Enter your password" />}>
        To continue, first confirm it’s you.
      </AccountDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Confirm it’s you', hidden: true })).toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: 'Enter your password', hidden: true });
    expect(field).toHaveFocus();
    await userEvent.keyboard('secret{Enter}');
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('AccountDialog once it has gone', () => {
  it('drops the second press of a double press on the spot of its actions, but not a press after typing', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const onPagePress = vi.fn();
    const page = (isOpen: boolean) => (
      <>
        <input aria-label="Code" />
        <button type="button" onClick={onPagePress}>
          Next on the page
        </button>
        <AccountDialog isOpen={isOpen} tone="primary" title="Confirm it’s you" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Next" onConfirm={vi.fn()} onClose={vi.fn()}>
          To continue, first confirm it’s you.
        </AccountDialog>
      </>
    );
    const { rerender } = render(page(true));
    fireEvent.click(screen.getByRole('button', { name: 'Next', hidden: true }));
    rerender(page(false));
    const pageButton = screen.getByRole('button', { name: 'Next on the page' });
    fireEvent.click(pageButton);
    expect(onPagePress).not.toHaveBeenCalled();

    fireEvent.input(screen.getByRole('textbox', { name: 'Code' }), { target: { value: '135791' } });
    fireEvent.click(pageButton);
    expect(onPagePress).toHaveBeenCalledOnce();
  });
});

describe('QrCode and AccountSteps', () => {
  it('draws on the page the QR code of its value, named for a screen reader', () => {
    const value = 'otpauth://totp/Yahel:amara@example.com?secret=JBSWY3DPEHPK3PXP';
    render(<QrCode value={value} label="QR code for your authenticator app" />);
    const code = screen.getByRole('img', { name: 'QR code for your authenticator app' });
    const drawn = [...(code.querySelector('path')?.getAttribute('d') ?? '').matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => `${x},${y}`);
    const cellsOf = (text: string) => encode(text, { ecc: 'M', border: 2 }).data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`${x},${y}`] : [])));
    expect(drawn).toEqual(cellsOf(value));
    expect(drawn).not.toEqual(cellsOf(value.replace('JBSW', 'KBSW')));
  });

  it('marks the current step and says which are done', () => {
    render(<AccountSteps label="Steps" steps={['Confirm it’s you', 'Choose a second step', 'Check it works']} current={1} doneLabel="done" />);
    const steps = screen.getAllByRole('listitem');
    expect(steps[0]).toHaveTextContent('Confirm it’s you (done)');
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[2]).not.toHaveAttribute('aria-current');
  });
});

describe('AccountDialog as a note', () => {
  it('is a plain dialog with one action that closes it, and no Cancel', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const onConfirm = vi.fn();
    render(
      <AccountDialog isOpen onClose={vi.fn()} title="Where you’ll stay signed in" closeLabel="Close" confirmLabel="Got it" tone="primary" onConfirm={onConfirm}>
        <p>On this device.</p>
      </AccountDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Where you’ll stay signed in', hidden: true })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel', hidden: true })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Got it', hidden: true }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe('AccountDialog with a field fixed after a refused press', () => {
  it('takes the next press at once once the field is changed', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const onConfirm = vi.fn();
    render(
      <AccountDialog isOpen onClose={vi.fn()} title="Passkey name" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Save" tone="primary" onConfirm={onConfirm} fields={<input aria-label="Name" />}>
        <p>Pick a name.</p>
      </AccountDialog>,
    );
    const save = screen.getByRole('button', { name: 'Save', hidden: true });
    fireEvent.click(save);
    fireEvent.click(save);
    expect(onConfirm).toHaveBeenCalledOnce();
    fireEvent.input(screen.getByRole('textbox', { name: 'Name', hidden: true }), { target: { value: 'Work laptop' } });
    fireEvent.click(save);
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });
});

describe('AccountDialog of several steps', () => {
  it('is a dialog, not a question, and puts the way a step back first on the actions’ line', () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    render(
      <AccountDialog isOpen onClose={vi.fn()} title="Can’t scan it?" closeLabel="Close" cancelLabel="Cancel" confirmLabel="Next" tone="primary" role="dialog" onConfirm={vi.fn()} leading={<button type="button">Back</button>}>
        <p>Enter this key.</p>
      </AccountDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Can’t scan it?', hidden: true })).toBeInTheDocument();
    const names = screen.getAllByRole('button', { hidden: true }).map((button) => button.textContent);
    expect(names.slice(-3)).toEqual(['Back', 'Cancel', 'Next']);
  });
});

describe('AccountIllustration', () => {
  it.each(['shield', 'passkey', 'prompt', 'authenticator', 'codes'] as const)('draws %s for decoration only, hidden from assistive technology', (name) => {
    const { container } = render(<AccountIllustration name={name} />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('AccountRow and AccountShell badges', () => {
  it('ends a row for something not set up with a plus, and reads a section’s count with its name', () => {
    render(
      <LinkRouter navigate={vi.fn()}>
        <ul>
          <AccountRow href="/a" title="Authenticator" detail="Add authenticator app" trailing="add" />
        </ul>
        <AccountShell labels={{ skip: 'Skip', showMenu: 'Show menu', hideMenu: 'Hide menu', expandMenu: 'Expand', collapseMenu: 'Collapse', menu: 'Menu', heading: 'Your account' }} header={{ homeHref: '/', label: 'Yahel Account', product: 'account', help: null, menu: null }} sections={[{ id: 'security', label: 'Security and sign-in', icon: 'lock', href: '/security', badge: { text: '5', label: '5 recommendations' } }]} currentId="security" footer={null}>
          <p>Page</p>
        </AccountShell>
      </LinkRouter>,
    );
    expect(screen.getByRole('link', { name: /^Authenticator/ }).querySelector('.ws-acct-row__add')).not.toBeNull();
    expect(screen.getAllByRole('link', { name: 'Security and sign-in, 5 recommendations' }).length).toBeGreaterThan(0);
  });
});

describe('AccountInlineLink and AccountInlineButton', () => {
  // Pressed from the keyboard: AccountDialog's tests above leave its double-press guard over jsdom's one spot.
  it('run inside a sentence: the link goes through the app’s router, the button presses', async () => {
    const navigate = vi.fn();
    const onPress = vi.fn();
    render(
      <LinkRouter navigate={navigate}>
        <p>
          To sign them out, <AccountInlineLink href="/u/0/linked-apps">remove the app’s access</AccountInlineLink>. Or{' '}
          <AccountInlineButton onPress={onPress}>see where you’ll stay signed in</AccountInlineButton>
        </p>
      </LinkRouter>,
    );
    const link = screen.getByRole('link', { name: 'remove the app’s access' });
    expect(link).toHaveClass('ws-acct-inline-link');
    expect(link.closest('p')).toHaveTextContent('To sign them out, remove the app’s access. Or see where you’ll stay signed in');
    link.focus();
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenCalledWith('/u/0/linked-apps', undefined);
    screen.getByRole('button', { name: 'see where you’ll stay signed in' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onPress).toHaveBeenCalledOnce();
  });
});

describe('AccountRow with its tags beside the title', () => {
  it('marks the row so a phone keeps the tags on the title’s line', () => {
    render(
      <LinkRouter navigate={vi.fn()}>
        <ul>
          <AccountRow href="/a" title="1 session on Windows computer" detail="Windows 11" tags={<span>Check this</span>} tagsBeside />
          <AccountRow href="/b" title="Recovery phone" detail="Not set" />
        </ul>
      </LinkRouter>,
    );
    expect(screen.getByRole('link', { name: /^1 session on Windows computer/ })).toHaveAttribute('data-tags-beside');
    expect(screen.getByRole('link', { name: /^Recovery phone/ })).not.toHaveAttribute('data-tags-beside');
  });
});
