import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccountCardSection, AccountCodeDialog, AccountIconButton, AccountItem } from '../../index';

describe('AccountItem with a note and icon buttons', () => {
  it('says the note under the detail, and each icon button by its own name', async () => {
    const remove = vi.fn();
    render(
      <AccountCardSection title="Other numbers Yahel can use">
        <AccountItem icon="phone" title="***0142" detail="Codes by text message" note={{ icon: 'check-circle', text: 'Ready from 21 Dec, 10:00.' }} action={<AccountIconButton icon="trash" label="Remove ***0142" onPress={remove} />} />
      </AccountCardSection>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Other numbers Yahel can use' })).toBeInTheDocument();
    expect(screen.getByText('Ready from 21 Dec, 10:00.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove ***0142' }));
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

describe('AccountCodeDialog', () => {
  function Dialog({ onConfirm }: { onConfirm: (code: string) => void }) {
    const [code, setCode] = useState('');
    return (
      <AccountCodeDialog isOpen onClose={() => undefined} title="Enter the code" codeLabel="6-digit code" code={code} onCodeChange={setCode} closeLabel="Close" cancelLabel="Cancel" confirmLabel="Verify" pendingLabel="Verifying…" isPending={false} onConfirm={() => onConfirm(code)}>
        <p>We sent a 6-digit code to a***@mail.example.</p>
      </AccountCodeDialog>
    );
  }

  it('starts in the code, and the sixth digit sends it', async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    const confirm = vi.fn();
    render(<Dialog onConfirm={confirm} />);
    const input = screen.getByLabelText('6-digit code');
    expect(input).toHaveFocus();
    await userEvent.keyboard('864201');
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith('864201'));
    expect(screen.getByRole('dialog', { name: 'Enter the code' })).toHaveAccessibleDescription(/a\*\*\*@mail\.example/);
  });
});
