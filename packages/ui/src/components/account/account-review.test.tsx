import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { AccountDisclosure, AccountDisclosures, AccountExplain, AccountExplainer } from '../../index';

describe('AccountDisclosure', () => {
  function Sections() {
    const [open, setOpen] = useState<string | null>('a');
    return (
      <AccountDisclosures label="Checkup">
        {['a', 'b'].map((id) => (
          <AccountDisclosure key={id} title={`Section ${id}`} detail="2 to check" marker={{ icon: 'warning', tone: 'warning' }} isExpanded={open === id} onToggle={() => setOpen(open === id ? null : id)}>
            <button type="button">Inside {id}</button>
          </AccountDisclosure>
        ))}
      </AccountDisclosures>
    );
  }

  it('opens one section at a time from its header, and keeps a closed one out of the focus order', async () => {
    render(<Sections />);
    const first = screen.getByRole('button', { name: /Section a/ });
    const second = screen.getByRole('button', { name: /Section b/ });
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'Inside a' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Inside b' })).toBeNull();
    await userEvent.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('button', { name: 'Inside a' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /Section b/ })).toBeInTheDocument();
  });

  it('reads a finished step as done, without its number', () => {
    render(
      <AccountDisclosures label="Steps">
        <AccountDisclosure title="Try calling your phone" marker={{ step: 3, state: 'done', doneLabel: 'done' }} isExpanded={false} onToggle={() => undefined} indicator={false}>
          {null}
        </AccountDisclosure>
      </AccountDisclosures>,
    );
    expect(screen.getByRole('button')).toHaveAccessibleName(/^Try calling your phone ?\(done\)$/);
  });
});

describe('AccountExplain', () => {
  function Explained() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <AccountExplain label="What’s a session?" controls="note" isExpanded={open} onToggle={() => setOpen(!open)} />
        <AccountExplainer id="note" isOpen={open}>
          A session starts each time you sign in.
        </AccountExplainer>
      </>
    );
  }

  it('shows and hides the note it controls', async () => {
    render(<Explained />);
    const question = screen.getByRole('button', { name: 'What’s a session?' });
    expect(screen.queryByText('A session starts each time you sign in.')).toBeNull();
    await userEvent.click(question);
    expect(question).toHaveAttribute('aria-expanded', 'true');
    expect(question).toHaveAttribute('aria-controls', 'note');
    expect(screen.getByText('A session starts each time you sign in.')).toBeVisible();
  });
});
