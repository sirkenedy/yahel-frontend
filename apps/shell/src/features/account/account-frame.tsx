import type { SecuritySummary } from '@yahel/api-client';
import { AccountShell, FlowToast, HeaderSearch, LinkRouter } from '@yahel/ui';
import '@yahel/ui/daylight.css';
import '@yahel/ui/account.css';
import type { ReactNode } from 'react';
import { accountAreaMessages as m } from './area-messages';
import { accountSections, sectionOf } from './sections';
import { accountSearchItems } from './search';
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
  /** The Security page's one read, once known: the menu counts its recommendations, the search says how each setting stands. */
  summary?: SecuritySummary;
  children: ReactNode;
}

/** Yahel Account's frame, the shell's on every page: the header every app shares, the menu of sections, and the page. */
export function AccountFrame({ slot, pathname, links, navigate, menu, summary, children }: AccountFrameProps) {
  const toast = useToast();
  const sections = accountSections(slot, summary?.recommendations.length ?? 0);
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
        header={{ homeHref: sections[0]!.href, label: m.brand, product: m.brandProduct, help: links.help ? { href: links.help, label: m.help } : null, menu }}
        search={<HeaderSearch label={m.search.label} placeholder={m.search.placeholder} emptyLabel={m.search.empty} items={accountSearchItems(slot, summary)} onSelect={navigate} />}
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
