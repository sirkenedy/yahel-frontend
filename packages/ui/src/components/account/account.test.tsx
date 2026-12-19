import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccountDialog, AccountTabs, appInitials } from '../../index';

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
