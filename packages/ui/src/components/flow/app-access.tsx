import { Button } from 'react-aria-components';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { faceTone } from './account';
import { BrandEmblem } from './brand-mark';
import { FlowButton } from './flow-button';
import { FlowIcon } from './flow-icon';
import type { FlowIconName } from './flow-icon';
import type { FlowTone } from './feedback';

export interface AppTileProps {
  name: string;
  /** `row`: the size of a list row's tile. */
  size?: 'regular' | 'small' | 'row';
  /** Picks one of six colours for the tile, the same for the same key everywhere: the app's client id. Without it the tile is ink. */
  toneKey?: string;
}

/** How many colours an app's tile can take (`app-access.css`, `.ws-flow-app[data-tone]`). */
const APP_TONES = 6;

/** Two letters for an app: its first two words' first letters, or the capitals of a single word ("StudyHub" is SH). */
export const appInitials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words.map((word) => word.charAt(0)) : (words[0]?.match(/\p{Lu}/gu) ?? [words[0]?.charAt(0) ?? '']);
  return letters.slice(0, 2).join('').toUpperCase();
};

/** An outside app's initials in a rounded square. Decorative: its name is always written beside it. */
export function AppTile({ name, size = 'regular', toneKey }: AppTileProps) {
  return (
    <span className={`ws-flow-app${size === 'regular' ? '' : ` ws-flow-app--${size}`}`} data-tone={toneKey === undefined ? undefined : faceTone(toneKey, APP_TONES)} aria-hidden="true" translate="no">
      {appInitials(name)}
    </span>
  );
}

export interface AppHandshakeProps {
  app: AppTileProps;
  /** The app's tile beside a spinner, while the person is being sent to it. */
  isWaiting?: boolean;
}

/** The app and Yahel side by side, joined by three dots: who is asking whom. */
export function AppHandshake({ app, isWaiting = false }: AppHandshakeProps) {
  return (
    <div className="ws-flow-handshake">
      <AppTile {...app} />
      {isWaiting ? (
        <span className="ws-flow-handshake__spinner" aria-hidden="true" />
      ) : (
        <>
          <span className="ws-flow-handshake__dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span className="ws-flow-app ws-flow-app--yahel" aria-hidden="true">
            <BrandEmblem />
          </span>
        </>
      )}
    </div>
  );
}

export interface AppNameButtonProps {
  onPress: () => void;
  children: ReactNode;
}

/** The app's name written as a link inside a sentence or a heading; it opens the app's details. */
export function AppNameButton({ onPress, children }: AppNameButtonProps) {
  return (
    <Button className="ws-flow-app-name" onPress={onPress} aria-haspopup="dialog">
      {children}
    </Button>
  );
}

export interface FlowTagProps {
  /** `neutral`: a state that is neither good nor a warning ("2-Step Verification is off"). */
  tone: Extract<FlowTone, 'success' | 'warning' | 'danger'> | 'neutral';
  /** Repeats the tone without colour; left out where the words alone say it ("Not verified"). */
  icon?: FlowIconName;
  children: ReactNode;
}

/** A few words in a coloured pill that say what something is: "Checked by Yahel". The icon repeats it without colour. */
export function FlowTag({ tone, icon, children }: FlowTagProps) {
  return (
    <span className="ws-flow-tag" data-tone={tone}>
      {icon ? <FlowIcon name={icon} /> : null}
      {children}
    </span>
  );
}

/** The heading's companions on one line, wrapping when it must: whose account, and what the app is. */
export function FlowIdentityRow({ children }: { children: ReactNode }) {
  return <div className="ws-flow-identity">{children}</div>;
}

export interface ScopeItem {
  id: string;
  title: string;
  detail?: string | null;
  icon: FlowIconName;
}

export interface ScopeListProps {
  /** Over the list: "Choose what Kanban Cloud can use". */
  heading: string;
  /** Names the list, for example "Permissions". */
  label: string;
  scopes: readonly ScopeItem[];
  /** With boxes to tick: the ticked ids and the way to change them. Without, the list only says what the app gets. */
  selection?: { selected: readonly string[]; onChange: (selected: string[]) => void; selectAllLabel: string } | null;
  /** Under the list: a hint about what is ticked. */
  children?: ReactNode;
}

/** What an app asks to use, one row each with its icon. With more than one, each row is a box to tick, and "Select all" ticks them all. */
export function ScopeList({ heading, label, scopes, selection = null, children }: ScopeListProps) {
  const row = (scope: ScopeItem) => (
    <>
      <span className="ws-flow-choice__icon" aria-hidden="true">
        <FlowIcon name={scope.icon} />
      </span>
      <span className="ws-flow-scope__text">
        <span className="ws-flow-scope__title">{scope.title}</span>
        {scope.detail ? <span className="ws-flow-scope__detail">{scope.detail}</span> : null}
      </span>
    </>
  );
  if (!selection) {
    return (
      <div className="ws-flow-scopes-block">
        <h2>{heading}</h2>
        <ul className="ws-flow-scopes" aria-label={label}>
          {scopes.map((scope) => (
            <li key={scope.id} className="ws-flow-scope">
              {row(scope)}
            </li>
          ))}
        </ul>
        {children}
      </div>
    );
  }
  const ticked = scopes.filter((scope) => selection.selected.includes(scope.id)).map((scope) => scope.id);
  const all = ticked.length === scopes.length;
  return (
    <div className="ws-flow-scopes-block">
      <h2>{heading}</h2>
      <ScopeCheck className="ws-flow-scope ws-flow-scope--all" isSelected={all} isIndeterminate={ticked.length > 0 && !all} onChange={(on) => selection.onChange(on ? scopes.map((scope) => scope.id) : [])}>
        <span className="ws-flow-scope__title">{selection.selectAllLabel}</span>
      </ScopeCheck>
      <ul className="ws-flow-scopes" aria-label={label}>
        {scopes.map((scope) => (
          <li key={scope.id}>
            <ScopeCheck className="ws-flow-scope" isSelected={ticked.includes(scope.id)} onChange={(on) => selection.onChange(on ? [...ticked, scope.id] : ticked.filter((id) => id !== scope.id))}>
              {row(scope)}
            </ScopeCheck>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

interface ScopeCheckProps {
  className: string;
  isSelected: boolean;
  isIndeterminate?: boolean;
  onChange: (isSelected: boolean) => void;
  children: ReactNode;
}

/** A native box over the whole row, as `FlowCheckbox` is; "mixed" is set on the element, which has no attribute for it. */
function ScopeCheck({ className, isSelected, isIndeterminate = false, onChange, children }: ScopeCheckProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.indeterminate = isIndeterminate;
  }, [isIndeterminate]);
  return (
    <label className={className}>
      <input ref={input} type="checkbox" checked={isSelected} onChange={(event) => onChange(event.target.checked)} />
      {children}
      <span className="ws-flow-scope__box" aria-hidden="true">
        <FlowIcon name="check" />
        <span className="ws-flow-scope__dash" />
      </span>
    </label>
  );
}

export interface FlowShareListProps {
  /** What the list is: "If you continue, Yahel shares this with Kanban Cloud:". */
  intro: string;
  items: readonly { icon: FlowIconName; text: ReactNode }[];
}

/** A card listing what an app will get, one line each with its icon. */
export function FlowShareList({ intro, items }: FlowShareListProps) {
  return (
    <div className="ws-flow-share">
      <p className="ws-flow-share__intro">{intro}</p>
      <ul className="ws-flow-share__list">
        {items.map((item, index) => (
          <li key={index}>
            <FlowIcon name={item.icon} />
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface FlowHintProps {
  icon?: FlowIconName;
  /** Read out when it changes, for a hint that answers what the person just did. */
  isLive?: boolean;
  children: ReactNode;
}

/** A quiet line under a control, with a small icon. */
export function FlowHint({ icon = 'info', isLive = false, children }: FlowHintProps) {
  return (
    <p className="ws-flow-hint" role={isLive ? 'status' : undefined}>
      <FlowIcon name={icon} />
      <span>{children}</span>
    </p>
  );
}

/** A line of small text closing on a fixed-width code: "Error 400: redirect_uri_mismatch". */
export function FlowErrorCode({ label, code }: { label: string; code: string }) {
  return (
    <p className="ws-flow-error-code">
      {label} <span translate="no">{code}</span>
    </p>
  );
}

export interface FlowDisclosureProps {
  title: string;
  /** A decorative icon before the title. */
  icon?: FlowIconName;
  /** The tone of that icon. */
  tone?: Extract<FlowTone, 'success' | 'info'>;
  defaultExpanded?: boolean;
  children: ReactNode;
}

/** A card whose title shows or hides what is under it. */
export function FlowDisclosure({ title, icon, tone, defaultExpanded = false, children }: FlowDisclosureProps) {
  const [isExpanded, setExpanded] = useState(defaultExpanded);
  const panelId = useId();
  return (
    <div className="ws-flow-disclosure" data-expanded={isExpanded || undefined}>
      <h2 className="ws-flow-disclosure__heading">
        <button type="button" className="ws-flow-disclosure__trigger" aria-expanded={isExpanded} aria-controls={panelId} onClick={() => setExpanded(!isExpanded)}>
          {icon ? (
            <span className="ws-flow-disclosure__icon" data-tone={tone}>
              <FlowIcon name={icon} />
            </span>
          ) : null}
          <span className="ws-flow-disclosure__title">{title}</span>
          <span className="ws-flow-disclosure__chevron">
            <FlowIcon name="chevron-down" />
          </span>
        </button>
      </h2>
      <div id={panelId} className="ws-flow-disclosure__panel" data-icon={icon ? true : undefined} hidden={!isExpanded}>
        {children}
      </div>
    </div>
  );
}

export interface FlowFactListProps {
  items: readonly { label: string; value: ReactNode; isCode?: boolean }[];
}

/** Short labelled facts, label and value side by side. */
export function FlowFactList({ items }: FlowFactListProps) {
  return (
    <dl className="ws-flow-factlist">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd data-code={item.isCode || undefined} translate={item.isCode ? 'no' : undefined}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface AppDetailsDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  app: AppTileProps;
  /** Whether Yahel has checked the app, as a tag under its name. */
  tag: ReactNode;
  closeLabel: string;
  /** A line under the facts. */
  note?: string;
  children: ReactNode;
}

/**
 * Who makes an app, in a dialog over the step; a sheet from the bottom on a phone. A native modal `dialog`: the browser
 * keeps focus inside it, closes it with Escape and gives focus back to what opened it.
 */
export function AppDetailsDialog({ isOpen, onOpenChange, app, tag, closeLabel, note, children }: AppDetailsDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
  }, [isOpen]);
  const close = () => onOpenChange(false);
  return (
    <dialog
      ref={dialog}
      className="ws-flow-dialog"
      aria-labelledby={titleId}
      onClose={close}
    >
      {isOpen ? (
        <div className="ws-flow-dialog__body">
          <div className="ws-flow-dialog__head">
            <AppTile {...app} size="small" />
            <div className="ws-flow-dialog__title">
              <h2 id={titleId}>{app.name}</h2>
              {tag}
            </div>
            <FlowButton variant="round" aria-label={closeLabel} onPress={close}>
              <FlowIcon name="close" />
            </FlowButton>
          </div>
          {children}
          {note ? <p className="ws-flow-dialog__note">{note}</p> : null}
          <div className="ws-flow-dialog__actions">
            <FlowButton variant="quiet" onPress={close}>
              {closeLabel}
            </FlowButton>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

/** The large icon of a screen that stops the person, in a rounded square: a warning, a block, an error. */
export function FlowStateIcon({ tone, icon }: { tone: FlowTone; icon: FlowIconName }) {
  return (
    <span className="ws-flow-state__icon ws-flow-state__icon--tile" data-tone={tone}>
      <FlowIcon name={icon} />
    </span>
  );
}

/** Small print in the step's own voice, with its links underlined. */
export function FlowFinePrint({ children }: { children: ReactNode }) {
  return <p className="ws-flow-fineprint">{children}</p>;
}

/** A short titled paragraph: "Make sure you trust Kanban Cloud". */
export function FlowAside({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ws-flow-trust">
      <h2>{title}</h2>
      <FlowFinePrint>{children}</FlowFinePrint>
    </div>
  );
}

/**
 * Cancel and Continue at the end of the line, the primary last; stacked with the primary on top on a phone.
 * `spread` puts a link at the start and the actions at the end: "Advanced" and "Back to safety".
 */
export function FlowEndActions({ spread = false, children }: { spread?: boolean; children: ReactNode }) {
  return (
    <div className="ws-flow-step__actions ws-flow-app-actions" data-spread={spread || undefined}>
      {children}
    </div>
  );
}
