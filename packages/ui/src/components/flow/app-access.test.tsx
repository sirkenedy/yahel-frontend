import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccountChip, FlowDisclosure, ScopeList } from '../../index';

const scopes = [
  { id: 'calendar.read', title: 'See your calendars and events', icon: 'calendar' as const },
  { id: 'drive.file', title: 'See only the Drive files you use with this app', icon: 'drive' as const },
];

function Ticking({ onChange }: { onChange: (ticked: string[]) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <ScopeList
      heading="Choose what Kanban Cloud can use"
      label="Permissions"
      scopes={scopes}
      selection={{ selected, selectAllLabel: 'Select all', onChange: (next) => (setSelected(next), onChange(next)) }}
    />
  );
}

describe('ScopeList', () => {
  it('ticks one box, shows Select all as mixed, and ticks or clears them all', async () => {
    const onChange = vi.fn();
    render(<Ticking onChange={onChange} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'See your calendars and events' }));
    expect(onChange).toHaveBeenLastCalledWith(['calendar.read']);
    expect(screen.getByRole('checkbox', { name: 'Select all' })).toHaveProperty('indeterminate', true);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(onChange).toHaveBeenLastCalledWith(['calendar.read', 'drive.file']);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('lists a scope without a box when there is nothing to choose', () => {
    render(<ScopeList heading="Kanban Cloud will be able to:" label="Permissions" scopes={scopes.slice(0, 1)} />);
    expect(screen.getByRole('list', { name: 'Permissions' })).toHaveTextContent('See your calendars and events');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('FlowDisclosure', () => {
  it('shows and hides what is under its title', async () => {
    render(<FlowDisclosure title="Error details">The address isn’t registered.</FlowDisclosure>);
    const trigger = screen.getByRole('button', { name: 'Error details' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('The address isn’t registered.')).not.toBeVisible();
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('The address isn’t registered.')).toBeVisible();
  });
});

describe('AccountChip', () => {
  it('is a button named for what it does when it can be pressed', async () => {
    const onPress = vi.fn();
    render(<AccountChip email="amara@yahel.example" onPress={onPress} label={{ before: 'Signed in as', after: '. Choose another account' }} />);
    await userEvent.click(screen.getByRole('button', { name: /Signed in as\s*amara@yahel\.example.*Choose another account/ }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
