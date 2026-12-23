import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { FlowIcon } from './flow/flow-icon';

/** Something the search can jump to: a page, or a person. */
export interface HeaderSearchItem {
  id: string;
  label: string;
  /** Where it is, or what it is: "Directory › Users". */
  detail?: string;
  /** Extra words that should find it, such as an address. */
  keywords?: string;
}

export interface HeaderSearchProps {
  /** For assistive technology: "Search the Admin console", "Search your Yahel Account". */
  label: string;
  placeholder: string;
  items: readonly HeaderSearchItem[];
  /** Said in the list when nothing matches. */
  emptyLabel: string;
  onSelect: (id: string) => void;
}

const normalise = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** The items whose words hold every word typed, at most eight. */
export const searchMatches = (items: readonly HeaderSearchItem[], query: string) => {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  return words.length ? items.filter((item) => words.every((word) => normalise(`${item.label} ${item.detail ?? ''} ${item.keywords ?? ''}`).includes(word))).slice(0, 8) : [];
};

/**
 * The header's search, in Admin and Yahel Account alike: type, then pick a page or a person to go there. It searches only
 * what the app already holds, and leaves the header at 900 px and below. A native ARIA combobox (the WAI-ARIA list
 * autocomplete pattern): the arrows move through the list, Enter picks, Escape closes it and then clears what was typed.
 * React Aria's combobox weighs more than the rest of the header put together, so it is not used here.
 */
export function HeaderSearch({ label, placeholder, items, emptyLabel, onSelect }: HeaderSearchProps) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const matches = searchMatches(items, query);
  // The highlighted option belongs to the list it was picked from: when the list changes (more typed, or the items
  // arrive), nothing is highlighted, so the active descendant never names an option that has gone.
  const listKey = matches.map((item) => item.id).join('\n');
  const [highlight, setHighlight] = useState({ listKey, index: -1 });
  const active = highlight.listKey === listKey ? highlight.index : -1;
  const setActive = (index: number) => setHighlight({ listKey, index });
  const shown = open && query.trim() !== '';
  const choose = (item: HeaderSearchItem) => {
    setQuery('');
    setOpen(false);
    setActive(-1);
    onSelect(item.id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(active < 0 && step < 0 ? matches.length - 1 : (active + step + matches.length) % matches.length);
    } else if (event.key === 'Enter' && shown && matches.length) {
      // With nothing highlighted, Enter goes to the first match.
      event.preventDefault();
      choose(matches[active] ?? matches[0]!);
    } else if (event.key === 'Escape') {
      if (shown) setOpen(false);
      else setQuery('');
      setActive(-1);
    }
  };
  return (
    <div className="ws-header-search">
      <label className="ws-flow-hidden" htmlFor={`${id}-input`}>
        {label}
      </label>
      <div className="ws-header-search__field">
        <FlowIcon name="search" />
        <input
          id={`${id}-input`}
          className="ws-header-search__input"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-activedescendant={shown && active >= 0 ? `${id}-option-${active}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          onFocus={() => setOpen(true)}
        />
      </div>
      <div className="ws-header-search__panel" hidden={!shown}>
        <ul id={`${id}-list`} className="ws-header-search__list" role="listbox" aria-label={label}>
          {matches.map((item, index) => (
            // The input keeps focus and moves the active option with the arrows; a press picks one.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- the input handles the keys for the list
            <li
              key={item.id}
              id={`${id}-option-${index}`}
              className="ws-header-search__option"
              role="option"
              aria-selected={index === active}
              data-focused={index === active || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
            >
              <span className="ws-header-search__name">{item.label}</span>
              {item.detail ? <span className="ws-header-search__detail">{item.detail}</span> : null}
            </li>
          ))}
        </ul>
        {shown && !matches.length ? <p className="ws-header-search__empty">{emptyLabel}</p> : null}
      </div>
    </div>
  );
}
