import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConsoleMenu } from './console-controls';
import { MovePeopleDialog } from './move-people-dialog';
import type { MovePeopleDialogProps } from './move-people-dialog';
import { PeoplePicker } from './people-picker';
import type { PeoplePickerOption } from './people-picker';

const names = ['Kofi Mensah', 'Tunde Bakare', 'Ngozi Adeyemi', 'Chidi Eze', 'Femi Adebayo', 'Zainab Bello'];

const dialog = (over: Partial<MovePeopleDialogProps> = {}): MovePeopleDialogProps => ({
  isOpen: true,
  title: 'Move 6 people to Design team?',
  lede: 'Check what changes before they move.',
  people: names.map((name, index) => ({ id: `m-${index}`, name })),
  peopleLabel: 'People moving',
  moreLabel: (count) => `+${count} more`,
  fromLabel: 'From',
  from: '2 different units',
  toLabel: 'To',
  to: 'Northwind Studio › Lagos office › Design team',
  points: [
    { icon: 'filter', text: 'They get Design team’s settings and apps.' },
    { icon: 'check', text: 'Their accounts, email addresses, files and groups stay the same.' },
  ],
  confirmLabel: 'Move 6 people',
  pendingLabel: 'Moving…',
  cancelLabel: 'Cancel',
  closeLabel: 'Close',
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
  ...over,
});

describe('MovePeopleDialog', () => {
  it('names the first four people, counts the rest, and shows where they go and what changes', () => {
    render(<MovePeopleDialog {...dialog()} />);
    const view = screen.getByRole('dialog', { name: 'Move 6 people to Design team?' });
    const chips = within(within(view).getByRole('list', { name: 'People moving' })).getAllByRole('listitem');
    expect(chips.map((chip) => chip.textContent)).toEqual([...names.slice(0, 4), '+2 more']);
    expect(view).toHaveTextContent('2 different units');
    expect(view).toHaveTextContent('Northwind Studio › Lagos office › Design team');
    expect(view).toHaveTextContent('Their accounts, email addresses, files and groups stay the same.');
  });

  it('shows no count when four or fewer move', () => {
    render(<MovePeopleDialog {...dialog({ people: [{ id: 'm-0', name: 'Kofi Mensah' }] })} />);
    expect(within(screen.getByRole('list', { name: 'People moving' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('confirms and cancels through its callbacks', async () => {
    const props = dialog();
    render(<MovePeopleDialog {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Move 6 people' }));
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it('cannot be cancelled while the move is under way', async () => {
    const props = dialog({ isPending: true });
    render(<MovePeopleDialog {...props} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toHaveTextContent('Moving…');
  });
});

const everyone: PeoplePickerOption[] = [
  { id: 'kofi', name: 'Kofi Mensah', detail: 'kofi@northwind.example', kind: 'person' },
  { id: 'chidi', name: 'Chidi Eze', detail: 'chidi@guest.example', kind: 'person', tag: 'Guest' },
  { id: 'design', name: 'Design', detail: 'design@northwind.example', kind: 'group' },
];

function Picker({ onQuery, labelAction }: { onQuery?: (query: string) => void; labelAction?: ReactNode }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PeoplePickerOption[]>([]);
  const options = everyone.filter((one) => one.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <PeoplePicker
      label="Search people and groups"
      placeholder="Search people or groups"
      query={query}
      onQueryChange={(next) => {
        setQuery(next);
        onQuery?.(next);
      }}
      options={options}
      selected={selected}
      onChange={setSelected}
      chosenLabel="Chosen"
      listLabel="People and groups"
      removeLabel={(name) => `Remove ${name}`}
      groupTag="Group"
      emptyText={`No one matches “${query}”.`}
      loadingText="Looking…"
      footnote={`Showing ${options.length} of ${everyone.length}`}
      labelAction={labelAction}
    />
  );
}

describe('PeoplePicker', () => {
  it('hands what is typed to the caller and shows the matches it gives back', async () => {
    const onQuery = vi.fn();
    render(<Picker onQuery={onQuery} />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search people and groups' }), 'des');
    expect(onQuery).toHaveBeenLastCalledWith('des');
    const list = screen.getByRole('group', { name: 'People and groups' });
    expect(within(list).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(list).getByRole('checkbox', { name: /Design/ })).toHaveTextContent('Group');
    expect(screen.getByText('Showing 1 of 3')).toBeInTheDocument();
  });

  it('ticks people and groups as chips, and a chip removes its pick', async () => {
    render(<Picker />);
    await userEvent.click(screen.getByRole('checkbox', { name: /Kofi Mensah/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Design/ }));
    expect(screen.getByRole('checkbox', { name: /Kofi Mensah/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(screen.getByRole('list', { name: 'Chosen' })).getAllByRole('listitem').map((chip) => chip.textContent)).toEqual(['Kofi Mensah', 'Design']);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Kofi Mensah' }));
    expect(screen.getByRole('checkbox', { name: /Kofi Mensah/ })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('button', { name: 'Remove Kofi Mensah' })).not.toBeInTheDocument();
  });

  it('marks a guest and says when nothing matches', async () => {
    render(<Picker />);
    expect(screen.getByRole('checkbox', { name: /Chidi Eze/ })).toHaveTextContent('Guest');
    await userEvent.type(screen.getByRole('searchbox'), 'zz');
    expect(screen.getByRole('status')).toHaveTextContent('No one matches “zz”.');
  });

  it('puts a label action on the label’s line and keeps the label naming the search', () => {
    render(<Picker labelAction={<button type="button">Add me</button>} />);
    const search = screen.getByRole('searchbox', { name: 'Search people and groups' });
    const action = screen.getByRole('button', { name: 'Add me' });
    expect(action.parentElement).toHaveClass('ws-console-picker__head');
    expect(action.parentElement).not.toContainElement(search);
  });
});

describe('ConsoleMenu row look', () => {
  it('is a round button named for its row, with no words of its own, that opens the row’s actions', async () => {
    const onAction = vi.fn();
    render(<ConsoleMenu look="row" label="Actions for Support" items={[{ id: 'rename', label: 'Rename' }, { id: 'delete', label: 'Delete group' }]} onAction={onAction} />);
    const button = screen.getByRole('button', { name: 'Actions for Support' });
    expect(button).not.toHaveTextContent('Actions for Support');
    await userEvent.click(button);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete group' }));
    expect(onAction).toHaveBeenCalledWith('delete');
  });
});

describe('ConsoleMenu picking one value', () => {
  const roles = [
    { id: 'member', label: 'Member' },
    { id: 'manager', label: 'Manager' },
  ];

  it('shows and checks the chosen value, names the button with it, and acts only on a choice', async () => {
    const onAction = vi.fn();
    render(<ConsoleMenu label="Member" accessibleName="Role of Kofi: Member" items={roles} selectedId="member" onAction={onAction} />);
    const button = screen.getByRole('button', { name: 'Role of Kofi: Member' });
    expect(button).toHaveTextContent('Member');
    button.focus();
    await userEvent.keyboard('{Enter}{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Member' })).toHaveAttribute('aria-checked', 'true');
    expect(onAction).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onAction).not.toHaveBeenCalled();
  });

  it('doesn’t open while its choice is being saved', async () => {
    render(<ConsoleMenu label="Member" accessibleName="Role of Kofi: Member" items={roles} selectedId="member" onAction={vi.fn()} isPending />);
    await userEvent.click(screen.getByRole('button', { name: 'Role of Kofi: Member' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
