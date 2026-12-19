import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccountTabs, FlowToast, appInitials } from '../../index';

describe('FlowToast with an action', () => {
  it('offers the action and keeps no clock of its own', async () => {
    const undo = vi.fn();
    const { container } = render(
      <FlowToast closeLabel="Dismiss" onClose={vi.fn()} action={{ label: 'Undo', onPress: undo }}>
        Lagos Rides can no longer use your data.
      </FlowToast>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledOnce();
    expect(container.querySelector('.ws-flow-toast__bar')).toBeNull();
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
