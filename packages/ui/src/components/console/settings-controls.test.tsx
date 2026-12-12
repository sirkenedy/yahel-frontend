import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PickList } from './pick-list';
import { PriorityList } from './priority-list';
import { SaveBar } from './save-bar';

describe('SaveBar', () => {
  it('says what is unsaved, and discards or saves', async () => {
    const onDiscard = vi.fn();
    const onSave = vi.fn();
    render(<SaveBar label="Unsaved changes" status="1 unsaved change" isSaving={false} savingLabel="Saving…" discardLabel="Discard" saveLabel="Save for Lagos office" onDiscard={onDiscard} onSave={onSave} />);
    const bar = screen.getByRole('region', { name: 'Unsaved changes' });
    expect(bar).toHaveTextContent('1 unsaved change');

    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save for Lagos office' }));
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(onSave).toHaveBeenCalledOnce();
  });

  it('while saving shows only that it is saving, so nothing can be pressed twice', () => {
    render(<SaveBar label="Unsaved changes" status="1 unsaved change" isSaving savingLabel="Saving…" discardLabel="Discard" saveLabel="Save" onDiscard={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toHaveAttribute('aria-busy', 'true');
  });
});

function Priorities({ onRemove = vi.fn(), onPick = vi.fn() }: { onRemove?: (id: string) => void; onPick?: (id: string) => void }) {
  const [items, setItems] = useState([
    { id: 'fin', name: 'Finance', detail: 'Set' },
    { id: 'sup', name: 'Support', detail: 'Set' },
    { id: 'des', name: 'Design', detail: 'Not set yet' },
  ]);
  return (
    <PriorityList
      label="Groups, highest priority first"
      items={items}
      currentId="sup"
      onPick={onPick}
      onRemove={onRemove}
      onMove={(from, to) => {
        const next = [...items];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved!);
        setItems(next);
      }}
      handleLabel={(name, priority) => `Reorder ${name}, priority ${priority}`}
      removeLabel={(name) => `Remove ${name}`}
    />
  );
}

describe('PriorityList', () => {
  it('moves a row with the arrow keys and keeps focus on its handle', async () => {
    render(<Priorities />);
    await userEvent.click(screen.getByRole('button', { name: 'Reorder Design, priority 3' }));
    await userEvent.keyboard('{ArrowUp}');
    expect(screen.getByRole('button', { name: 'Reorder Design, priority 2' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual(['1Design Not set yet', '2Finance Set', '3Support Set']);
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Design');
  });

  it('marks the current row, and picks or removes a row', async () => {
    const onPick = vi.fn();
    const onRemove = vi.fn();
    render(<Priorities onPick={onPick} onRemove={onRemove} />);
    expect(screen.getByRole('button', { name: 'Support Set' })).toHaveAttribute('aria-current', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Finance Set' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Design' }));
    expect(onPick).toHaveBeenCalledWith('fin');
    expect(onRemove).toHaveBeenCalledWith('des');
  });
});

function Directories({ onAction = vi.fn() }: { onAction?: () => void }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const all = [
    { id: 'd1', name: 'Leadership', detail: 'Finance, Lagos office' },
    { id: 'd2', name: 'Client-facing teams', detail: 'Support, Design', note: 'Used by Design team' },
  ];
  const options = all.filter((one) => one.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <PickList
      label="Directory"
      placeholder="Choose a directory"
      selected={all.find((one) => one.id === chosen) ?? null}
      isOpen={open}
      onOpenChange={setOpen}
      options={options}
      onSelect={(id) => {
        setChosen(id);
        setOpen(false);
      }}
      listLabel="Directories"
      search={{ label: 'Search directories', placeholder: 'Search 2 directories', value: query, onChange: setQuery }}
      noMatch={options.length ? null : `No directory matches “${query}”.`}
      action={{ label: 'Create new directory', onPress: onAction }}
    />
  );
}

describe('PickList', () => {
  it('opens its list in place, searches it and picks one', async () => {
    render(<Directories />);
    const field = screen.getByRole('button', { name: 'Directory Choose a directory' });
    await userEvent.click(field);
    expect(field).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('option', { name: /Client-facing teams/ })).toHaveTextContent('Used by Design team');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search directories' }), 'zzz');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByText('No directory matches “zzz”.')).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search directories' }));

    await userEvent.click(screen.getByRole('option', { name: /Leadership/ }));
    expect(screen.getByRole('button', { name: 'Directory Leadership Finance, Lagos office' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes on Escape and always offers its action', async () => {
    const onAction = vi.fn();
    render(<Directories onAction={onAction} />);
    await userEvent.click(screen.getByRole('button', { name: /^Directory/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create new directory' }));
    expect(onAction).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('searchbox', { name: 'Search directories' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
