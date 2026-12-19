import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { encode } from 'uqr';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';

/**
 * A QR code drawn on the page from `value`, dark on white in every theme so any camera reads it. Nothing leaves the
 * browser: the code is worked out here, never fetched from a service.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const { data } = encode(value, { ecc: 'M', border: 2 });
    const cells = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')));
    return { size: data.length, path: cells.join('') };
  }, [value]);
  return (
    <svg className="ws-acct-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} />
      <path d={path} />
    </svg>
  );
}

export interface AccountStepsProps {
  label: string;
  steps: readonly string[];
  /** The step shown, from 0; those before it are done. */
  current: number;
  /** Read after a done step's name: "done". */
  doneLabel: string;
}

/** Where a short set-up is: its steps in a row, the done ones ticked and the current one marked. */
export function AccountSteps({ label, steps, current, doneLabel }: AccountStepsProps) {
  return (
    <ol className="ws-acct-steps" aria-label={label}>
      {steps.map((step, index) => (
        <li key={step} data-state={index < current ? 'done' : index === current ? 'current' : 'todo'} aria-current={index === current ? 'step' : undefined}>
          <span className="ws-acct-steps__mark" aria-hidden="true">
            {index < current ? <FlowIcon name="check" /> : index + 1}
          </span>
          {step}
          {index < current ? <span className="ws-flow-hidden"> ({doneLabel})</span> : null}
        </li>
      ))}
    </ol>
  );
}

export interface AccountGroupProps {
  title: string;
  /** At the end of the heading's line. */
  aside?: ReactNode;
  /** Under the heading. */
  lede?: string;
  children: ReactNode;
}

/** A group of cards under a heading of its own, as the overview pages draw them. */
export function AccountGroup({ title, aside, lede, children }: AccountGroupProps) {
  return (
    <div className="ws-acct-section">
      <div className="ws-acct-section__head">
        <h2>{title}</h2>
        {aside ? <span>{aside}</span> : null}
      </div>
      {lede ? <p className="ws-acct-note">{lede}</p> : null}
      {children}
    </div>
  );
}

export interface AccountItemProps {
  icon?: FlowIconName;
  title: ReactNode;
  detail?: ReactNode;
  /** At the end of the line: a button. */
  action?: ReactNode;
}

/** One thing in a card, with what it is, a line about it and what can be done to it. */
export function AccountItem({ icon, title, detail, action }: AccountItemProps) {
  return (
    <div className="ws-acct-item">
      {icon ? (
        <span className="ws-acct-item__icon">
          <FlowIcon name={icon} />
        </span>
      ) : null}
      <span className="ws-acct-item__text">
        <span className="ws-acct-item__title">{title}</span>
        {detail ? <span className="ws-acct-note">{detail}</span> : null}
      </span>
      {action}
    </div>
  );
}

/** A line of advice with an icon before it. */
export function AccountNote({ icon = 'info', children }: { icon?: FlowIconName; children: ReactNode }) {
  return (
    <p className="ws-acct-tip">
      <FlowIcon name={icon} />
      <span>{children}</span>
    </p>
  );
}

/** Short points, each ticked. */
export function AccountChecks({ items }: { items: readonly string[] }) {
  return (
    <ul className="ws-acct-checks">
      {items.map((item) => (
        <li key={item}>
          <FlowIcon name="check" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/** One-time codes in two columns, easy to copy by hand. */
export function AccountCodes({ label, codes }: { label: string; codes: readonly string[] }) {
  return (
    <ul className="ws-acct-codes" aria-label={label}>
      {codes.map((code) => (
        <li key={code}>{code}</li>
      ))}
    </ul>
  );
}

/** The large icon tile at the top of an explaining card. */
export function AccountHero({ icon, tone }: { icon: FlowIconName; tone?: 'success' }) {
  return (
    <span className="ws-acct-hero" data-tone={tone}>
      <FlowIcon name={icon} />
    </span>
  );
}
