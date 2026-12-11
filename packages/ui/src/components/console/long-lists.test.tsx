import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConsolePager } from './console-pager';
import { MultiPicker } from './multi-picker';
import type { MultiPickerProps } from './multi-picker';

const items = [
  { id: 'ac', label: 'Air conditioning', detail: 'On 161 resources', group: 'other' },
  { id: 'tv', label: 'TV screen', detail: 'On 130 resources', group: 'other' },
  { id: 'dual', label: 'Dual screens', detail: 'Not used yet', group: 'video' },
  { id: 'spk', label: 'Speakerphone', detail: 'Not used yet', group: 'phone' },
];

function Picker({ selected: initial, ...props }: Partial<MultiPickerProps>) {
  const [selected, setSelected] = useState<string[]>(initial ? [...initial] : []);
  return (
    <MultiPicker
      {...props}
      items={items}
      groups={[{ id: 'video', label: 'Video conferencing' }, { id: 'phone', label: 'Telephony' }, { id: 'other', label: 'Other' }]}
      selected={selected}
      onChange={setSelected}
      title="Choose features"
      heading="Features"
      countLabel={selected.length ? `${selected.length} chosen` : 'None chosen'}
      buttonLabel={selected.length ? 'Add or remove' : 'Add features'}
      searchLabel="Find a feature"
      clearSearchLabel="Clear search"
      searchPlaceholder="Find a feature"
      top={{ label: 'Most used', ids: ['ac', 'tv'] }}
      allLabel="All features, by type"
      groupDetail={(chosen, total) => (chosen ? `${chosen} of ${total} chosen` : `${total} features`)}
      noMatch={(query) => `Nothing matches “${query}”.`}
      removeLabel={(name) => `Remove ${name}`}
      emptyLabel="No features yet"
      moreLabel={(count) => `+${count} more`}
      chipsLabel="Chosen features"
      clearLabel="Clear"
      doneLabel="Done"
      closeLabel="Close"
      chipLimit={props.chipLimit}
    />
  );
}

describe('MultiPicker', () => {
  it('shows the chosen items as chips with a remove button, and at most the chip limit then "+N more"', async () => {
    render(<Picker selected={['ac', 'tv', 'dual']} chipLimit={2} />);
    const chips = screen.getByRole('list', { name: 'Chosen features' });
    expect(within(chips).getAllByRole('listitem').map((one) => one.textContent)).toEqual(['Air conditioning', 'TV screen', '+1 more']);
    await userEvent.click(screen.getByRole('button', { name: 'Remove TV screen' }));
    expect(within(screen.getByRole('list', { name: 'Chosen features' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('says when nothing is chosen', () => {
    render(<Picker />);
    expect(screen.getByText('No features yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add features' })).toBeTruthy();
  });

  it('lists the top items, then groups that start closed, opens what a search matches and says when nothing does', async () => {
    render(<Picker />);
    await userEvent.click(screen.getByRole('button', { name: 'Add features' }));
    const dialog = screen.getByRole('dialog', { name: 'Choose features' });
    expect(within(dialog).getByText('Most used')).toBeTruthy();
    expect(within(dialog).getAllByRole('checkbox').map((one) => one.textContent)).toEqual(['Air conditioningOn 161 resources', 'TV screenOn 130 resources']);
    const video = within(dialog).getByRole('button', { name: /^Video conferencing/ });
    expect(video.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(video);
    await userEvent.click(within(dialog).getByRole('checkbox', { name: /^Dual screens/ }));
    expect(within(dialog).getByText('1 chosen')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /^Video conferencing\s?1 of 1 chosen/ })).toBeTruthy();

    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Find a feature' }), 'telephony');
    expect(within(dialog).queryByText('Most used')).toBeNull();
    expect(within(dialog).getAllByRole('checkbox').map((one) => one.textContent)).toEqual(['SpeakerphoneNot used yet']);
    await userEvent.clear(within(dialog).getByRole('searchbox', { name: 'Find a feature' }));
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Find a feature' }), 'zzz');
    expect(within(dialog).getByText('Nothing matches “zzz”.')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear search' }));
    expect((within(dialog).getByRole('searchbox', { name: 'Find a feature' }) as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(within(dialog).getByRole('searchbox', { name: 'Find a feature' }));
    expect(within(dialog).queryByRole('button', { name: 'Clear search' })).toBeNull();
    expect(within(dialog).getByText('Most used')).toBeTruthy();
    await userEvent.type(within(dialog).getByRole('searchbox', { name: 'Find a feature' }), 'zzz');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(within(dialog).getByText('None chosen')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Add features' }));
    expect((screen.getByRole('searchbox', { name: 'Find a feature' }) as HTMLInputElement).value).toBe('');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('ConsolePager', () => {
  const props = { pageSize: 10, label: 'Pagination', rangeLabel: (from: number, to: number, total: number) => `${from}–${to} of ${total}`, previousLabel: 'Previous', nextLabel: 'Next' };

  it('shows nothing when everything fits on one page', () => {
    const { container } = render(<ConsolePager page={1} total={10} onPage={() => undefined} {...props} />);
    expect(container.textContent).toBe('');
  });

  it('says where the list is and moves a page at a time, with Previous off on the first page and Next off on the last', async () => {
    const onPage = vi.fn();
    const { rerender } = render(<ConsolePager page={1} total={26} onPage={onPage} {...props} />);
    const pager = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(pager).getByText('1–10 of 26')).toBeTruthy();
    expect(within(pager).getByRole('button', { name: 'Previous' }).hasAttribute('disabled')).toBe(true);
    await userEvent.click(within(pager).getByRole('button', { name: 'Next' }));
    expect(onPage).toHaveBeenCalledWith(2);
    rerender(<ConsolePager page={3} total={26} onPage={onPage} {...props} />);
    expect(screen.getByText('21–26 of 26')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(true);
  });
});
