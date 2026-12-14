import { Button, Checkbox, Dialog, DialogTrigger, Link, Menu, MenuItem, MenuTrigger, Popover, Text } from 'react-aria-components';
import { useCallback, useId, useLayoutEffect, useState } from 'react';
import type { ButtonProps, PopoverRenderProps, PressEvent } from 'react-aria-components';
import type { CSSProperties, ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleIcon } from './console-icon';
import type { ConsoleIconName } from './console-icon';

export interface SelectBoxProps {
  /** Names what ticking it selects: "Select Kofi Mensah". */
  label: string;
  isSelected: boolean;
  /** Some but not all of what it stands for are selected. */
  isIndeterminate?: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
}

/** A box that selects a row, or every row when some are already selected. React Aria's checkbox, so its ring follows the keyboard only. */
export function SelectBox({ label, isSelected, isIndeterminate = false, onChange, isDisabled }: SelectBoxProps) {
  return (
    <Checkbox className="ws-console-select" aria-label={label} isSelected={isSelected} isIndeterminate={isIndeterminate} onChange={onChange} isDisabled={isDisabled}>
      <span className="ws-console-select__box" aria-hidden="true">
        <FlowIcon name="check" />
      </span>
    </Checkbox>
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
  /** A unit that leads to its own page instead of being picked: drawn as a link with no mark, and never selected. */
  href?: string;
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
  /** Only the top level starts open, and the way down to a picked unit, so a long tree starts short. Otherwise every unit starts open. */
  startFolded?: boolean;
  /** Before a unit's name, such as the Guests unit's tile. */
  icon?: (unit: UnitTreeUnit) => ReactNode;
}

/** The organisation's units as a tree: each unit can be folded away, and picked alone or with others. */
export function UnitTree({ label, units, mode, selected, onChange, toggleLabel, note, startFolded, icon }: UnitTreeProps) {
  // What was opened or folded by hand. A unit folded by hand stays folded until it is opened again, or until a unit
  // inside it is picked, so the picked unit is never hidden.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const ids = new Set(units.map((unit) => unit.id));
  const parentOf = new Map(units.map((unit) => [unit.id, unit.parentId && ids.has(unit.parentId) ? unit.parentId : null]));
  const onTheWay = new Set<string>();
  for (const id of selected) for (let at = parentOf.get(id) ?? null; at && !onTheWay.has(at); at = parentOf.get(at) ?? null) onTheWay.add(at);
  const picked = selected.join(' ');
  const [pickedBefore, setPickedBefore] = useState(picked);
  if (picked !== pickedBefore) {
    setPickedBefore(picked);
    if ([...onTheWay].some((id) => closed.has(id))) setClosed(new Set([...closed].filter((id) => !onTheWay.has(id))));
  }
  const startsOpen = (unit: UnitTreeUnit, depth: number) => !startFolded || depth === 0 || onTheWay.has(unit.id);
  const childrenOf = (parentId: string | null) => units.filter((unit) => (unit.parentId && ids.has(unit.parentId) ? unit.parentId : null) === parentId);
  const pick = (id: string) => {
    if (mode === 'one') return onChange([id]);
    onChange(selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id]);
  };

  const contents = (unit: UnitTreeUnit) => (
    <>
      {unit.href ? null : icon?.(unit)}
      <span className="ws-console-tree__name" title={unit.name}>{unit.name}</span>
      {note?.(unit)}
      {unit.locked ? (
        <span className="ws-console-tree__lock" title={unit.locked}>
          <FlowIcon name="lock" />
          <span className="ws-console-hidden">{unit.locked}</span>
        </span>
      ) : null}
      {unit.count === undefined ? null : <span className="ws-console-tree__count">{unit.count}</span>}
    </>
  );

  const rows = (parentId: string | null, depth: number): ReactNode[] =>
    childrenOf(parentId).flatMap((unit) => {
      const inside = childrenOf(unit.id);
      const isOpen = !closed.has(unit.id) && (startsOpen(unit, depth) || opened.has(unit.id));
      const isPicked = selected.includes(unit.id);
      return [
        <div key={unit.id} className="ws-console-tree__row" style={{ paddingInlineStart: `calc((var(--ws-space-16) + var(--ws-space-2)) * ${depth})` }}>
          {inside.length ? (
            <Button
              className="ws-console-tree__toggle"
              aria-expanded={isOpen}
              aria-label={toggleLabel(unit.name, isOpen)}
              onPress={() => {
                const without = (set: ReadonlySet<string>) => new Set([...set].filter((id) => id !== unit.id));
                setOpened(isOpen ? without(opened) : new Set([...opened, unit.id]));
                setClosed(isOpen ? new Set([...closed, unit.id]) : without(closed));
              }}
            >
              <FlowIcon name="chevron-down" />
            </Button>
          ) : (
            <span className="ws-console-tree__spacer" />
          )}
          {unit.href ? (
            <Link className="ws-console-tree__unit" href={unit.href}>
              {/* A link row has no radio: its icon takes the radio's slot, so its name lines up with the other rows. */}
              <span className="ws-console-tree__mark" data-none={icon?.(unit) ? undefined : true} data-icon={icon?.(unit) ? true : undefined} aria-hidden="true">
                {icon?.(unit)}
              </span>
              {contents(unit)}
            </Link>
          ) : (
            <button type="button" role={mode === 'one' ? 'radio' : 'checkbox'} aria-checked={isPicked} className="ws-console-tree__unit" data-multi={mode === 'several' || undefined} onClick={() => pick(unit.id)}>
              <span className="ws-console-tree__mark" aria-hidden="true">
                <FlowIcon name="check" />
              </span>
              {contents(unit)}
            </button>
          )}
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
  /** `ink` (the default): the dark bar over a list. `inline`: the light bar at the top of a table in a card, the clear button first, as the resource page's outside bookers draw it. */
  look?: 'ink' | 'inline';
}

/** What can be done to the selected rows, shown while any are selected. */
export const BulkBar = ({ label, count, clearLabel, onClear, children, look }: BulkBarProps) => {
  const clear = (
    <Button className="ws-console-bulk__button ws-console-bulk__clear" aria-label={clearLabel} onPress={onClear}>
      <FlowIcon name="close" />
    </Button>
  );
  return (
    <div className="ws-console-bulk" role="toolbar" aria-label={label} data-look={look === 'inline' ? look : undefined}>
      {look === 'inline' ? clear : null}
      <span className="ws-console-bulk__count" aria-live="polite">
        {count}
      </span>
      {children}
      {look === 'inline' ? null : clear}
    </div>
  );
};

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

export interface BulkLinkProps {
  href: string;
  icon?: ConsoleIconName;
  children: ReactNode;
}

/** A link in the selection bar that looks like its buttons, such as Send email's `mailto:`. */
export const BulkLink = ({ href, icon, children }: BulkLinkProps) => (
  <Link className="ws-console-bulk__button" href={href}>
    {icon ? <ConsoleIcon name={icon} /> : null}
    {children}
  </Link>
);

export interface BulkButtonProps extends Omit<ButtonProps, 'className' | 'children'> {
  children: ReactNode;
  icon?: ConsoleIconName;
  tone?: 'danger';
  /** Why it is off, when it is. */
  reason?: string | null;
}

export const BulkButton = ({ children, icon, tone, reason, 'aria-describedby': describedBy, ...props }: BulkButtonProps) => {
  const why = useReason(reason, describedBy);
  return (
    <>
      <Button {...props} {...why.props} className="ws-console-bulk__button" data-tone={tone}>
        {icon ? <ConsoleIcon name={icon} /> : null}
        {children}
      </Button>
      {why.text}
    </>
  );
};

export interface QuickActionProps extends Omit<ButtonProps, 'className' | 'children'> {
  icon: ConsoleIconName;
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
          <ConsoleIcon name={icon} />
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
  icon?: ConsoleIconName;
  /** How far in it sits, for a tree such as units. */
  depth?: number;
  /** `danger`: a destructive action, drawn red. */
  tone?: 'danger';
}

export interface ConsoleMenuProps {
  /** The button's text; for `row`, its accessible name: "Actions for Support". */
  label: string;
  icon?: ConsoleIconName;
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
  // A mouse opens a menu as its button goes down, and lets go over an item to choose it. A sheet can rise under the
  // pointer, so it takes no pointer until that press ends, or the release would choose whatever it landed on.
  const [held, setHeld] = useState(false);
  const hold = (event: PressEvent) => {
    if (!sheet || (event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return;
    setHeld(true);
    const release = () => {
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      setTimeout(() => setHeld(false));
    };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
  };
  return (
    <MenuTrigger isOpen={open} onOpenChange={setOpen}>
      {look === 'row' ? (
        <Button className="ws-console-iconbutton ws-console-rowmenu" aria-label={label} isDisabled={isDisabled} onPressStart={hold}>
          <ConsoleIcon name={icon ?? 'more'} />
        </Button>
      ) : (
        <Button className={look === 'bulk' ? 'ws-console-bulk__button' : 'ws-flow-button ws-flow-button--quiet ws-flow-button--small'} isDisabled={isDisabled} isPending={isPending} aria-label={accessibleName} onPressStart={hold}>
          {icon ? <ConsoleIcon name={icon} /> : null}
          {label}
          {look === 'bulk' ? null : (
            <span className="ws-console-menu__chevron">
              <FlowIcon name="chevron-down" />
            </span>
          )}
        </Button>
      )}
      {open && sheet ? <div className="ws-console-menu-scrim" aria-hidden="true" /> : null}
      <Popover className="ws-console-menu" placement="bottom end" data-wide={wide || undefined} data-sheet={sheet || undefined} data-held={held || undefined}>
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
            <MenuItem key={item.id} id={item.id} className="ws-console-menu__item" textValue={item.label} data-depth={item.depth || undefined} data-tone={item.tone} style={item.depth ? ({ '--depth': item.depth } as CSSProperties) : undefined}>
              {selectedId === undefined ? null : (
                <span className="ws-console-menu__check" aria-hidden="true">
                  {item.id === selectedId ? <FlowIcon name="check" /> : null}
                </span>
              )}
              {item.icon ? (
                <span className="ws-console-menu__icon" aria-hidden="true">
                  <ConsoleIcon name={item.icon} />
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

export interface ToggleChipProps {
  /** The visible words: "TV screen". */
  children: ReactNode;
  /** A second, quieter line or word after the name, such as "Group". */
  detail?: string;
  isSelected: boolean;
  onChange: (isSelected: boolean) => void;
  isDisabled?: boolean;
}

/** One of several things that can each be on or off, drawn as a pill with a tick: a resource's features. A native toggle button. */
export const ToggleChip = ({ children, detail, isSelected, onChange, isDisabled }: ToggleChipProps) => (
  <button type="button" className="ws-console-toggle-chip" aria-pressed={isSelected} disabled={isDisabled} onClick={() => onChange(!isSelected)}>
    <span className="ws-console-toggle-chip__tick" aria-hidden="true">
      <FlowIcon name="check" />
    </span>
    <span>{children}</span>
    {detail ? <>{' '}<span className="ws-console-toggle-chip__detail">{detail}</span></> : null}
  </button>
);

export interface FoldButtonProps {
  /** Says what it shows or hides: "Show states in Nigeria". */
  label: string;
  isExpanded: boolean;
  onToggle: () => void;
  /** The page's own look for it. */
  className: string;
}

/** The chevron that opens or closes a branch of a tree the page draws itself. React Aria's button, so its ring follows the keyboard only. */
export const FoldButton = ({ label, isExpanded, onToggle, className }: FoldButtonProps) => (
  <Button className={className} aria-label={label} aria-expanded={isExpanded} onPress={onToggle}>
    <FlowIcon name="chevron-forward" />
  </Button>
);

export interface ConsolePopoverProps {
  /** What the button shows: the current choice, such as "All buildings · 30 buildings". */
  trigger: ReactNode;
  /** The button's accessible name when what it shows is a value: "Building: Marina HQ". */
  triggerLabel?: string;
  icon?: ConsoleIconName;
  /** Names the panel that opens: "Choose buildings". */
  title: string;
  /** A short heading the phone's sheet shows above a `pill` panel, as the boards draw it: "Buildings". Wider screens don't show it. */
  heading?: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Drawn as chosen, as a filter in use is. */
  isActive?: boolean;
  /** `field`: as wide as a form field. `pill`: a filter button. */
  look?: 'pill' | 'field';
  isInvalid?: boolean;
  children: ReactNode;
}

type PlacementAxis = NonNullable<PopoverRenderProps['placement']>;

interface SideLockProps {
  side: PlacementAxis | null;
  onLock: (side: PlacementAxis | null) => void;
}

/** Records the side the panel opened on, and lets it go when the panel closes. */
function SideLock({ side, onLock }: SideLockProps) {
  useLayoutEffect(() => {
    if (side) onLock(side);
  }, [side, onLock]);
  useLayoutEffect(() => () => onLock(null), [onLock]);
  return null;
}

/**
 * A button that opens a small panel of its own beside it, for a choice too rich for a menu: a tree with a search.
 * Escape or pressing outside closes it. The panel opens below the button, or above it when there is no room below,
 * and stays on that side while it is open: what grows inside it scrolls, so it never jumps or splits. On a phone it
 * rises from the bottom of the screen as a sheet.
 */
export function ConsolePopover({ trigger, triggerLabel, icon, title, heading, isOpen, onOpenChange, isActive, look = 'pill', isInvalid, children }: ConsolePopoverProps) {
  const [side, setSide] = useState<PlacementAxis | null>(null);
  const lock = useCallback((next: PlacementAxis | null) => setSide((before) => (next === null ? null : (before ?? next))), []);
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <Button className="ws-console-popover-trigger" data-look={look} data-active={isActive || undefined} data-invalid={isInvalid || undefined} aria-label={triggerLabel}>
        {icon ? <ConsoleIcon name={icon} /> : null}
        <span className="ws-console-popover-trigger__text">{trigger}</span>
        <span className="ws-console-popover-trigger__chevron">
          <FlowIcon name="chevron-down" />
        </span>
      </Button>
      {isOpen && look === 'pill' ? <div className="ws-console-menu-scrim" aria-hidden="true" /> : null}
      <Popover className="ws-console-popover" placement={side === 'top' ? 'top start' : 'bottom start'} shouldFlip={!side} offset={6} data-look={look}>
        {({ placement }) => (
          <>
            <SideLock side={placement} onLock={lock} />
            <Dialog className="ws-console-popover__dialog" aria-label={title}>
              {heading ? (
                <span className="ws-console-popover__heading" aria-hidden="true">
                  {heading}
                </span>
              ) : null}
              {children}
            </Dialog>
          </>
        )}
      </Popover>
    </DialogTrigger>
  );
}

export interface ConsoleSwitcherProps {
  /** What the switcher picks, for assistive technology: "Sections", "Applies to". */
  label: string;
  /** What is picked now. */
  name: string;
  /** Before the name, such as a unit's tile. */
  leading?: ReactNode;
  /** After the name, such as a count or a kind. */
  extra?: ReactNode;
  /** The link-coloured word at the end: "Sections", "Change". */
  more: string;
  isOpen: boolean;
  /** Opens the sheet that lists the choices. */
  onOpen: () => void;
  /** The caller's own class, for when it shows. */
  className?: string;
}

/**
 * On a phone, the button that stands in for a page's tabs or side panel and opens them as a sheet. It stays at the top
 * as the page scrolls, over the console's bar, where the page's header was.
 */
export function ConsoleSwitcher({ label, name, leading, extra, more, isOpen, onOpen, className }: ConsoleSwitcherProps) {
  return (
    <div className={className ? `ws-console-switcher ${className}` : 'ws-console-switcher'}>
      <button type="button" className="ws-console-switcher__button" aria-haspopup="dialog" aria-expanded={isOpen} onClick={onOpen}>
        <span className="ws-console-hidden">{`${label}: `}</span>
        <span className="ws-console-switcher__value">
          {leading}
          <span className="ws-console-switcher__name">{name}</span>
          {extra}
        </span>
        <span className="ws-console-switcher__more">{more}</span>
        <FlowIcon name="chevron-down" />
      </button>
    </div>
  );
}
