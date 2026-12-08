import { Link } from 'react-aria-components';
import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleIcon } from './console-icon';
import type { ConsoleIconName } from './console-icon';
import type { FlowIconName } from '../flow/flow-icon';

export interface ConsoleCrumb {
  label: string;
  /** A crumb with an address is a link; the last one never is. */
  href?: string;
}

export interface ConsolePageProps {
  /** Where the page sits in the menu: "Directory / Users". The last crumb is this page. */
  crumbs?: readonly ConsoleCrumb[];
  crumbsLabel?: string;
  title: ReactNode;
  /** Under the title: what the page is for, or a count. */
  lede?: ReactNode;
  /** `meta`: a short muted line such as a count. `prose`: a sentence about the page. `page`: a page whose screens come later. */
  ledeLook?: 'meta' | 'prose' | 'page';
  /** A way back above the crumbs, such as "← Users"; on a phone it replaces them. */
  back?: { href: string; label: string };
  /** Before the title, such as a face. */
  leading?: ReactNode;
  /** Beside the title, such as a pencil that edits the name. */
  titleAction?: ReactNode;
  /** At the end of the title row: at most two buttons. */
  actions?: ReactNode;
  /** A page of lists and forms that uses the wider measure (1280 rather than 1040). */
  wide?: boolean;
  /** A record's page: the head is a card with a larger face, and `headExtra` (such as quick actions) sits under a line inside it. */
  headCard?: boolean;
  headExtra?: ReactNode;
  /** A banner above the head, such as "Tunde hasn't signed in yet". */
  notice?: ReactNode;
  children?: ReactNode;
}

/** One console page: where it is, its title and actions, then its content. The title is the page's only h1. */
export function ConsolePage({ crumbs, crumbsLabel, title, titleAction, lede, ledeLook = 'meta', back, leading, actions, wide, headCard, headExtra, notice, children }: ConsolePageProps) {
  return (
    <section className="ws-console-page" aria-labelledby="ws-console-title" data-wide={wide || undefined}>
      {back ? (
        <Link className="ws-console-back" href={back.href}>
          <FlowIcon name="back" />
          <span>{back.label}</span>
        </Link>
      ) : null}
      {crumbs?.length ? (
        <nav aria-label={crumbsLabel} className="ws-console-crumbs-nav" data-hasback={back ? true : undefined}>
          <ol className="ws-console-crumbs">
            {crumbs.map((crumb, index) => {
              const last = index === crumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`}>
                  {crumb.href && !last ? (
                    <Link className="ws-console-crumbs__link" href={crumb.href}>
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? 'page' : undefined}>{crumb.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      {notice}
      {headCard ? (
        <div className="ws-console-page__card">
          <div className="ws-console-page__head">
            {leading}
            <div className="ws-console-page__titles">
              <span className="ws-console-page__titlerow">
                <h1 id="ws-console-title" className="ws-console-title" data-size="record" tabIndex={-1}>
                  {title}
                </h1>
                {titleAction}
              </span>
              {lede ? <div className="ws-console-lede">{lede}</div> : null}
            </div>
            {actions ? <div className="ws-flow-step__actions">{actions}</div> : null}
          </div>
          {headExtra}
        </div>
      ) : (
        <div className="ws-console-page__head" data-leading={leading ? true : undefined}>
          {leading}
          <div className="ws-console-page__titles">
            <h1 id="ws-console-title" className="ws-console-title" tabIndex={-1}>
              {title}
            </h1>
            {lede ? (
              <p className="ws-console-lede" data-look={ledeLook === 'meta' ? undefined : ledeLook}>
                {lede}
              </p>
            ) : null}
          </div>
          {actions ? <div className="ws-flow-step__actions">{actions}</div> : null}
        </div>
      )}
      {children}
    </section>
  );
}

export interface ConsoleCardProps {
  title: string;
  /** A short muted line under the title: "1 primary and 1 alias", or what is not known yet. */
  subtitle?: ReactNode;
  icon?: FlowIconName;
  /** At the end of the heading: a link such as "View all". */
  action?: ReactNode;
  children: ReactNode;
  /** The heading level inside the page: 2 by default. */
  level?: 2 | 3;
}

/** A titled card of facts or shortcuts on a console page. */
export function ConsoleCard({ title, subtitle, icon, action, children, level = 2 }: ConsoleCardProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className="ws-console-card" aria-label={title}>
      <div className="ws-console-card__head">
        {icon ? (
          <span className="ws-console-card__icon" aria-hidden="true">
            <FlowIcon name={icon} />
          </span>
        ) : null}
        {subtitle ? (
          <span className="ws-console-card__titles">
            <Heading className="ws-console-section-title">{title}</Heading>
            <span className="ws-console-card__subtitle">{subtitle}</span>
          </span>
        ) : (
          <Heading className="ws-console-section-title">{title}</Heading>
        )}
        {action}
      </div>
      {children}
    </section>
  );
}

export interface ConsoleColumnsProps {
  /** The cards of the first column, top to bottom. */
  start: ReactNode;
  /** The cards of the second column; under the first where there is no room for two. */
  end: ReactNode;
}

/** Two fixed columns of cards, as a record's page draws them; one column, first then second, where two don't fit. */
export function ConsoleColumns({ start, end }: ConsoleColumnsProps) {
  return (
    <div className="ws-console-columns">
      <div className="ws-console-columns__column">{start}</div>
      <div className="ws-console-columns__column">{end}</div>
    </div>
  );
}

export interface ConsoleFactsProps {
  /** Label and value pairs, in order. A value may be a tag. */
  /** `empty`: the value is not known yet; it is drawn softer and lighter, as the boards draw an empty value. */
  facts: readonly { label: string; value: ReactNode; empty?: boolean }[];
}

/** Facts about one thing: "Ownership: Verified". */
export function ConsoleFacts({ facts }: ConsoleFactsProps) {
  return (
    <dl className="ws-console-facts">
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt>{fact.label}</dt>
          <dd data-empty={fact.empty || undefined}>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface ConsolePlaceholderProps {
  icon?: FlowIconName;
  title: string;
  children: ReactNode;
  /** What is planned for the page, as short phrases. */
  planned?: readonly string[];
  plannedLabel?: string;
  /** A way on: "Back to Home". */
  action?: ReactNode;
  /** Centred, for an empty table or a search with no results. */
  align?: 'start' | 'center';
  /** A whole page drawn for later: `section` (Billing, Security, Apps) or `page` (any other page of the menu). */
  look?: 'section' | 'page';
}

/** A page or a region with nothing to show yet: what it is, why it is empty, and a way on. */
export function ConsolePlaceholder({ icon = 'clock', title, children, planned, plannedLabel, action, align = 'start', look }: ConsolePlaceholderProps) {
  return (
    <div className="ws-console-empty" data-align={align} data-look={look}>
      <span className="ws-console-empty__icon" aria-hidden="true">
        <FlowIcon name={icon} />
      </span>
      <p className="ws-console-empty__title">{title}</p>
      <div className="ws-console-empty__body">{children}</div>
      {planned?.length ? (
        <p className="ws-console-empty__planned">
          {`${plannedLabel}: ${planned.join(' · ')}`}
        </p>
      ) : null}
      {action}
    </div>
  );
}

export type StatusTagTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';


export interface StatusTagProps {
  tone?: StatusTagTone;
  /** Defaults to the tone's icon. */
  icon?: FlowIconName;
  children: string;
}

/** A state in a word and an icon: "Active", "Invited", "Suspended". Never colour alone. */
export function StatusTag({ tone = 'neutral', icon, children }: StatusTagProps) {
  return (
    <span className="ws-console-tag" data-tone={tone}>
      {icon ? <FlowIcon name={icon} /> : null}
      {children}
    </span>
  );
}

export interface ConsoleBannerProps {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  icon: ConsoleIconName;
  title: string;
  children?: ReactNode;
  /** At the end of the row: one or two buttons. */
  action?: ReactNode;
  /** `large`: the setup banner on Home. */
  size?: 'regular' | 'large';
}

/** A banner across a page about its state: one row with an icon, what it means, and the way forward at the end. */
export function ConsoleBanner({ tone = 'info', icon, title, children, action, size = 'regular' }: ConsoleBannerProps) {
  return (
    <section className="ws-console-banner" data-tone={tone} data-size={size === 'large' ? 'large' : undefined} aria-label={title}>
      <span className="ws-console-banner__icon" aria-hidden="true">
        <ConsoleIcon name={icon} />
      </span>
      <span className="ws-console-banner__text">
        <span className="ws-console-banner__title">{title}</span>
        {children ? <span className="ws-console-banner__body">{children}</span> : null}
      </span>
      {action ? <span className="ws-console-banner__action">{action}</span> : null}
    </section>
  );
}
