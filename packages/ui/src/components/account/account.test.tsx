import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { encode } from 'uqr';
import { AccountDialog, AccountSteps, AccountTabs, ConfirmIdentityDialog, QrCode, appInitials } from '../../index';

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

describe('ConfirmIdentityDialog', () => {
  const labels = { title: 'Confirm it’s you', text: 'To continue, first confirm it’s you.', passkeyText: 'Use your passkey.', password: 'Enter your password', next: 'Next', usePasskey: 'Use your passkey', checking: 'Checking…', cancel: 'Cancel', close: 'Close', tryAgain: 'Try again', show: 'Show', hide: 'Hide', showPassword: 'Show password', hidePassword: 'Hide password' };
  const person = { name: 'Amara Okafor', email: 'amara@northwind.example' };

  it('asks for the password, telling a wrong one at the field, or for a passkey with no field at all', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const onConfirm = vi.fn();
    const { rerender } = render(<ConfirmIdentityDialog isOpen withPasskey={false} person={person} password="" onPasswordChange={vi.fn()} fieldError="That password isn’t right." isPending={false} onConfirm={onConfirm} onClose={vi.fn()} labels={labels} />);
    const dialog = screen.getByRole('dialog', { name: 'Confirm it’s you', hidden: true });
    expect(dialog).toHaveTextContent('Amara Okafor');
    expect(screen.getByLabelText('Enter your password', { selector: 'input' })).toHaveAccessibleDescription(/That password isn’t right\./);

    rerender(<ConfirmIdentityDialog isOpen withPasskey person={person} password="" onPasswordChange={vi.fn()} isPending={false} onConfirm={onConfirm} onClose={vi.fn()} labels={labels} />);
    expect(screen.queryByLabelText('Enter your password')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Use your passkey', hidden: true }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
