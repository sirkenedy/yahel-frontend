import { Button, Link } from 'react-aria-components';
import { useEffect, useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { moveFocus } from '../focus-modality';
import { FlowButton } from '../flow/flow-button';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

export interface AccountPageProps {
  title: string;
  /** Under the title. */
  lede?: string;
  /** Beside the title: an app's initials. */
  tile?: ReactNode;
  /** The way back, with its accessible name: "Back". */
  back?: { href: string; label: string };
  /** A change of this value puts focus back on the title, as after the control that had it went away. */
  focusKey?: unknown;
  children: ReactNode;
}

/** One page of the account: its title, focused when the page opens so a screen reader starts there, and its sections. */
export function AccountPage({ title, lede, tile, back, focusKey, children }: AccountPageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => moveFocus(heading.current), [title, focusKey]);
  return (
    <section className="ws-acct-page" aria-labelledby={titleId}>
      <div className="ws-acct-page__head" data-back={back ? true : undefined}>
        {back ? (
          <Link className="ws-acct__icon" href={back.href} aria-label={back.label}>
            <FlowIcon name="chevron-back" />
          </Link>
        ) : null}
        {tile}
        <h1 ref={heading} id={titleId} tabIndex={-1}>
          {title}
        </h1>
      </div>
      {lede ? <p className="ws-acct-page__lede">{lede}</p> : null}
      {children}
    </section>
  );
}

export interface AccountCardProps {
  title?: string;
  /** At the end of the title's line. */
  aside?: string;
  children: ReactNode;
}

export function AccountCard({ title, aside, children }: AccountCardProps) {
  return (
    <div className="ws-acct-card">
      {title ? (
        <div className="ws-acct-card__head">
          <h2>{title}</h2>
          {aside ? <span>{aside}</span> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export interface AccountRowProps {
  href: string;
  /** The app tile or icon before the title. Left out, the space stays, so the title lines up with its neighbours'. */
  tile?: ReactNode;
  /** Draws the tile as a tinted square, for a row that stands out: `warning` for recommendations, `success` when all is well. */
  tone?: 'warning' | 'success';
  title: string;
  detail?: ReactNode;
  tags?: ReactNode;
  /** `add` ends the row with a round plus, for something not set up yet; a chevron otherwise. */
  trailing?: 'chevron' | 'add';
  /** No tile and no space for one: for a list where no row has one, such as recent activity. */
  flush?: boolean;
  /** Keeps the tags beside the title on a phone too, as a flush row does, rather than under the detail. */
  tagsBeside?: boolean;
}

/** A row of a list that opens what it names. */
export function AccountRow({ href, tile, tone, title, detail, tags, trailing = 'chevron', flush = false, tagsBeside = false }: AccountRowProps) {
  return (
    <li>
      <Link className="ws-acct-row" href={href} data-flush={flush || undefined} data-tags-beside={tagsBeside || undefined}>
        {flush ? null : (
          <span className="ws-acct-row__tile" data-tone={tone}>
            {tile}
          </span>
        )}
        <span className="ws-acct-row__title">{title}</span>
        {detail ? <span className="ws-acct-row__detail">{detail}</span> : null}
        {tags ? <span className="ws-acct-row__tags">{tags}</span> : null}
        {trailing === 'add' ? (
          <span className="ws-acct-row__add">
            <FlowIcon name="plus" />
          </span>
        ) : (
          <FlowIcon name="chevron-forward" />
        )}
      </Link>
    </li>
  );
}

/** Rows in a card, with a hairline between them. */
export function AccountRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul className="ws-acct-card ws-acct-list" aria-label={label}>
      {children}
    </ul>
  );
}

/** Terms and their values in columns that wrap. */
export function AccountFacts({ items }: { items: readonly { term: string; value: ReactNode; mono?: boolean; wide?: boolean }[] }) {
  return (
    <dl className="ws-acct-facts">
      {items.map((item) => (
        <div key={item.term} data-wide={item.wide || undefined}>
          <dt>{item.term}</dt>
          <dd data-mono={item.mono || undefined}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A link inside a sentence: the words run with the text around them, in the link colour. Goes through the app's router. */
export function AccountInlineLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="ws-acct-inline-link" href={href}>
      {children}
    </Link>
  );
}

/** An action inside a sentence, drawn as `AccountInlineLink`: it opens something on this page, such as a dialog. */
export function AccountInlineButton({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <Button className="ws-acct-inline-link" onPress={onPress}>
      {children}
    </Button>
  );
}

/** A link to another site, opened beside this one: `href` must already be a checked web address. */
export function AccountExternalLink({ href, newTabLabel, children }: { href: string; newTabLabel: string; children: string }) {
  return (
    <a className="ws-acct-link" href={href} target="_blank" rel="noopener noreferrer">
      <FlowIcon name="external" />
      {children}
      <span className="ws-flow-hidden"> ({newTabLabel})</span>
    </a>
  );
}

export interface AccountAlertProps {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}

/** A warning about something the person should look at, with what they can do about it. */
export function AccountAlert({ title, children, actions }: AccountAlertProps) {
  return (
    <div className="ws-acct-alert" role="region" aria-label={title}>
      <span className="ws-acct-alert__icon">
        <FlowIcon name="warning" />
      </span>
      <div className="ws-acct-alert__body">
        <h2>{title}</h2>
        <p>{children}</p>
        <div className="ws-acct-alert__actions">{actions}</div>
      </div>
    </div>
  );
}

/** What a page says when it has nothing to show. */
export function AccountEmpty({ icon, title, children, action }: { icon: FlowIconName; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="ws-acct-card ws-acct-empty">
      <span className="ws-acct-empty__icon">
        <FlowIcon name={icon} />
      </span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

export interface AccountSearchProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

export function AccountSearch({ label, placeholder, value, onChange }: AccountSearchProps) {
  return (
    <div className="ws-acct-search">
      <FlowIcon name="search" />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export interface AccountChoice<Id extends string> {
  id: Id;
  label: string;
  isDisabled?: boolean;
}

export interface AccountTabsProps<Id extends string> {
  label: string;
  tabs: readonly AccountChoice<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
  /** The panel the tabs control. */
  children: ReactNode;
}

/** Tabs drawn as pills. Arrow keys move between them, Home and End go to the ends; only the chosen one is a tab stop. */
export function AccountTabs<Id extends string>({ label, tabs, selected, onSelect, children }: AccountTabsProps<Id>) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const usable = tabs.filter((tab) => !tab.isDisabled);
  const onKeyDown = (event: KeyboardEvent) => {
    const at = usable.findIndex((tab) => tab.id === selected);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const next = step ? usable[(at + step + usable.length) % usable.length] : event.key === 'Home' ? usable[0] : event.key === 'End' ? usable[usable.length - 1] : undefined;
    if (!next) return;
    event.preventDefault();
    onSelect(next.id);
    list.current?.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus();
  };
  return (
    <>
      {/* The keys are handled once for the list: each tab is a button. */}
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the tabs inside take focus */}
      <div ref={list} className="ws-acct-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${id}-${tab.id}`}
            data-id={tab.id}
            aria-selected={tab.id === selected}
            aria-controls={`${id}-panel`}
            tabIndex={tab.id === selected ? 0 : -1}
            disabled={tab.isDisabled}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} className="ws-acct-tabs__panel" role="tabpanel" aria-labelledby={`${id}-${selected}`}>
        {children}
      </div>
    </>
  );
}

export interface AccountFilterProps<Id extends string> {
  label: string;
  choices: readonly AccountChoice<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
}

/** Narrows a list to one kind: buttons that stay pressed, one at a time. */
export function AccountFilter<Id extends string>({ label, choices, selected, onSelect }: AccountFilterProps<Id>) {
  return (
    <div className="ws-acct-filter" role="group" aria-label={label}>
      {choices.map((choice) => (
        <button key={choice.id} type="button" aria-pressed={choice.id === selected} onClick={() => onSelect(choice.id)}>
          {choice.label}
        </button>
      ))}
    </div>
  );
}

/** How long after the action a second press of a double press can still arrive. */
const DOUBLE_PRESS = 500;

/**
 * Drops presses on the spot of the dialog's row of actions for the length of a double press, once the dialog has gone:
 * the second press of a double press lands where the first did, and must not reach what was drawn under it. The whole
 * row is covered, since the sheet on a phone moves as it closes. Presses elsewhere go through, and so does every press
 * once the person types: a press after typing is a new one, such as the page's own button under a phone's sheet.
 */
const swallowSecondPress = (actions: Element | null) => {
  const spot = actions?.getBoundingClientRect();
  if (!spot) return;
  const drop = (event: Event) => {
    if (!(event instanceof MouseEvent) || document.querySelector('.ws-acct-dialog[open]')) return;
    const near = event.clientX >= spot.left - 8 && event.clientX <= spot.right + 8 && event.clientY >= spot.top - 8 && event.clientY <= spot.bottom + 8;
    if (!near) return;
    event.preventDefault();
    event.stopPropagation();
  };
  const types = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'];
  const stop = () => {
    clearTimeout(timer);
    for (const type of types) document.removeEventListener(type, drop, true);
    for (const type of ['input', 'keydown']) document.removeEventListener(type, typed, true);
  };
  const typed = () => {
    if (!document.querySelector('.ws-acct-dialog[open]')) stop();
  };
  for (const type of types) document.addEventListener(type, drop, true);
  for (const type of ['input', 'keydown']) document.addEventListener(type, typed, true);
  const timer = setTimeout(stop, DOUBLE_PRESS);
};

/** Tab and Shift+Tab go round the dialog's controls rather than out to the browser. */
const keepFocusIn = (event: KeyboardEvent<HTMLDialogElement>) => {
  if (event.key !== 'Tab') return;
  const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])')];
  const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
  if (!edge || document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
};

export interface AccountDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  closeLabel: string;
  /** Left out for a dialog that only tells something: its one action then closes it ("Close"). */
  cancelLabel?: string;
  /** Repeats the title's verb: "Stop using", "Remove access". */
  confirmLabel: string;
  onConfirm: () => void;
  /** While the action runs: the button says so and ignores presses, and nothing else in the dialog can be pressed. */
  isPending?: boolean;
  pendingLabel?: string;
  /** What went wrong the last time, told inside the dialog; the action then reads `retryLabel`. */
  error?: string | null;
  retryLabel?: string;
  /** `danger` (the default) for an action that takes something away; `primary` for one that does not; `quiet` for "Not now". */
  tone?: 'danger' | 'primary' | 'quiet';
  /** Another way on, beside the action where Cancel would be: a link such as "Get backup codes". */
  secondary?: ReactNode;
  /** Fields the action needs, such as a password: focus starts in the first, and Enter in one confirms. */
  fields?: ReactNode;
  /** A way a step back in a dialog of several steps ("Back"), at the start of the actions' line. */
  leading?: ReactNode;
  /** `dialog` for steps of a task (setting something up), which is not a question even with Cancel. */
  role?: 'dialog';
}

/**
 * A question before something that takes access away, or (with no `cancelLabel`) a note with one action that closes it.
 * A native modal `alertdialog` (a `dialog` for a note): focus starts on Cancel and stays
 * inside, Escape closes it and gives focus back to what opened it, and a press outside does nothing. A sheet on a phone.
 * The red action is filled and there is a close button, as the account's boards and the console's dialog draw them.
 */
export function AccountDialog({ isOpen, onClose, title, children, closeLabel, cancelLabel, confirmLabel, onConfirm, isPending = false, pendingLabel, error, retryLabel, tone = 'danger', secondary, fields, leading, role }: AccountDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const close = () => {
    if (!isPending) onClose();
  };
  // The action runs once per press, even when a second press comes before the busy state is drawn; it can run
  // again once the last run has ended (to try again after a failure).
  const ran = useRef(false);
  const wasPending = useRef(isPending);
  useEffect(() => {
    if (wasPending.current && !isPending) ran.current = false;
    wasPending.current = isPending;
  }, [isPending]);
  const confirm = () => {
    if (ran.current) return;
    ran.current = true;
    swallowSecondPress(dialog.current?.querySelector('.ws-acct-dialog__actions') ?? null);
    onConfirm();
    // A press the caller turned down without starting (a field left empty) leaves the action ready for the next one.
    setTimeout(() => {
      if (!wasPending.current) ran.current = false;
    }, DOUBLE_PRESS);
  };
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen && !element.open) {
      ran.current = false;
      element.showModal();
      moveFocus(element.querySelector<HTMLElement>('.ws-acct-dialog__fields input') ?? element.querySelector<HTMLButtonElement>('.ws-acct-dialog__actions button'));
    }
    if (!isOpen && element.open) element.close();
  }, [isOpen]);
  return (
    <dialog
      ref={dialog}
      className="ws-acct-dialog"
      role={role ?? (fields || !cancelLabel ? 'dialog' : 'alertdialog')}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onKeyDown={keepFocusIn}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      {isOpen ? (
        <>
          <div className="ws-acct-dialog__head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="ws-acct__icon" aria-label={closeLabel} onClick={close} disabled={isPending}>
              <FlowIcon name="close" />
            </button>
          </div>
          <div id={textId} className="ws-acct-dialog__body">
            {children}
          </div>
          {fields ? (
            <form
              className="ws-acct-dialog__fields"
              noValidate
              // A press turned down for what was typed (a field left empty) may come again as soon as it is fixed.
              onInput={() => {
                if (!isPending) ran.current = false;
              }}
              onSubmit={(event) => {
                event.preventDefault();
                if (!isPending) confirm();
              }}
            >
              {fields}
              <button type="submit" hidden tabIndex={-1} />
            </form>
          ) : null}
          {error ? (
            <p className="ws-acct-dialog__error" role="alert">
              <FlowIcon name="alert" />
              {error}
            </p>
          ) : null}
          <div className="ws-acct-dialog__actions">
            {leading ? <span className="ws-acct-dialog__leading">{leading}</span> : null}
            {cancelLabel ? (
              <FlowButton variant="quiet" onPress={close} isDisabled={isPending}>
                {cancelLabel}
              </FlowButton>
            ) : null}
            {secondary}
            <FlowButton variant={tone} onPress={confirm} isPending={isPending} pendingLabel={pendingLabel}>
              {error && retryLabel ? retryLabel : confirmLabel}
            </FlowButton>
          </div>
        </>
      ) : null}
    </dialog>
  );
}
