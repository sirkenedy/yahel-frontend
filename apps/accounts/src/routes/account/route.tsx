import { Outlet, createFileRoute, redirect, useLocation, useNavigate } from '@tanstack/react-router';
import { AccountMenu } from '@yahel/ui';
import { AccountFrame } from '../../features/account/account-frame';
import { firstSection } from '../../features/account/sections';
import { enterAccountArea, validateAccountSearch } from '../../features/account/route-guard';
import { chromeMessages } from '../../features/chrome/messages';
import { useAccountMenu } from '../../features/chrome/use-account-menu';
import { useTheme } from '../../features/chrome/use-theme';
import { PageRouteError } from '../../route-error';

export const Route = createFileRoute('/account')({
  validateSearch: validateAccountSearch,
  beforeLoad: async ({ context, search, location }) => {
    const detour = await enterAccountArea(context, search.account, location.pathname);
    if (detour && 'signIn' in detour) throw redirect({ to: '/signin', search: { ...(detour.signIn.account ? { account: detour.signIn.account } : {}), for: 'account', return: detour.signIn.path }, replace: true });
    if (detour) throw redirect({ href: detour.path, replace: true });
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

  return (
    <AccountFrame
      pathname={pathname}
      links={{ help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }}
      theme={{ isDark: theme === 'dark', toggle }}
      menu={menu ? <AccountMenu {...menu} labels={chromeMessages.menu} /> : null}
    >
      <Outlet />
    </AccountFrame>
  );
}
