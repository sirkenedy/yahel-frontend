import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConsolePopover, FoldButton, ToggleChip } from './console-controls';
import { ConsoleTabs } from './console-tabs';

describe('ToggleChip', () => {
  it('is a toggle button that says whether it is on and turns over when pressed', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ToggleChip isSelected={false} onChange={onChange} detail="Group">
        Design team
      </ToggleChip>,
    );
    const chip = screen.getByRole('button', { name: 'Design team Group' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(chip);
    expect(onChange).toHaveBeenCalledWith(true);

    rerender(
      <ToggleChip isSelected onChange={onChange}>
        Design team
      </ToggleChip>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Design team', pressed: true }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
});

function Picker() {
  const [open, setOpen] = useState(false);
  return (
    <ConsolePopover trigger="All buildings" triggerLabel="Building: All buildings" title="Choose buildings" heading="Buildings" isOpen={open} onOpenChange={setOpen} isActive>
      <button type="button" onClick={() => setOpen(false)}>
        Done
      </button>
    </ConsolePopover>
  );
}

describe('ConsolePopover', () => {
  it('opens a named panel from its button and closes on Escape', async () => {
    render(<Picker />);

    await userEvent.click(screen.getByRole('button', { name: 'Building: All buildings' }));
    expect(screen.getByRole('dialog', { name: 'Choose buildings' })).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Choose buildings' })).not.toBeInTheDocument();
  });

  it('closes when what is inside it says so', async () => {
    render(<Picker />);

    await userEvent.click(screen.getByRole('button', { name: 'Building: All buildings' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ConsoleTabs', () => {
  it('names each tab with its plain count', () => {
    render(<ConsoleTabs label="Sections" tabs={[{ id: 'a', label: 'Buildings', count: '30', content: 'one' }, { id: 'b', label: 'Insights', content: 'two' }]} selected="a" onChange={() => undefined} />);

    expect(screen.getByRole('tab', { name: 'Buildings 30' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Insights' })).toBeInTheDocument();
  });
});

describe('FlowTextArea', () => {
  it('is a labelled text box of several lines', async () => {
    const onChange = vi.fn();
    const { FlowTextArea } = await import('../flow/flow-text-area');
    render(<FlowTextArea label="Description" rows={3} value="" onChange={onChange} />);

    const box = screen.getByRole('textbox', { name: 'Description' });
    expect(box.tagName).toBe('TEXTAREA');
    await userEvent.type(box, 'A');
    expect(onChange).toHaveBeenCalledWith('A');
  });
});

describe('ConsolePopover on a phone', () => {
  it('names its sheet with the heading, kept from assistive technology, which reads the panel’s title', async () => {
    render(<Picker />);
    await userEvent.click(screen.getByRole('button', { name: 'Building: All buildings' }));
    const panel = screen.getByRole('dialog', { name: 'Choose buildings' });
    expect(panel).toHaveTextContent('Buildings');
    expect(screen.getByText('Buildings')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('FoldButton', () => {
  it('says what it shows and whether it is open, and turns over when pressed', async () => {
    const onToggle = vi.fn();
    render(<FoldButton className="fold" label="Show states in Nigeria" isExpanded={false} onToggle={onToggle} />);
    const fold = screen.getByRole('button', { name: 'Show states in Nigeria' });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    expect(onToggle).toHaveBeenCalledOnce();
    expect(fold).not.toHaveAttribute('data-focus-visible');
  });
});
