import { useId, type ReactNode } from 'react';
import { AccountFace } from '../flow/account';
import { FlowIcon } from '../flow/flow-icon';

export interface PeoplePickerOption {
  id: string;
  /** A person's name, or a group's. */
  name: string;
  /** The address under the name. */
  detail?: string;
  kind: 'person' | 'group';
  /** A small tag after the name: "Guest", "External". A group is always tagged with `groupTag`. */
  tag?: string;
}

export interface PeoplePickerProps {
  /** The search field's visible label: "Search people and groups". */
  label: string;
  placeholder: string;
  /** What is typed. The caller owns it, so it can debounce it and look the matches up. */
  query: string;
  onQueryChange: (query: string) => void;
  /** The matches for `query`, from the caller's data source. */
  options: readonly PeoplePickerOption[];
  /** The matches are still being looked up. */
  isLoading?: boolean;
  /** Everyone picked so far, in the order they were picked; drawn as chips above the list. */
  selected: readonly PeoplePickerOption[];
  onChange: (selected: PeoplePickerOption[]) => void;
  /** Names the chips: "Chosen". */
  chosenLabel: string;
  /** Names the list of matches: "People and groups". */
  listLabel: string;
  /** Names a chip's remove button: "Remove Kofi Mensah". */
  removeLabel: (name: string) => string;
  /** The tag every group carries: "Group". */
  groupTag: string;
  /** Shown when nothing matches. */
  emptyText: string;
  loadingText: string;
  /** A line under the list, such as "Showing 8 of 9". */
  footnote?: string;
  /** A control on the label's line, at its far end, such as an "Add me" link. */
  labelAction?: ReactNode;
}

/** Picks people, and groups where the caller offers them: a search, the matches as ticks, and what is picked as removable chips. It looks nothing up itself. */
export function PeoplePicker({ label, placeholder, query, onQueryChange, options, isLoading = false, selected, onChange, chosenLabel, listLabel, removeLabel, groupTag, emptyText, loadingText, footnote, labelAction }: PeoplePickerProps) {
  const id = useId();
  const picked = new Set(selected.map((one) => one.id));
  const toggle = (option: PeoplePickerOption) => onChange(picked.has(option.id) ? selected.filter((one) => one.id !== option.id) : [...selected, option]);

  return (
    <div className="ws-console-picker">
      {labelAction ? (
        <div className="ws-console-picker__head">
          <label className="ws-console-picker__label" htmlFor={id}>
            {label}
          </label>
          {labelAction}
        </div>
      ) : (
        <label className="ws-console-picker__label" htmlFor={id}>
          {label}
        </label>
      )}
      <div className="ws-console-searchfield">
        <FlowIcon name="search" />
        <input id={id} type="search" autoComplete="off" spellCheck={false} placeholder={placeholder} value={query} onChange={(event) => onQueryChange(event.target.value)} />
      </div>
      {selected.length ? (
        <ul className="ws-console-picker__chips" aria-label={chosenLabel}>
          {selected.map((one) => (
            <li key={one.id} className="ws-console-picker__chip">
              <span data-sensitive>{one.name}</span>
              <button type="button" className="ws-console-picker__remove" aria-label={removeLabel(one.name)} onClick={() => toggle(one)}>
                <FlowIcon name="close" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="ws-console-picker__list" role="group" aria-label={listLabel} aria-busy={isLoading || undefined}>
        {options.length ? (
          options.map((option) => (
            <button key={option.id} type="button" role="checkbox" aria-checked={picked.has(option.id)} className="ws-console-picker__row" onClick={() => toggle(option)}>
              <span className="ws-console-picker__box" aria-hidden="true">
                <FlowIcon name="check" />
              </span>
              {option.kind === 'group' ? (
                <span className="ws-console-picker__group" aria-hidden="true">
                  <FlowIcon name="people" />
                </span>
              ) : (
                <AccountFace name={option.name} email={option.detail ?? ''} toneKey={option.id} />
              )}
              <span className="ws-console-picker__text" data-sensitive>
                <span className="ws-console-picker__name">{option.name}</span>
                {option.detail ? <span className="ws-console-picker__detail">{option.detail}</span> : null}
              </span>
              {option.kind === 'group' ? <span className="ws-console-tag">{groupTag}</span> : null}
              {option.tag ? <span className="ws-console-tag">{option.tag}</span> : null}
            </button>
          ))
        ) : (
          <p className="ws-console-picker__empty" role="status">
            {isLoading ? loadingText : emptyText}
          </p>
        )}
      </div>
      {footnote ? <p className="ws-console-picker__footnote">{footnote}</p> : null}
    </div>
  );
}
