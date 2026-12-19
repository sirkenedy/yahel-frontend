import { AccountIconAction, AccountShell, AdminMark, FlowShell, FlowToast, LinkRouter } from '@yahel/ui';
import '@yahel/ui/daylight.css';
import '@yahel/ui/account.css';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { accountAreaMessages as m } from './area-messages';
import { accountSections, sectionOf } from './sections';
import { dismissToast, useToast } from './toasts';

export interface AccountFrameProps {
  /** The account's slot, from the address. */
  slot: string;
  pathname: string;
  links: { help: string | null; privacy: string | null; terms: string | null };
  /** Moves within the app without reloading it, for the area's links. */
  navigate: (href: string) => void;
  /** The account menu, for the account in `slot`. */
  menu: ReactNode;
  children: ReactNode;
}

const systemTheme = () => {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

/** The browser's `theme-color` (the bar around the page on phones), created if the page has none. */
const themeColour = () => {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  return meta;
};
const syncThemeColour = () => {
  const canvas = getComputedStyle(document.documentElement).getPropertyValue('--ws-color-daylight-canvas').trim();
  if (canvas) themeColour().content = canvas;
};

/** The shell's light or dark choice: the system's until the person picks one, for this page session. */
function useTheme() {
  const [theme, setTheme] = useState(systemTheme);
  useEffect(syncThemeColour, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    syncThemeColour();
    setTheme(next);
  };
  return { theme, toggle };
}

/**
 * Yahel Account's frame, the shell's on every page: the bar, the menu of sections, and the page.
 */
export function AccountFrame({ slot, pathname, links, navigate, menu, children }: AccountFrameProps) {
  const toast = useToast();
  const { theme, toggle: toggleTheme } = useTheme();
  const sections = accountSections(slot);
  const footer = [
    [links.privacy, m.privacy],
    [links.terms, m.terms],
    [links.help, m.help],
  ].map(([href, label]) =>
    href ? (
      <a key={label} href={href} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    ) : null,
  );
  return (
    <LinkRouter navigate={navigate}>
      <AccountShell
        labels={{ skip: m.skip, showMenu: m.showMenu, hideMenu: m.hideMenu, expandMenu: m.expandMenu, collapseMenu: m.collapseMenu, menu: m.menu, heading: m.heading }}
        brand={
          <FlowShell.BrandLink href={sections[0]!.href} label={m.brand}>
            <AdminMark label={m.brand} word={m.brandWord} product={m.brandProduct} />
          </FlowShell.BrandLink>
        }
        actions={
          <>
            {links.help ? <AccountIconAction label={m.help} icon="help" href={links.help} /> : null}
            <AccountIconAction label={theme === 'dark' ? m.switchToLight : m.switchToDark} icon={theme === 'dark' ? 'sun' : 'moon'} onPress={toggleTheme} />
            {menu}
          </>
        }
        sections={sections}
        currentId={sectionOf(sections, pathname)}
        footer={footer}
        toast={
          toast ? (
            <FlowToast key={toast.id} tone={toast.tone} closeLabel={m.dismiss} onClose={dismissToast}>
              {toast.text}
            </FlowToast>
          ) : null
        }
      >
        {children}
      </AccountShell>
    </LinkRouter>
  );
}
