import { Dialog, Popover } from 'react-aria-components';
import { useId, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { FlowButton } from '../flow/flow-button';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleSheet } from './console-sheet';

export interface MultiPickerItem {
  id: string;
  label: string;
  /** The line under the name: "On 161 resources", "Floor 1 · 18 seats". Search looks in it too. */
  detail?: string;
  /** The group it is listed under. */
  group: string;
  /** What its chip says when the name alone could be another item's: "Niger · Marina HQ". */
  chipLabel?: string;
}

export interface MultiPickerGroup {
  id: string;
  label: string;
}

export interface MultiPickerProps {
  items: readonly MultiPickerItem[];
  groups: readonly MultiPickerGroup[];
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  /** The panel's name for assistive technology: "Choose features". */
  title: string;
  /** The panel's heading: "Features". */
  heading: string;
  /** "3 chosen" or "None chosen". */
  countLabel: string;
  /** The button that opens the panel: "Add features", "Add or remove", "Choose rooms". */
  buttonLabel: string;
  searchLabel: string;
  /** The ✕ in the search that empties it: "Clear search". */
  clearSearchLabel: string;
  /** "Find a feature". */
  searchPlaceholder: string;
  /** A first section shown only when not searching, such as the five most used, in this order. */
  top?: { label: string; ids: readonly string[] };
  /** The heading before the groups when `top` is shown: "All features, by type". */
  allLabel?: string;
  /** Under a group's name: "1 of 7 chosen" or "7 features". */
  groupDetail: (chosen: number, total: number) => string;
  /** "Nothing matches “…”." */
  noMatch: (query: string) => string;
  /** The chosen items' chips: "Remove TV screen". */
  removeLabel: (label: string) => string;
  /** With nothing chosen: "No features yet". Leave out to show nothing. */
  emptyLabel?: string;
  /** "+3 more" after the first `chipLimit` chips. */
  moreLabel: (count: number) => string;
  chipsLabel: string;
  clearLabel: string;
  doneLabel: string;
  closeLabel: string;
  chipLimit?: number;
  isDisabled?: boolean;
  /** `inline`: the button follows the chips on their line, as Room settings draws it. `stacked` (the default): under them. */
  layout?: 'stacked' | 'inline';
}

const NARROW = '(max-width: 639.98px)';
const media = () => (typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null);
const subscribe = (change: () => void) => {
  const query = media();
  query?.addEventListener('change', change);
  return () => query?.removeEventListener('change', change);
};
const useNarrow = () => useSyncExternalStore(subscribe, () => media()?.matches ?? false, () => false);

const matches = (item: MultiPickerItem, group: MultiPickerGroup, query: string) => !query || [item.label, group.label, item.detail ?? ''].some((text) => text.toLowerCase().includes(query));

/**
 * Choosing several things from a long list: the chosen ones as removable chips, and a button that opens a panel with a
 * search, an optional "most used" section, then every item in collapsible groups, and Clear and Done. A popover beside
 * the button on wider screens, a bottom sheet on a phone. Search opens every group that matches and hides `top`.
 */
export function MultiPicker(props: MultiPickerProps) {
  const { items, selected, onChange, title, heading, countLabel, buttonLabel, removeLabel, emptyLabel, moreLabel, chipsLabel, chipLimit = 8, isDisabled, closeLabel, layout } = props;
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const narrow = useNarrow();
  const chosen = selected.map((id) => items.find((item) => item.id === id)).filter((item): item is MultiPickerItem => Boolean(item));
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);
  const panel = <PickerPanel {...props} query={query} onQuery={setQuery} onToggle={toggle} onDone={close} />;
  return (
    <div className="ws-console-mpk" data-layout={layout === 'inline' ? layout : undefined}>
      {chosen.length ? (
        <ul className="ws-console-mpk__chips" aria-label={chipsLabel}>
          {chosen.slice(0, chipLimit).map((item) => (
            <li key={item.id} className="ws-console-mpk__chip">
              <span>{item.chipLabel ?? item.label}</span>
              <button type="button" aria-label={removeLabel(item.chipLabel ?? item.label)} title={removeLabel(item.chipLabel ?? item.label)} onClick={() => toggle(item.id)} disabled={isDisabled}>
                <FlowIcon name="close" />
              </button>
            </li>
          ))}
          {chosen.length > chipLimit ? <li className="ws-console-mpk__chip" data-more>{moreLabel(chosen.length - chipLimit)}</li> : null}
        </ul>
      ) : emptyLabel ? (
        <span className="ws-console-mpk__none">{emptyLabel}</span>
      ) : null}
      <FlowButton ref={trigger} variant="quiet" size="small" icon="plus" aria-haspopup="dialog" aria-expanded={isOpen} onPress={() => (isOpen ? close() : setOpen(true))} isDisabled={isDisabled}>
        {buttonLabel}
      </FlowButton>
      {narrow ? (
        <ConsoleSheet isOpen={isOpen} onOpenChange={(open) => (open ? setOpen(true) : close())} title={heading} label={title} closeLabel={closeLabel} aside={<span className="ws-console-mpk__count" aria-live="polite">{countLabel}</span>}>
          {panel}
        </ConsoleSheet>
      ) : (
        <Popover className="ws-console-mpk__pop" triggerRef={trigger} isOpen={isOpen} onOpenChange={(open) => (open ? setOpen(true) : close())} placement="bottom start" offset={6}>
          <Dialog className="ws-console-mpk__dialog" aria-label={title}>
            <div className="ws-console-mpk__head">
              <span className="ws-console-mpk__heading">{heading}</span>
              <span className="ws-console-mpk__count" aria-live="polite">
                {countLabel}
              </span>
            </div>
            {panel}
          </Dialog>
        </Popover>
      )}
    </div>
  );
}

interface PanelProps extends MultiPickerProps {
  query: string;
  onQuery: (query: string) => void;
  onToggle: (id: string) => void;
  onDone: () => void;
}

function PickerPanel({ items, groups, selected, onChange, searchLabel, clearSearchLabel, searchPlaceholder, top, allLabel, groupDetail, noMatch, clearLabel, doneLabel, query, onQuery, onToggle, onDone, title }: PanelProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  const row = (item: MultiPickerItem, nested: boolean): ReactNode => (
    <button key={`${nested ? 'g' : 't'}-${item.id}`} type="button" role="checkbox" aria-checked={selected.includes(item.id)} className="ws-console-mpk__row" data-nested={nested || undefined} onClick={() => onToggle(item.id)}>
      <span className="ws-console-mpk__box" aria-hidden="true">
        <FlowIcon name="check" />
      </span>
      <span className="ws-console-mpk__text">
        <span className="ws-console-mpk__name">{item.label}</span>
        {item.detail ? <span className="ws-console-mpk__detail">{item.detail}</span> : null}
      </span>
    </button>
  );
  const shown = groups
    .map((group) => ({ group, members: items.filter((item) => item.group === group.id && matches(item, group, q)) }))
    .filter((one) => one.members.length);
  const topItems = !q && top ? top.ids.map((id) => items.find((item) => item.id === id)).filter((item): item is MultiPickerItem => Boolean(item)) : [];
  return (
    <div className="ws-console-mpk__panel">
      <label htmlFor={searchId} className="ws-console-hidden">
        {searchLabel}
      </label>
      <div className="ws-console-mpk__search">
        <FlowIcon name="search" />
        <input ref={searchRef} id={searchId} type="search" autoComplete="off" placeholder={searchPlaceholder} value={query} onChange={(event) => onQuery(event.target.value)} />
        {query ? (
          <button
            type="button"
            className="ws-console-mpk__clear"
            aria-label={clearSearchLabel}
            onClick={() => {
              onQuery('');
              searchRef.current?.focus();
            }}
          >
            <FlowIcon name="close" />
          </button>
        ) : null}
      </div>
      <div className="ws-console-mpk__list" role="group" aria-label={title}>
        {topItems.length && top ? (
          <>
            <span className="ws-console-mpk__section">{top.label}</span>
            {topItems.map((item) => row(item, false))}
            {allLabel ? <span className="ws-console-mpk__section">{allLabel}</span> : null}
          </>
        ) : null}
        {shown.map(({ group, members }) => {
          const expanded = Boolean(q) || open.has(group.id);
          const ticked = members.filter((item) => selected.includes(item.id)).length;
          return (
            <div key={group.id} className="ws-console-mpk__group">
              <button
                type="button"
                className="ws-console-mpk__fold"
                aria-expanded={expanded}
                onClick={() => {
                  if (q) return;
                  const next = new Set(open);
                  if (next.has(group.id)) next.delete(group.id);
                  else next.add(group.id);
                  setOpen(next);
                }}
              >
                <span className="ws-console-mpk__chevron" aria-hidden="true">
                  <FlowIcon name="chevron-forward" />
                </span>
                <span className="ws-console-mpk__text">
                  <span className="ws-console-mpk__name" data-group>
                    {group.label}
                  </span>
                  <span className="ws-console-mpk__detail">{groupDetail(ticked, members.length)}</span>
                </span>
              </button>
              {expanded ? members.map((item) => row(item, true)) : null}
            </div>
          );
        })}
        {q && !shown.length ? <p className="ws-console-mpk__nothing">{noMatch(query.trim())}</p> : null}
      </div>
      <div className="ws-console-mpk__foot">
        <FlowButton variant="quiet" size="small" isDisabled={!selected.length} onPress={() => onChange([])}>
          {clearLabel}
        </FlowButton>
        <FlowButton variant="primary" size="small" onPress={onDone}>
          {doneLabel}
        </FlowButton>
      </div>
    </div>
  );
}
