import { Button, Menu, MenuItem, MenuTrigger, Popover, Text } from 'react-aria-components';
import { useEffect, useId, useRef, useState } from 'react';
import type { ButtonProps } from 'react-aria-components';
import type { CSSProperties, ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

export interface SelectBoxProps {
  /** Names what ticking it selects: "Select Kofi Mensah". */
  label: string;
  isSelected: boolean;
  /** Some but not all of what it stands for are selected. */
  isIndeterminate?: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
}

/** A box that selects a row, or every row when some are already selected. */
export function SelectBox({ label, isSelected, isIndeterminate = false, onChange, isDisabled }: SelectBoxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = isIndeterminate;
  }, [isIndeterminate]);
  return (
    <label className="ws-console-select">
      <input ref={ref} type="checkbox" aria-label={label} checked={isSelected} disabled={isDisabled} onChange={(event) => onChange(event.target.checked)} />
      <span className="ws-console-select__box" aria-hidden="true">
        <FlowIcon name="check" />
      </span>
    </label>
  );
}

export interface SearchFieldProps {
  /** Read by assistive technology; the placeholder and the icon say what the field is for on screen. */
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

/** A pill-shaped search box with the icon inside, as filters at the top of a list use. */
export function SearchField({ label, placeholder, value, onChange }: SearchFieldProps) {
  const id = useId();
  return (
    <div className="ws-console-searchfield">
      <FlowIcon name="search" />
      <label className="ws-console-hidden" htmlFor={id}>
        {label}
      </label>
      <input id={id} type="search" autoComplete="off" spellCheck={false} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export interface UnitTreeUnit {
  id: string;
  name: string;
  /** The unit it sits in; `null` for the organisation itself. */
  parentId: string | null;
  /** How many people are in it and the units inside it. */
  count?: number;
  /** A built-in unit that can't be changed, with why: a lock is drawn before its count. */
  locked?: string;
}

export interface UnitTreeProps {
  label: string;
  units: readonly UnitTreeUnit[];
  /** `one`: picking a unit replaces the choice. `several`: each unit is ticked on its own. */
  mode: 'one' | 'several';
  selected: readonly string[];
  onChange: (selected: string[]) => void;
  /** Names the button that folds a unit away or opens it again. */
  toggleLabel: (name: string, isOpen: boolean) => string;
  /** Text after a unit's name, such as "Now" for the unit someone is in. */
  note?: (unit: UnitTreeUnit) => ReactNode;
}

/** The organisation's units as a tree: each unit can be folded away, and picked alone or with others. */
export function UnitTree({ label, units, mode, selected, onChange, toggleLabel, note }: UnitTreeProps) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const ids = new Set(units.map((unit) => unit.id));
  const childrenOf = (parentId: string | null) => units.filter((unit) => (unit.parentId && ids.has(unit.parentId) ? unit.parentId : null) === parentId);
  const pick = (id: string) => {
    if (mode === 'one') return onChange([id]);
    onChange(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);
  };

  const rows = (parentId: string | null, depth: number): ReactNode[] =>
    childrenOf(parentId).flatMap((unit) => {
      const inside = childrenOf(unit.id);
      const isOpen = !closed.has(unit.id);
      const isPicked = selected.includes(unit.id);
      return [
        <div key={unit.id} className="ws-console-tree__row" style={{ paddingInlineStart: `calc((var(--ws-space-16) + var(--ws-space-2)) * ${depth})` }}>
          {inside.length ? (
            <Button
              className="ws-console-tree__toggle"
              aria-expanded={isOpen}
              aria-label={toggleLabel(unit.name, isOpen)}
              onPress={() => {
                const next = new Set(closed);
                if (isOpen) next.add(unit.id);
                else next.delete(unit.id);
                setClosed(next);
              }}
            >
              <FlowIcon name="chevron-down" />
            </Button>
          ) : (
            <span className="ws-console-tree__spacer" />
          )}
          <button type="button" role={mode === 'one' ? 'radio' : 'checkbox'} aria-checked={isPicked} className="ws-console-tree__unit" data-multi={mode === 'several' || undefined} onClick={() => pick(unit.id)}>
            <span className="ws-console-tree__mark" aria-hidden="true">
              <FlowIcon name="check" />
            </span>
            <span className="ws-console-tree__name" title={unit.name}>{unit.name}</span>
            {note?.(unit)}
            {unit.locked ? (
              <span className="ws-console-tree__lock" title={unit.locked}>
                <FlowIcon name="lock" />
                <span className="ws-console-hidden">{unit.locked}</span>
              </span>
            ) : null}
            {unit.count === undefined ? null : <span className="ws-console-tree__count">{unit.count}</span>}
          </button>
        </div>,
        ...(isOpen ? rows(unit.id, depth + 1) : []),
      ];
    });

  return (
    <div className="ws-console-tree" role={mode === 'one' ? 'radiogroup' : 'group'} aria-label={label}>
      {rows(null, 0)}
    </div>
  );
}

export interface FilterChipProps {
  /** The visible text: the unit or value being filtered by. */
  children: ReactNode;
  /** Said after the visible text, out of view: "stop filtering". */
  removeLabel: string;
  onRemove: () => void;
}

/** One active filter, removed by pressing it. */
export const FilterChip = ({ children, removeLabel, onRemove }: FilterChipProps) => (
  <Button className="ws-console-filter-chip" onPress={onRemove}>
    {children}
    <span className="ws-console-hidden">, {removeLabel}</span>
    <FlowIcon name="close" />
  </Button>
);

export interface BulkBarProps {
  /** Names the bar: "Actions for the selected people". */
  label: string;
  /** "2 people selected". */
  count: string;
  clearLabel: string;
  onClear: () => void;
  children: ReactNode;
}

/** What can be done to the selected rows, shown while any are selected. */
export const BulkBar = ({ label, count, clearLabel, onClear, children }: BulkBarProps) => (
  <div className="ws-console-bulk" role="toolbar" aria-label={label}>
    <span className="ws-console-bulk__count" aria-live="polite">
      {count}
    </span>
    {children}
    <Button className="ws-console-bulk__button ws-console-bulk__clear" aria-label={clearLabel} onPress={onClear}>
      <FlowIcon name="close" />
    </Button>
  </div>
);

/** A button in the selection bar. `danger` for one that removes. */
/** Why a control is off, kept out of the layout: the board draws no line for it, so it is the control's description. */
function useReason(reason: string | null | undefined, describedBy: string | undefined) {
  const id = useId();
  if (!reason) return { props: { 'aria-describedby': describedBy }, text: null };
  return {
    props: { 'aria-describedby': describedBy ? `${describedBy} ${id}` : id },
    text: (
      <span id={id} className="ws-console-hidden">
        {reason}
      </span>
    ),
  };
}

export interface BulkButtonProps extends Omit<ButtonProps, 'className' | 'children'> {
  children: ReactNode;
  icon?: FlowIconName;
  tone?: 'danger';
  /** Why it is off, when it is. */
  reason?: string | null;
}

export const BulkButton = ({ children, icon, tone, reason, 'aria-describedby': describedBy, ...props }: BulkButtonProps) => {
  const why = useReason(reason, describedBy);
  return (
    <>
      <Button {...props} {...why.props} className="ws-console-bulk__button" data-tone={tone}>
        {icon ? <FlowIcon name={icon} /> : null}
        {children}
      </Button>
      {why.text}
    </>
  );
};

export interface QuickActionProps extends Omit<ButtonProps, 'className' | 'children'> {
  icon: FlowIconName;
  children: ReactNode;
  /** Why it is off, when it is. The tile keeps its drawn look; the reason is its description. */
  reason?: string | null;
}

/** One of a record's quick actions: a tile with an icon and a word. */
export const QuickAction = ({ icon, children, reason, 'aria-describedby': describedBy, ...props }: QuickActionProps) => {
  const why = useReason(reason, describedBy);
  return (
    <>
      <Button {...props} {...why.props} className="ws-console-quick">
        <span className="ws-console-quick__icon" aria-hidden="true">
          <FlowIcon name={icon} />
        </span>
        <span>{children}</span>
      </Button>
      {why.text}
    </>
  );
};

export interface ConsoleMenuItem {
  id: string;
  label: string;
  /** One line under the label. */
  detail?: string;
  isDisabled?: boolean;
  /** An accent icon before the label. */
  icon?: FlowIconName;
  /** How far in it sits, for a tree such as units. */
  depth?: number;
}

export interface ConsoleMenuProps {
  /** The button's text; for `row`, its accessible name: "Actions for Support". */
  label: string;
  icon?: FlowIconName;
  items: readonly ConsoleMenuItem[];
  onAction: (id: string) => void;
  /** `bulk`: a button in the selection bar. `quiet`: an outlined page action. `row`: a table row's round ⋯ button, named by `label`. */
  look?: 'quiet' | 'bulk' | 'row';
  isDisabled?: boolean;
  /** A small heading over the choices: "Move to". */
  heading?: string;
  /** Drawn wider, as the board's menus of choices with details are. */
  wide?: boolean;
  /** On a phone the list rises from the bottom over a scrim. */
  sheet?: boolean;
  /** The chosen item, for a menu that picks one value: it is checked, and the button's `label` shows it. */
  selectedId?: string;
  /** The button's accessible name when its text is a value, not an action: "Role of Kofi Mensah in this group: Manager". */
  accessibleName?: string;
  /** The choice is being saved: the button keeps focus but doesn't open, and says it is busy. */
  isPending?: boolean;
}

/** A button that opens a short list of choices. */
export function ConsoleMenu({ label, icon, items, onAction, look = 'quiet', isDisabled, heading, wide, sheet, selectedId, accessibleName, isPending }: ConsoleMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <MenuTrigger isOpen={open} onOpenChange={setOpen}>
      {look === 'row' ? (
        <Button className="ws-console-iconbutton ws-console-rowmenu" aria-label={label} isDisabled={isDisabled}>
          <FlowIcon name={icon ?? 'more'} />
        </Button>
      ) : (
        <Button className={look === 'bulk' ? 'ws-console-bulk__button' : 'ws-flow-button ws-flow-button--quiet ws-flow-button--small'} isDisabled={isDisabled} isPending={isPending} aria-label={accessibleName}>
          {icon ? <FlowIcon name={icon} /> : null}
          {label}
          {look === 'bulk' ? null : (
            <span className="ws-console-menu__chevron">
              <FlowIcon name="chevron-down" />
            </span>
          )}
        </Button>
      )}
      {open && sheet ? <div className="ws-console-menu-scrim" aria-hidden="true" /> : null}
      <Popover className="ws-console-menu" placement="bottom end" data-wide={wide || undefined} data-sheet={sheet || undefined}>
        {heading ? (
          <div className="ws-console-menu__heading" aria-hidden="true">
            {heading}
          </div>
        ) : null}
        <Menu
          className="ws-console-menu__list"
          aria-label={heading}
          onAction={(key) => onAction(String(key))}
          disabledKeys={items.filter((item) => item.isDisabled).map((item) => item.id)}
          selectionMode={selectedId === undefined ? undefined : 'single'}
          selectedKeys={selectedId === undefined ? undefined : [selectedId]}
          disallowEmptySelection
        >
          {items.map((item) => (
            <MenuItem key={item.id} id={item.id} className="ws-console-menu__item" textValue={item.label} data-depth={item.depth || undefined} style={item.depth ? ({ '--depth': item.depth } as CSSProperties) : undefined}>
              {selectedId === undefined ? null : (
                <span className="ws-console-menu__check" aria-hidden="true">
                  {item.id === selectedId ? <FlowIcon name="check" /> : null}
                </span>
              )}
              {item.icon ? (
                <span className="ws-console-menu__icon" aria-hidden="true">
                  <FlowIcon name={item.icon} />
                </span>
              ) : null}
              <Text slot="label" className="ws-console-menu__text">
                <span>{item.label}</span>
                {item.detail ? <span className="ws-console-menu__detail">{item.detail}</span> : null}
              </Text>
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

export interface FlowSwitchProps {
  /** Names the setting: "Name". */
  label: string;
  isSelected: boolean;
  onChange?: (isSelected: boolean) => void;
  isDisabled?: boolean;
  /** The id of the text that says why it is off. */
  describedBy?: string;
}

/** An on-off setting that takes effect as a whole, drawn as a switch. */
export const FlowSwitch = ({ label, isSelected, onChange, isDisabled, describedBy }: FlowSwitchProps) => (
  <button type="button" role="switch" className="ws-console-switch" aria-label={label} aria-checked={isSelected} aria-describedby={describedBy} disabled={isDisabled} onClick={() => onChange?.(!isSelected)}>
    <span className="ws-console-switch__knob" aria-hidden="true" />
  </button>
);
