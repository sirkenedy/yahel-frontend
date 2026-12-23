import { Button } from 'react-aria-components';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { encode } from 'uqr';
import { AccountFace } from '../flow/account';
import { CodeInput } from '../flow/code-input';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';
import { AccountDialog } from './account-parts';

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
  /** Draws the icon on a tinted circle: `success` for something that is on. */
  iconTone?: 'success' | 'warning';
  title: ReactNode;
  detail?: ReactNode;
  /** A line of advice under the detail, with its own icon: a security delay. */
  note?: { icon: FlowIconName; text: ReactNode };
  /** At the end of the line: a button, or a few `AccountIconButton`s. */
  action?: ReactNode;
}

/** One thing in a card, with what it is, a line about it and what can be done to it. */
export function AccountItem({ icon, iconTone, title, detail, note, action }: AccountItemProps) {
  return (
    <div className="ws-acct-item">
      {icon ? (
        <span className="ws-acct-item__icon" data-tone={iconTone}>
          <FlowIcon name={icon} />
        </span>
      ) : null}
      <span className="ws-acct-item__text">
        <span className="ws-acct-item__title">{title}</span>
        {detail ? <span className="ws-acct-note">{detail}</span> : null}
        {note ? (
          <span className="ws-acct-tip" data-tone="accent">
            <FlowIcon name={note.icon} />
            <span>{note.text}</span>
          </span>
        ) : null}
      </span>
      {action}
    </div>
  );
}

/** A button that is only an icon, such as Remove or Edit on an item's line. `label` names it for assistive technology. */
export function AccountIconButton({ icon, label, onPress, isDisabled }: { icon: FlowIconName; label: string; onPress: () => void; isDisabled?: boolean }) {
  return (
    <Button className="ws-acct__icon" aria-label={label} onPress={onPress} isDisabled={isDisabled}>
      <FlowIcon name={icon} />
    </Button>
  );
}

/** A part of a card under its own heading, a line between it and the part before: "Other numbers Yahel can use". */
export function AccountCardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="ws-acct-card__section">
      <h2>{title}</h2>
      {children}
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

const illustrations = {
  /** 2-Step Verification: a shield with a lock. */
  shield: (
    <>
      <circle className="ws-acct-art__tint" cx="100" cy="72" r="58" />
      <path className="ws-acct-art__accent" d="M100 26l34 14v24c0 22-14 40-34 48-20-8-34-26-34-48V40z" />
      <path className="ws-acct-art__pale" d="M100 36l26 10v18c0 17-11 31-26 38z" />
      <rect className="ws-acct-art__paper" x="86" y="58" width="28" height="22" rx="5" />
      <path className="ws-acct-art__shackle" d="M92 58v-6a8 8 0 0 1 16 0v6" />
      <circle className="ws-acct-art__accent" cx="100" cy="69" r="3.2" />
      <circle className="ws-acct-art__warm" cx="38" cy="40" r="7" />
      <circle className="ws-acct-art__fresh" cx="162" cy="104" r="9" />
      <path className="ws-acct-art__spark" d="M150 30l4 8 8 4-8 4-4 8-4-8-8-4 8-4z" />
    </>
  ),
  /** A phone with a code on it and an alert beside it: the phones a code is sent to. */
  phone: (
    <>
      <circle className="ws-acct-art__tint" cx="100" cy="72" r="58" />
      <rect className="ws-acct-art__pale" x="78" y="20" width="44" height="104" rx="9" />
      <rect className="ws-acct-art__line" x="78" y="20" width="44" height="104" rx="9" />
      <path className="ws-acct-art__line" d="M94 114h12" />
      <rect className="ws-acct-art__accent" x="104" y="38" width="62" height="28" rx="14" />
      <circle className="ws-acct-art__paper" cx="120" cy="52" r="3.6" />
      <circle className="ws-acct-art__paper" cx="135" cy="52" r="3.6" />
      <circle className="ws-acct-art__paper" cx="150" cy="52" r="3.6" />
      <rect className="ws-acct-art__warm" x="40" y="80" width="50" height="22" rx="11" />
      <path className="ws-acct-art__spark" d="M58 96a7 7 0 0 1 14 0z" />
      <path className="ws-acct-art__line" d="M150 22l-4 6M160 28l-6 3" />
    </>
  ),
};

export type AccountIllustrationName = keyof typeof illustrations;

/** A decorative drawing beside a page's introduction, in the theme's own colours. Hidden from assistive technology. */
export function AccountIllustration({ name }: { name: AccountIllustrationName }) {
  return (
    <svg className="ws-acct-art" viewBox="0 0 200 140" aria-hidden="true">
      {illustrations[name]}
    </svg>
  );
}

/** A page's introduction: its words, and a drawing beside them (above them on a phone). */
export function AccountIntro({ illustration, children }: { illustration: AccountIllustrationName; children: ReactNode }) {
  return (
    <div className="ws-acct-intro">
      <div className="ws-acct-intro__text">{children}</div>
      <AccountIllustration name={illustration} />
    </div>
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

/** Whose account it is, as "Confirm it's you" shows it. */
export interface ConfirmPerson {
  name: string;
  email: string;
}

/** The account's face, name and address, as "Confirm it's you" shows them above the password. */
export function ConfirmPersonRow({ person }: { person: ConfirmPerson }) {
  return (
    <div className="ws-acct-person">
      <AccountFace name={person.name} email={person.email} />
      <span>
        <b>{person.name}</b>
        <span className="ws-acct-note">{person.email}</span>
      </span>
    </div>
  );
}

export interface AccountCodeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** Where the code went: "We sent a 6-digit code to …". */
  children: ReactNode;
  /** The one label for the whole code: "6-digit code". */
  codeLabel: string;
  code: string;
  onCodeChange: (code: string) => void;
  /** What is wrong with the code; it marks the boxes invalid. */
  codeError?: string;
  /** Under the boxes: "Send a new code". */
  resend?: ReactNode;
  closeLabel: string;
  cancelLabel: string;
  confirmLabel: string;
  pendingLabel: string;
  isPending: boolean;
  /** A failure that isn't the code's own (the connection), told above the actions. */
  error?: string | null;
  onConfirm: () => void;
}

/** "Enter the code": a code sent somewhere, typed in six boxes; the last digit typed sends it. */
export function AccountCodeDialog({ codeLabel, code, onCodeChange, codeError, resend, children, ...dialog }: AccountCodeDialogProps) {
  return (
    <AccountDialog
      {...dialog}
      tone="primary"
      fields={
        <>
          <CodeInput label={codeLabel} value={code} onChange={onCodeChange} error={codeError} isDisabled={dialog.isPending} />
          {resend}
        </>
      }
    >
      {children}
    </AccountDialog>
  );
}
