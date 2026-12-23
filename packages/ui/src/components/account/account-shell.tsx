import { Link } from 'react-aria-components';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useCompactConsole } from '../console/console-shell';
import { FlowIcon } from '../flow/flow-icon';
import type { FlowIconName } from '../flow/flow-icon';
import { AppHeader } from '../app-header';
import type { AppHeaderProps } from '../app-header';

const MAIN_ID = 'ws-acct-main';

/** One section of the account, as the side menu lists it. */
export interface AccountSection {
  id: string;
  label: string;
  icon: FlowIconName;
  href: string;
  /** A count beside the label, such as the recommendations left: `text` is drawn, `label` is read ("5 recommendations"). */
  badge?: { text: string; label: string };
}

export interface AccountShellLabels {
  /** "Skip to content". */
  skip: string;
  /** On a narrow screen, the menu button while the menu is out of view: "Show menu". */
  showMenu: string;
  /** On a narrow screen, the menu button while the menu is open over the page: "Hide menu". */
  hideMenu: string;
  /** On a wide screen, the menu button while the menu is narrowed to its icons: "Expand menu". */
  expandMenu: string;
  /** On a wide screen, the menu button while the menu is full width: "Collapse menu". */
  collapseMenu: string;
  /** Names the side menu: "Your Yahel Account". */
  menu: string;
  /** Above the sections: "Your account". */
  heading: string;
}

export interface AccountShellProps {
  labels: AccountShellLabels;
  /** The header every app shares: the mark, Help and the account menu. The side menu's toggle goes before the mark. */
  header: Omit<AppHeaderProps, 'start' | 'children'>;
  /** The header's search, between the mark and Help (`HeaderSearch`). */
  search?: ReactNode;
  sections: readonly AccountSection[];
  /** The section shown now. */
  currentId: string | null;
  /** Under the sections: Privacy, Terms and Help. */
  footer: ReactNode;
  /** One passing confirmation at a time. */
  toast?: ReactNode;
  children: ReactNode;
}

/**
 * The account area's frame: a bar across the top, the side menu and the page. On a wide screen the menu button
 * narrows the menu to its icons; at 900 pixels and below the menu slides in over the page as a modal dialog,
 * which keeps focus inside it and closes with Escape, a press outside or a choice.
 */
export function AccountShell({ labels, header, search, sections, currentId, footer, toast, children }: AccountShellProps) {
  const navId = useId();
  const compact = useCompactConsole();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const shown = compact ? open : !collapsed;
  const toggleLabel = compact ? (open ? labels.hideMenu : labels.showMenu) : collapsed ? labels.expandMenu : labels.collapseMenu;

  useEffect(() => {
    const element = drawer.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open, compact]);

  const menu = (narrow: boolean) => (
    <>
      <span className="ws-acct__heading">{labels.heading}</span>
      <ul className="ws-acct__sections">
        {sections.map((section) => (
          <li key={section.id}>
            <Link
              className="ws-acct__section"
              href={section.href}
              aria-current={section.id === currentId ? 'page' : undefined}
              aria-label={narrow ? [section.label, section.badge?.label].filter(Boolean).join(', ') : undefined}
              onPress={() => setOpen(false)}
            >
              <span className="ws-acct__glyph" title={narrow ? section.label : undefined}>
                <FlowIcon name={section.icon} />
              </span>
              <span className="ws-acct__label">{section.label}</span>
              {section.badge ? (
                <>
                  <span className="ws-acct__badge" aria-hidden="true">
                    {section.badge.text}
                  </span>
                  <span className="ws-flow-hidden">, {section.badge.label}</span>
                </>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
      <div className="ws-acct__foot">{footer}</div>
    </>
  );

  return (
    <div className="ws-flow ws-acct">
      <a className="ws-flow__skip" href={`#${MAIN_ID}`}>
        {labels.skip}
      </a>
      <AppHeader
        {...header}
        start={
          <button type="button" className="ws-app-header__icon" aria-controls={navId} aria-expanded={shown} aria-label={toggleLabel} title={toggleLabel} onClick={() => (compact ? setOpen(!open) : setCollapsed(!collapsed))}>
            <FlowIcon name="menu" />
          </button>
        }
      >
        {search}
      </AppHeader>
      <div className="ws-acct__body">
        {compact ? (
          // A press on the backdrop lands on the dialog itself.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape closes it natively
          <dialog id={navId} ref={drawer} className="ws-acct__drawer" aria-label={labels.menu} onClose={() => setOpen(false)} onClick={(event) => event.target === event.currentTarget && setOpen(false)}>
            <nav>{menu(false)}</nav>
          </dialog>
        ) : (
          <nav id={navId} className="ws-acct__nav" aria-label={labels.menu} data-collapsed={collapsed || undefined}>
            {menu(collapsed)}
          </nav>
        )}
        <main id={MAIN_ID} className="ws-acct__main" tabIndex={-1}>
          {children}
        </main>
      </div>
      <div className="ws-flow__toasts" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
