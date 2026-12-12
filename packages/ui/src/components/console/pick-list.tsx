import { Button, ListBox, ListBoxItem } from 'react-aria-components';
import { useEffect, useId, useRef } from 'react';
import { FlowIcon } from '../flow/flow-icon';

export interface PickListOption {
  id: string;
  name: string;
  /** A second line: a directory's groups. */
  detail?: string;
  /** A quieter third line: "Used by Lagos office". */
  note?: string;
}

export interface PickListProps {
  /** The field's visible label: "Directory". */
  label: string;
  /** Shown while nothing is chosen: "Choose a directory". */
  placeholder: string;
  selected: PickListOption | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  options: readonly PickListOption[];
  onSelect: (id: string) => void;
  /** Names the list: "Directories". */
  listLabel: string;
  /** A search at the top of the open list, for a long one. The caller filters `options`. */
  search?: { label: string; placeholder: string; value: string; onChange: (value: string) => void };
  /** Said in place of the list when the search matches nothing. */
  noMatch?: string | null;
  /** The action that always ends the list: "Create new directory". */
  action: { label: string; onPress: () => void };
}

/**
 * A field that opens a list in place, under it, rather than over the page: an optional search, the options with a
 * tick on the chosen one, and an action at the end. Escape closes it. The list is React Aria's, so arrow keys move
 * through the options.
 */
export function PickList({ label, placeholder, selected, isOpen, onOpenChange, options, onSelect, listLabel, search, noMatch, action }: PickListProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || !panel.current?.contains(event.target as Node)) return;
      event.stopPropagation();
      onOpenChange(false);
      field.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onOpenChange]);
  return (
    <div className="ws-console-picklist">
      <span id={`${id}l`} className="ws-console-picklist__label">
        {label}
      </span>
      <Button ref={field} className="ws-console-picklist__button" aria-haspopup="listbox" aria-expanded={isOpen} aria-labelledby={`${id}l ${id}v`} onPress={() => onOpenChange(!isOpen)}>
        <span id={`${id}v`} className="ws-console-picklist__value">
          {selected ? (
            <>
              <span className="ws-console-picklist__name">{selected.name}</span>
              {selected.detail ? <> <span className="ws-console-picklist__detail">{selected.detail}</span></> : null}
            </>
          ) : (
            <span className="ws-console-picklist__placeholder">{placeholder}</span>
          )}
        </span>
        <FlowIcon name="chevron-down" />
      </Button>
      {isOpen ? (
        <div ref={panel} className="ws-console-picklist__panel">
          {search ? (
            <div className="ws-console-picklist__search">
              <FlowIcon name="search" />
              <input type="search" autoComplete="off" spellCheck={false} aria-label={search.label} placeholder={search.placeholder} value={search.value} onChange={(event) => search.onChange(event.target.value)} />
            </div>
          ) : null}
          {options.length ? (
            <ListBox
              className="ws-console-picklist__list"
              aria-label={listLabel}
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={selected ? [selected.id] : []}
              onSelectionChange={(keys) => {
                const [key] = keys === 'all' ? [] : [...keys];
                if (key === undefined) return;
                onSelect(String(key));
                field.current?.focus();
              }}
              items={options}
            >
              {(option) => (
                <ListBoxItem id={option.id} textValue={option.name} className="ws-console-picklist__option">
                  <span className="ws-console-picklist__text">
                    <span className="ws-console-picklist__name">{option.name}</span>
                    {option.detail ? <> <span className="ws-console-picklist__detail">{option.detail}</span></> : null}
                    {option.note ? <> <span className="ws-console-picklist__note">{option.note}</span></> : null}
                  </span>
                  <span className="ws-console-picklist__tick" aria-hidden="true">
                    <FlowIcon name="check" />
                  </span>
                </ListBoxItem>
              )}
            </ListBox>
          ) : null}
          {noMatch ? <p className="ws-console-picklist__none">{noMatch}</p> : null}
          <Button className="ws-console-picklist__action" onPress={action.onPress}>
            <FlowIcon name="plus" />
            <span className="ws-console-picklist__action-text">{action.label}</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
