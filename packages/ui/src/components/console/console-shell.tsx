import { Button } from 'react-aria-components';
import { moveFocus } from '../focus-modality';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { AppHeader } from '../app-header';
import type { AppHeaderProps } from '../app-header';

const MAIN_ID = 'ws-console-main';
const COMPACT = '(max-width: 899.98px)';

const subscribeCompact = (onChange: () => void) => {
  const query = window.matchMedia?.(COMPACT);
  query?.addEventListener('change', onChange);
  return () => query?.removeEventListener('change', onChange);
};
const isCompactNow = () => window.matchMedia?.(COMPACT).matches ?? false;

/** Whether the console is narrower than its side menu needs: the menu then opens over the page. */
export function useCompactConsole() {
  return useSyncExternalStore(subscribeCompact, isCompactNow, () => false);
}

export interface ConsoleShellLabels {
  /** The link that jumps past the bar and the menu: "Skip to content". */
  skip: string;
  /** The menu button while the menu is out of view or narrowed: "Show menu". */
  showMenu: string;
  /** The menu button while the menu is in view: "Hide menu". */
  hideMenu: string;
  /** The button in the drawer's own header on a narrow screen: "Close menu". */
  closeMenu: string;
  /** Names the side menu's region: "Menu". */
  menu: string;
}

/** What the shell tells the side menu: whether it is narrowed to icons, its id, and what to call to widen it or after a page is chosen. */
export interface ConsoleNavState {
  collapsed: boolean;
  id: string;
  onExpand: () => void;
  onNavigate: () => void;
}

export interface ConsoleShellProps {
  labels: ConsoleShellLabels;
  /** The header every app shares: the mark, Help and the account menu. */
  header: Omit<AppHeaderProps, 'start' | 'children'>;
  /** The mark at the head of the drawer on a narrow screen. */
  brand: ReactNode;
  /** The search field in the header's middle. Hidden on a narrow screen. */
  search?: ReactNode;
  /** The side menu, told whether it is narrowed to icons. */
  nav: (state: ConsoleNavState) => ReactNode;
  /** One passing confirmation at a time. */
  toast?: ReactNode;
  children: ReactNode;
}

/**
 * The console's frame: a bar across the top, the side menu and the page. On a wide screen the menu button
 * narrows the menu to its icons; on a narrow one the menu is out of view and the button opens it over the page.
 */
export function ConsoleShell({ labels, header, brand, search, nav, toast, children }: ConsoleShellProps) {
  const navId = useId();
  const compact = useCompactConsole();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const shown = compact ? open : !collapsed;

  const overlay = compact && open;

  const closeDrawer = () => {
    setOpen(false);
    moveFocus(toggleRef.current);
  };

  useEffect(() => {
    if (!overlay) return;
    const frame = requestAnimationFrame(() => moveFocus(navRef.current?.querySelector<HTMLElement>('.ws-console-drawer-head button, .ws-console-nav a, .ws-console-nav button')));
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !navRef.current) return;
      const stops = [...navRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
    };
  }, [overlay]);

  return (
    <div className="ws-console">
      <a className="ws-console__skip" href={`#${MAIN_ID}`}>
        {labels.skip}
      </a>
      <div className="ws-console__head" inert={overlay ? true : undefined}>
        <AppHeader
          {...header}
          start={
            <Button ref={toggleRef} className="ws-app-header__icon" aria-controls={navId} aria-expanded={shown} aria-label={shown ? labels.hideMenu : labels.showMenu} onPress={() => (compact ? setOpen(!open) : setCollapsed(!collapsed))}>
              <FlowIcon name="menu" />
            </Button>
          }
        >
          {search}
        </AppHeader>
      </div>
      <div className="ws-console__shell">
        {overlay ? <button type="button" className="ws-console__scrim" data-open tabIndex={-1} aria-label={labels.hideMenu} onClick={closeDrawer} /> : null}
        <aside ref={navRef} className="ws-console-nav-host" aria-label={labels.menu} role={overlay ? 'dialog' : undefined} aria-modal={overlay || undefined} data-open={overlay || undefined} inert={compact && !open ? true : undefined}>
          {compact ? (
            <div className="ws-console-drawer-head">
              {brand}
              <Button
                className="ws-console-iconbutton"
                aria-label={labels.closeMenu}
                onPress={closeDrawer}
              >
                <FlowIcon name="close" />
              </Button>
            </div>
          ) : null}
          {nav({ collapsed: !compact && collapsed, id: navId, onExpand: () => setCollapsed(false), onNavigate: () => setOpen(false) })}
        </aside>
        <main id={MAIN_ID} className="ws-console__main" tabIndex={-1} inert={overlay ? true : undefined}>
          {children}
        </main>
      </div>
      <div className="ws-flow__toasts" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
