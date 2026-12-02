import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router';
import { forgetAccountData, refreshAccounts } from '@yahel/auth';
import type { AccountsApp, Session } from '@yahel/auth';
import { AccountMenu, AdminMark, ConsoleNav, ConsoleNavFooter, ConsoleSearch, ConsoleShell, FlowButton, FlowIcon, FlowLink, FlowToast } from '@yahel/ui';
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { dismissToast, useToast } from '../../toast';
import type { ConsoleWorkspace } from './access';
import type { ConsoleTrial } from './billing';
import { consoleMessages as m, menuMessages } from './messages';
import { navIdOf, navItems, navPages, pageTitleOf } from './nav-tree';
import { useAccountMenu } from './use-account-menu';

export interface ConsoleLinks {
  /** The main app as the account in `slot`. */
  appHome: (slot: number) => string;
  helpUrl: string | null;
  feedbackUrl: string | null;
  privacyUrl: string | null;
  termsUrl: string | null;
  billingTermsUrl: string | null;
}

export interface ConsoleFrameProps {
  session: Session;
  accountsApp: AccountsApp;
  links: ConsoleLinks;
  /** The free trial, once the server reports one; without it Upgrade is not shown. */
  trial?: ConsoleTrial | null;
  workspace: ConsoleWorkspace;
  slot: string;
  children: ReactNode;
}

/** Admin's frame: the bar (menu, mark, search, help, account), the side menu, the page and its toast. */
export function ConsoleFrame({ session, accountsApp, links, workspace, slot, trial = null, children }: ConsoleFrameProps) {
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const toast = useToast();
  const items = useMemo(() => navItems(slot), [slot]);
  const pages = useMemo(() => navPages(slot), [slot]);
  const menu = useAccountMenu(session, {
    home: (next) => void navigate({ to: '/u/$slot', params: { slot: String(next) } }),
    manage: (next) => new URL('account', links.appHome(next)).href,
    signIn: () => window.location.assign(accountsApp.signIn()),
    addAccount: () => window.location.assign(accountsApp.addAccount()),
    signInTo: (handle) => window.location.assign(accountsApp.signInTo(handle)),
  });

  const pageId = navIdOf(pathname);
  const pageLabel = pageId ? pageTitleOf(slot, pageId) : null;
  const firstPath = useRef(pathname);
  useEffect(() => {
    document.title = pageLabel ? m.docTitle(pageLabel) : m.brand;
  }, [pageLabel]);
  // After moving to another page, focus goes to its heading so a screen reader starts there; not on the first load.
  useEffect(() => {
    if (firstPath.current === pathname) return;
    firstPath.current = pathname;
    const frame = requestAnimationFrame(() => document.getElementById('ws-console-title')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  // Another tab signed this account out, or gave its slot to another account: drop what it cached and let the guard decide again.
  useEffect(
    () =>
      session.subscribe((event) => {
        if (event.type === 'accounts-changed') {
          void refreshAccounts(queryClient);
          return;
        }
        forgetAccountData(queryClient);
        void router.invalidate();
      }),
    [session, queryClient, router],
  );

  const footer = <ConsoleMenuFooter links={links} trial={trial} />;

  return (
    <ConsoleShell
      labels={{ skip: m.skip, showMenu: m.showMenu, hideMenu: m.hideMenu, closeMenu: m.closeMenu, menu: m.menu }}
      brand={
        <Link to="/u/$slot" params={{ slot }} className="ws-console__home" aria-label={m.home}>
          <AdminMark label={m.brand} word={m.word} product={m.product} />
        </Link>
      }
      search={<ConsoleSearch label={m.search} placeholder={m.searchPlaceholder} emptyLabel={m.searchEmpty} items={pages} onSelect={(id) => void router.navigate({ href: pages.find((page) => page.id === id)?.href ?? `/u/${slot}/` })} />}
      actions={
        <>
          {links.helpUrl ? (
            <FlowLink href={links.helpUrl} variant="round" aria-label={m.help}>
              <FlowIcon name="help" />
            </FlowLink>
          ) : null}
          {menu ? <AccountMenu {...menu} privacyHref={links.privacyUrl} termsHref={links.termsUrl} labels={menuMessages} /> : null}
        </>
      }
      nav={({ collapsed, id, onExpand, onNavigate }) => (
        <ConsoleNav id={id} label={m.navigation} heading={workspace.name} items={items} currentId={navIdOf(pathname)} collapsed={collapsed} onExpand={onExpand} onNavigate={onNavigate} footer={footer} />
      )}
      toast={
        toast ? (
          <FlowToast key={toast.id} tone={toast.tone} closeLabel={m.toastClose} onClose={dismissToast}>
            {toast.text}
          </FlowToast>
        ) : null
      }
    >
      {children}
    </ConsoleShell>
  );
}

/** The menu's footer: Upgrade while there is a trial, Send feedback and the legal links, each drawn as designed. */
export function ConsoleMenuFooter({ links, trial }: { links: Pick<ConsoleLinks, 'feedbackUrl' | 'privacyUrl' | 'termsUrl' | 'billingTermsUrl'>; trial: ConsoleTrial | null }) {
  // One whose address is not configured shows as plain text, not a link.
  const legalLink = (href: string | null, label: string) => (href ? <a href={href}>{label}</a> : <span>{label}</span>);
  return (
    <ConsoleNavFooter hideLabel={m.footHide} showLabel={m.footShow}>
      {trial ? (
        <a className="ws-console-nav__upgrade" href={trial.href}>
          <FlowIcon name="crown" />
          <span className="ws-console-nav__label">
            {m.upgrade}
            <small>{trial.ended ? m.trialEnded : m.trialLeft(trial.daysLeft)}</small>
          </span>
          <FlowIcon name="forward" />
        </a>
      ) : null}
      {links.feedbackUrl ? (
        <a className="ws-console-nav__item" href={links.feedbackUrl}>
          <FlowIcon name="chat" />
          <span className="ws-console-nav__label">{m.feedback}</span>
        </a>
      ) : (
        <span className="ws-console-nav__item" aria-disabled="true">
          <FlowIcon name="chat" />
          <span className="ws-console-nav__label">{m.feedback}</span>
        </span>
      )}
      <p className="ws-console-nav__legal">
        {m.copyright(new Date().getFullYear())}
        <br />
        {legalLink(links.termsUrl, m.terms)}
        {' · '}
        {legalLink(links.billingTermsUrl, m.billingTerms)}
        {' · '}
        {legalLink(links.privacyUrl, m.privacy)}
      </p>
    </ConsoleNavFooter>
  );
}

/** What Admin shows when it cannot tell who is signed in, or read the workspace: what happened and a retry. */
export function ConsoleError({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="ws-console console-failed">
      <div className="ws-console-empty" role="alert">
        <h1 className="ws-console-section-title">{m.failedTitle}</h1>
        <p>{m.failed}</p>
        <FlowButton variant="primary" onPress={onRetry}>
          {m.tryAgain}
        </FlowButton>
      </div>
    </main>
  );
}

/** While Admin checks who is signed in and reads the workspace. */
export function ConsoleLoading() {
  return (
    <div className="ws-console console-failed" role="status" aria-label={m.loading}>
      <div className="ws-skeleton app-loading__bar" />
    </div>
  );
}
