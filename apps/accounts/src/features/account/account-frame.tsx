import { AccountIconAction, AccountShell, AdminMark, FlowShell, FlowToast } from '@yahel/ui';
import '@yahel/ui/account.css';
import type { ReactNode } from 'react';
import { flowMessages } from '../../flow/messages';
import { dismissToast, useToast } from '../../flow/toasts';
import { accountMessages as m } from './messages';
import { accountSections, firstSection, sectionOf } from './sections';

export interface AccountFrameProps {
  pathname: string;
  links: { help: string | null; privacy: string | null; terms: string | null };
  theme: { isDark: boolean; toggle: () => void };
  /** The account menu, for whoever the area shows. */
  menu: ReactNode;
  children: ReactNode;
}

/** The account area's frame: the bar, the menu of sections, and the page. */
export function AccountFrame({ pathname, links, theme, menu, children }: AccountFrameProps) {
  const toast = useToast();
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
    <AccountShell
      labels={{ skip: m.skip, showMenu: m.showMenu, hideMenu: m.hideMenu, menu: m.menu, heading: m.heading }}
      brand={
        <FlowShell.BrandLink href={firstSection.href} label={m.brand}>
          <AdminMark label={m.brand} word={m.brandWord} product={m.brandProduct} />
        </FlowShell.BrandLink>
      }
      actions={
        <>
          {links.help ? <AccountIconAction label={m.help} icon="help" href={links.help} /> : null}
          <AccountIconAction label={theme.isDark ? m.switchToLight : m.switchToDark} icon={theme.isDark ? 'sun' : 'moon'} onPress={theme.toggle} />
          {menu}
        </>
      }
      sections={accountSections}
      currentId={sectionOf(pathname)}
      footer={footer}
      toast={
        toast ? (
          <FlowToast key={toast.id} tone={toast.tone} closeLabel={flowMessages.dismiss} onClose={() => (toast.action?.onDismiss ? toast.action.onDismiss() : dismissToast())} action={toast.action}>
            {toast.text}
          </FlowToast>
        ) : null
      }
    >
      {children}
    </AccountShell>
  );
}
