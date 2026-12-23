import { Link } from 'react-aria-components';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

// The parts Security and sign-in reviews things with: devices by kind, security activity, the checkup's sections and
// the steps to find a lost phone (Yahel Account boards 34 to 45 and 63 to 79).

export interface AccountDisclosuresProps {
  label: string;
  children: ReactNode;
}

/** Sections in one card that open in place, each under a hairline. */
export function AccountDisclosures({ label, children }: AccountDisclosuresProps) {
  return (
    <ul className="ws-acct-card ws-acct-disclosures" aria-label={label}>
      {children}
    </ul>
  );
}

/** A section's mark: an icon on a tinted circle, or a step's number (a tick once done). */
export type AccountDisclosureMarker = { icon: FlowIconName; tone: 'warning' | 'success' | 'info' } | { step: number; state: 'current' | 'done' | 'todo'; doneLabel: string };

export interface AccountDisclosureProps {
  title: string;
  /** Under the title, in the header: what the section holds. */
  detail?: string;
  marker: AccountDisclosureMarker;
  isExpanded: boolean;
  onToggle: () => void;
  /** The chevron at the end of the header; steps leave it out, as the boards draw them. */
  indicator?: boolean;
  children: ReactNode;
}

/**
 * One section of `AccountDisclosures` (disclosure group, row variant): the whole header is a button that shows or hides
 * what is under it. Collapsed content is not rendered, so it is out of the focus order.
 */
export function AccountDisclosure({ title, detail, marker, isExpanded, onToggle, indicator = true, children }: AccountDisclosureProps) {
  const panelId = useId();
  return (
    <li className="ws-acct-disclosure" data-expanded={isExpanded || undefined}>
      <h2 className="ws-acct-disclosure__heading">
        <button type="button" className="ws-acct-disclosure__trigger" aria-expanded={isExpanded} aria-controls={panelId} onClick={onToggle}>
          {'icon' in marker ? (
            <span className="ws-acct-disclosure__icon" data-tone={marker.tone}>
              <FlowIcon name={marker.icon} />
            </span>
          ) : (
            <span className="ws-acct-disclosure__step" data-state={marker.state}>
              {marker.state === 'done' ? (
                <FlowIcon name="check" />
              ) : (
                <span aria-hidden="true">{marker.step}</span>
              )}
            </span>
          )}
          <span className="ws-acct-disclosure__text">
            <span className="ws-acct-disclosure__title">
              {title}
              {'step' in marker && marker.state === 'done' ? <span className="ws-flow-hidden"> ({marker.doneLabel})</span> : null}
            </span>
            {detail ? <span className="ws-acct-note">{detail}</span> : null}
          </span>
          {indicator ? (
            <span className="ws-acct-disclosure__chevron">
              <FlowIcon name="chevron-down" />
            </span>
          ) : null}
        </button>
      </h2>
      <div id={panelId} className="ws-acct-disclosure__panel" data-marker={'icon' in marker ? 'icon' : 'step'} hidden={!isExpanded}>
        {isExpanded ? children : null}
      </div>
    </li>
  );
}

export interface AccountExplainProps {
  label: string;
  /** The id of the note it shows. */
  controls: string;
  isExpanded: boolean;
  onToggle: () => void;
  /** An icon in place of the words, which then become its accessible name: `help` for a "?". */
  icon?: FlowIconName;
}

/** A question in a line ("What’s a session?") that shows or hides the note that answers it. */
export function AccountExplain({ label, controls, isExpanded, onToggle, icon }: AccountExplainProps) {
  return (
    <button type="button" className="ws-acct-explain" data-icon={icon ? true : undefined} aria-expanded={isExpanded} aria-controls={controls} aria-label={icon ? label : undefined} onClick={onToggle}>
      {icon ? <FlowIcon name={icon} /> : label}
    </button>
  );
}

/** The note an `AccountExplain` shows, on a tint. Not rendered while hidden. */
export function AccountExplainer({ id, isOpen, children }: { id: string; isOpen: boolean; children: ReactNode }) {
  return (
    <div id={id} className="ws-acct-explainer" hidden={!isOpen}>
      {isOpen ? children : null}
    </div>
  );
}

export interface AccountStatusProps {
  tone: 'accent' | 'warning' | 'success';
  icon?: FlowIconName;
  /** Drawn as a pill ("New"); plain words with an icon otherwise ("Your current session"). */
  pill?: boolean;
  children: ReactNode;
}

/** A short state beside or under a name: "Your current session", "Inactive for more than 270 days", "New". */
export function AccountStatus({ tone, icon, pill = false, children }: AccountStatusProps) {
  return (
    <span className="ws-acct-status" data-tone={tone} data-pill={pill || undefined}>
      {icon ? <FlowIcon name={icon} /> : null}
      {children}
    </span>
  );
}

export interface AccountDeviceGroupProps {
  icon: FlowIconName;
  title: string;
  /** Under the title: a question such as "What’s a session?". */
  action?: ReactNode;
  children: ReactNode;
}

/** One kind of device in a card: its icon and heading on one side, its devices (`AccountDeviceLink`) on the other. */
export function AccountDeviceGroup({ icon, title, action, children }: AccountDeviceGroupProps) {
  const titleId = useId();
  return (
    <section className="ws-acct-card ws-acct-devgroup" aria-labelledby={titleId}>
      <div className="ws-acct-devgroup__head">
        <span className="ws-acct-devgroup__icon">
          <FlowIcon name={icon} />
        </span>
        <span className="ws-acct-devgroup__title">
          <h2 id={titleId}>{title}</h2>
          {action}
        </span>
      </div>
      <ul className="ws-acct-devgroup__list" aria-labelledby={titleId}>
        {children}
      </ul>
    </section>
  );
}

export interface AccountDeviceLinkProps {
  href: string;
  title: string;
  /** Lines under the name: where, when, with what. Empty ones are left out. */
  lines: readonly (string | null)[];
  /** The last line: a state such as "Your current session". */
  status?: ReactNode;
}

/** A device in its group, opening its page. */
export function AccountDeviceLink({ href, title, lines, status }: AccountDeviceLinkProps) {
  return (
    <li>
      <Link className="ws-acct-devlink" href={href}>
        <span className="ws-acct-devlink__text">
          <span className="ws-acct-devlink__title">{title}</span>
          {lines.filter(Boolean).map((line, index) => (
            <span key={index}>{line}</span>
          ))}
          {status}
        </span>
        <FlowIcon name="chevron-forward" />
      </Link>
    </li>
  );
}

export interface AccountDeviceSummaryProps {
  icon: FlowIconName;
  /** In bold before the lines; left out where the page's title already names the device. */
  name?: string;
  lines: readonly ReactNode[];
  /** After the lines: a state, or a question that explains one of them. */
  children?: ReactNode;
  /** `large` for a device's own page, as its board draws it. */
  size?: 'large' | 'regular';
}

/** A device at the top of a card: its icon in a circle, its name, and what is known of it. */
export function AccountDeviceSummary({ icon, name, lines, children, size = 'regular' }: AccountDeviceSummaryProps) {
  return (
    <div className="ws-acct-devsum" data-size={size}>
      <span className="ws-acct-devsum__icon">
        <FlowIcon name={icon} />
      </span>
      <span className="ws-acct-devsum__text">
        {name ? <b>{name}</b> : null}
        {lines.map((line, index) => (
          <span key={index}>{line}</span>
        ))}
        {children}
      </span>
    </div>
  );
}

export interface AccountEventLinkProps {
  href: string;
  /** When it happened: "9:47 PM". */
  time: string;
  title: string;
  /** Beside the title: "New", "Check this". */
  tags?: ReactNode;
  place: string | null;
  /** The device's system: "macOS". */
  system: string | null;
}

/** One security event in a day's list, opening its page. */
export function AccountEventLink({ href, time, title, tags, place, system }: AccountEventLinkProps) {
  return (
    <li>
      <Link className="ws-acct-evlink" href={href}>
        <span className="ws-acct-evlink__time">{time}</span>
        <span className="ws-acct-evlink__main">
          <span className="ws-acct-evlink__title">{title}</span>
          {tags ? <span className="ws-acct-evlink__tags">{tags}</span> : null}
        </span>
        <span className="ws-acct-evlink__where">
          {place ? <span>{place}</span> : null}
          {system ? <span className="ws-acct-note">{system}</span> : null}
        </span>
        <FlowIcon name="chevron-forward" />
      </Link>
    </li>
  );
}

/** Things to act on, each on a tint of its own (an `AccountItem` per thing), as the checkup draws them. */
export function AccountTiles({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ws-acct-tiles" role="group" aria-label={label}>
      {children}
    </div>
  );
}
