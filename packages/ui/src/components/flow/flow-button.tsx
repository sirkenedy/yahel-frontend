import { Button as AriaButton, Link } from 'react-aria-components';
import type { ButtonProps as AriaButtonProps, LinkProps as AriaLinkProps } from 'react-aria-components';
import type { ReactNode, Ref } from 'react';
import { FlowIcon } from './flow-icon';
import type { FlowIconName } from './flow-icon';

/**
 * `primary`: the one indigo action of the screen. `quiet`: the outlined action beside it.
 * `field`: a full-width outlined action the height of a field. `link`: a text action.
 * `round`: an icon-only control; give it an `aria-label`. `destructive`: a small action that removes something.
 * `chip`: a small pill that fills in a suggestion. `ink`: a filled dark confirmation. `danger`: a filled red confirmation that removes.
 */
export type FlowButtonVariant = 'primary' | 'quiet' | 'field' | 'link' | 'round' | 'destructive' | 'chip' | 'ink' | 'danger';

/** `small`: 40 px tall, for a row of secondary page actions beside the primary one. `pill`: 32 px, a control inside a line of text. */
export type FlowButtonSize = 'regular' | 'small' | 'pill';

const className = (variant: FlowButtonVariant, size: FlowButtonSize = 'regular') => `ws-flow-button ws-flow-button--${variant}${size === 'regular' ? '' : ` ws-flow-button--${size}`}`;

/** What an action starts with: a leading icon replaces the primary action's trailing arrow. */
const trailing = (variant: FlowButtonVariant, icon?: FlowIconName, arrow?: boolean) =>
  (variant === 'primary' && !icon) || arrow ? (
    <span className="ws-flow-button__arrow" data-keep={arrow || undefined}>
      <FlowIcon name="forward" />
    </span>
  ) : null;

export interface FlowButtonProps extends Omit<AriaButtonProps, 'className' | 'children'> {
  variant?: FlowButtonVariant;
  children: ReactNode;
  /** Shown in place of children while `isPending`, so the button says what is happening. */
  pendingLabel?: string;
  /** An icon before the words, such as `plus` for "Add people". */
  icon?: FlowIconName;
  size?: FlowButtonSize;
  /** Keeps the trailing arrow where it is drawn; the console hides it otherwise. */
  arrow?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/** An action. While pending it says what is happening and ignores further presses. */
export function FlowButton({ variant = 'quiet', pendingLabel, children, isPending, icon, size, arrow, ...props }: FlowButtonProps) {
  return (
    <AriaButton {...props} isPending={isPending} className={className(variant, size)}>
      {icon && !isPending ? <FlowIcon name={icon} /> : null}
      {isPending && pendingLabel ? pendingLabel : children}
      {isPending ? <span className="ws-flow-button__spinner" aria-hidden="true" /> : trailing(variant, icon, arrow)}
    </AriaButton>
  );
}

export interface FlowLinkProps extends Omit<AriaLinkProps, 'className' | 'children'> {
  href: string;
  variant?: FlowButtonVariant;
  /** An icon before the words; on a primary link it replaces the trailing arrow. */
  icon?: FlowIconName;
  size?: FlowButtonSize;
  /** Keeps the trailing arrow where it is drawn; the console hides it otherwise. */
  arrow?: boolean;
  children: ReactNode;
}

/** Navigation that looks like a flow action. It is a real link, so it can be opened in a new tab. */
export function FlowLink({ variant = 'link', icon, size, arrow, children, ...props }: FlowLinkProps) {
  return (
    <Link {...props} className={className(variant, size)}>
      {icon ? <FlowIcon name={icon} /> : null}
      {children}
      {trailing(variant, icon, arrow)}
    </Link>
  );
}

export interface FlowLinkCardProps {
  href: string;
  /** A decorative icon in the tile at the start. */
  icon: ReactNode;
  title: string;
  /** A second line that says what the link is for. */
  children: ReactNode;
}

/** A link drawn as a card, for one optional next thing: an icon, what it is and why, and an arrow. */
export function FlowLinkCard({ href, icon, title, children }: FlowLinkCardProps) {
  return (
    <Link className="ws-flow-choice ws-flow-choice--link" href={href}>
      <span className="ws-flow-choice__icon">{icon}</span>
      <span className="ws-flow-choice__text">
        <span className="ws-flow-choice__title">{title}</span>
        <span className="ws-flow-choice__detail">{children}</span>
      </span>
      <FlowIcon name="chevron-forward" />
    </Link>
  );
}
