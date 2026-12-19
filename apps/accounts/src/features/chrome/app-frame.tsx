import { AccountMenu, AppHeader, BrandMark, FlowButton, FlowConnectionBar, FlowIcon, FlowLink, FlowShell, FlowToast } from '@yahel/ui';
import { useEffect } from 'react';
import type { AccountMenuProps } from '@yahel/ui';
import type { ReactNode } from 'react';
import { flowMessages } from '../../flow/messages';
import { dismissToast, say, useToast } from '../../flow/toasts';
import { useOnline } from '../../flow/use-waits';
import { chromeMessages as m } from './messages';

export interface AppFrameLinks {
  home: string;
  /** Where the brand link leads, in words. Sign in unless said otherwise. */
  homeLabel?: string;
  /** Shown as "New to Yahel? Create an account" when given. */
  signUp?: string | null;
  /** Shown as "Have an account? Sign in" when given. */
  signIn?: string | null;
  help: string | null;
  privacy: string | null;
  terms: string | null;
}

export interface AppFrameProps {
  links: AppFrameLinks;
  /** A control that blurs personal details for screen shares and calls, on screens that ask for them. */
  privacy?: { isOn: boolean; onToggle: () => void } | null;
  /** The account menu: whose account is signed in, on every screen where someone is, and the others in this browser. */
  menu?: Omit<AccountMenuProps, 'labels'> | null;
  children: ReactNode;
}

/** The frame around every account screen: brand, theme control, the question, and the footer. */
export function AppFrame({ links, privacy, menu, children }: AppFrameProps) {
  const online = useOnline();
  const toast = useToast();

  useEffect(() => {
    const backOnline = () => say(flowMessages.backOnline);
    window.addEventListener('online', backOnline);
    return () => window.removeEventListener('online', backOnline);
  }, []);

  return (
    <FlowShell
      skipLabel={m.skipToQuestion}
      isPrivate={privacy?.isOn}
      banner={online ? null : <FlowConnectionBar lead={flowMessages.offlineLead}>{flowMessages.offlineBar}</FlowConnectionBar>}
      toast={
        toast ? (
          <FlowToast key={toast.id} tone={toast.tone} closeLabel={flowMessages.dismiss} onClose={dismissToast}>
            {toast.text}
          </FlowToast>
        ) : null
      }
    >
      {menu ? (
        // Signed in: the header every app shares, with whatever this screen adds in its middle.
        <AppHeader homeHref={links.home} label={m.brandAccount} product={m.product} help={links.help ? { href: links.help, label: m.help } : null} menu={<AccountMenu {...menu} labels={m.menu} />}>
          {privacy ? <PrivacyToggle privacy={privacy} /> : null}
        </AppHeader>
      ) : (
        <FlowShell.Header
          brand={
            <FlowShell.BrandLink href={links.home} label={links.homeLabel ?? m.brandHome}>
              <BrandMark label={m.brand} />
            </FlowShell.BrandLink>
          }
        >
          {links.signUp ? (
            <>
              <span className="ws-flow__prompt">{m.newHere}</span>
              <FlowLink href={links.signUp}>{m.createAccount}</FlowLink>
            </>
          ) : null}
          {links.signIn ? (
            <>
              <span className="ws-flow__prompt">{m.haveAccount}</span>
              <FlowLink href={links.signIn}>{m.signIn}</FlowLink>
            </>
          ) : null}
          {privacy ? <PrivacyToggle privacy={privacy} /> : null}
        </FlowShell.Header>
      )}
      <FlowShell.Main>
        <FlowShell.Question>{children}</FlowShell.Question>
      </FlowShell.Main>
      <FlowShell.Footer dataLocation={m.dataLocation}>
        <FlowShell.Language label={m.language}>{m.currentLanguage}</FlowShell.Language>
        {links.help ? <FlowShell.FooterLink href={links.help}>{m.help}</FlowShell.FooterLink> : null}
        {links.privacy ? <FlowShell.FooterLink href={links.privacy}>{m.privacy}</FlowShell.FooterLink> : null}
        {links.terms ? <FlowShell.FooterLink href={links.terms}>{m.terms}</FlowShell.FooterLink> : null}
      </FlowShell.Footer>
    </FlowShell>
  );
}

/** Blurs personal details for a screen share or a call, on screens that ask for it. */
function PrivacyToggle({ privacy }: { privacy: { isOn: boolean; onToggle: () => void } }) {
  return (
    <FlowButton variant="round" aria-pressed={privacy.isOn} aria-label={privacy.isOn ? m.showDetails : m.hideDetails} onPress={privacy.onToggle}>
      <FlowIcon name={privacy.isOn ? 'eye' : 'eye-off'} />
    </FlowButton>
  );
}
