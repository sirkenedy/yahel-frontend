import { Outlet, createFileRoute, redirect, useLocation, useNavigate } from '@tanstack/react-router';
import { AccountMenu } from '@yahel/ui';
import { AccountFrame } from '../../features/account/account-frame';
import { firstSection } from '../../features/account/sections';
import { enterAccountArea, validateAccountSearch } from '../../features/account/route-guard';
import { chromeMessages } from '../../features/chrome/messages';
import { useAccountMenu } from '../../features/chrome/use-account-menu';
import { useTheme } from '../../features/chrome/use-theme';
import { sendRemovalNow } from '../../features/linked-apps/removals';
import { PageRouteError } from '../../route-error';

export const Route = createFileRoute('/account')({
  validateSearch: validateAccountSearch,
  // Whoever the address names, or the tab's own account; anyone signed out signs in first and comes back here.
  beforeLoad: async ({ context, search, location }) => {
    const entry = await enterAccountArea(context, search.account);
    if (entry) throw redirect({ to: '/signin', search: { ...(entry.signIn ? { account: entry.signIn } : {}), for: 'account', return: location.pathname }, replace: true });
    if (search.account) throw redirect({ href: location.pathname, replace: true });
  },
  component: AccountLayout,
  errorComponent: PageRouteError,
});

function AccountLayout() {
  const { session, capabilities, signIn, config } = Route.useRouteContext();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const { theme, toggle } = useTheme();
  const menu = useAccountMenu({
    session,
    directory: capabilities.directory,
    manageUrl: () => firstSection.href,
    privacyUrl: config.privacyUrl,
    termsUrl: config.termsUrl,
    go: {
      signIn: (email) => {
        signIn.dispatch(email ? { type: 'account-chosen', email } : { type: 'another-account-wanted' });
        void navigate({ to: email ? '/signin/password' : '/signin/email' });
      },
      done: () => void navigate({ href: firstSection.href }),
      chooser: () => {
        signIn.dispatch({ type: 'signed-out' });
        void navigate({ to: '/signin/choose', replace: true });
      },
    },
  });
  // A removal still waiting for Undo is sent as the account it was made for, before the menu changes accounts.
  const first = <Args extends unknown[]>(action: (...args: Args) => void) => (...args: Args) => {
    sendRemovalNow();
    action(...args);
  };

  return (
    <AccountFrame
      pathname={pathname}
      links={{ help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }}
      theme={{ isDark: theme === 'dark', toggle }}
      menu={menu ? <AccountMenu {...menu} onPick={first(menu.onPick)} onSignOut={first(menu.onSignOut)} onSignOutAll={first(menu.onSignOutAll)} onSignOutOf={first(menu.onSignOutOf)} onAdd={first(menu.onAdd)} labels={chromeMessages.menu} /> : null}
    >
      <Outlet />
    </AccountFrame>
  );
}
