import { Link } from 'react-aria-components';
import type { ReactNode } from 'react';
import { AccountIllustration } from '../account/account-security';
import type { AccountIllustrationName } from '../account/account-security';
import { FlowIcon } from './flow-icon';

// "Confirm it's you" and "Simplify your sign-in". Their styles are `flow-security.css`, loaded with those steps only.

/** The ways on offer, as one card of rows ("Try another way"). A list, so how many there are is announced. */
export function FlowWays({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul className="ws-flow-ways" aria-label={label}>
      {children}
    </ul>
  );
}

export interface FlowWayProps {
  href: string;
  /** A decorative icon, shown in a tile at the start. */
  icon: ReactNode;
  title: string;
  /** One line about the way: where a code goes, what it asks for. */
  children: ReactNode;
}

/** One row of `FlowWays`: its icon, its name, a line about it and a chevron, all one link. */
export function FlowWay({ href, icon, title, children }: FlowWayProps) {
  return (
    <li className="ws-flow-ways__item">
      <Link className="ws-flow-way" href={href}>
        <span className="ws-flow-choice__icon">{icon}</span>
        <span className="ws-flow-choice__text">
          <span className="ws-flow-choice__title">{title}</span>
          <span className="ws-flow-choice__detail">{children}</span>
        </span>
        <FlowIcon name="chevron-forward" />
      </Link>
    </li>
  );
}

export interface FlowArtCardProps {
  /** The drawing at the start (above the words on a phone). Decorative. */
  illustration: AccountIllustrationName;
  title: string;
  children: ReactNode;
}

/** A card with a large drawing beside its words: what the device will ask for, before a passkey is used or made. */
export function FlowArtCard({ illustration, title, children }: FlowArtCardProps) {
  return (
    <div className="ws-flow-art-card">
      <AccountIllustration name={illustration} />
      <span className="ws-flow-art-card__text">
        <span className="ws-flow-choice__title">{title}</span>
        <span className="ws-flow-choice__detail">{children}</span>
      </span>
    </div>
  );
}
