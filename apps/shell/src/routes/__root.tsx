import { useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, createRootRouteWithContext, useMatches, useNavigate, useRouter } from '@tanstack/react-router';
import { forgetAccountData, refreshAccounts } from '@yahel/auth';
import { AccountMenu } from '@yahel/ui';
import { useEffect } from 'react';
import { menuMessages } from '../features/account/messages';
import { shellMenuRoutes, useAccountMenu } from '../features/account/use-account-menu';
import { config } from '../config';
import type { RouterContext } from '../router';

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root });

function Root() {
  const { session, accountsApp } = Route.useRouteContext();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const menu = useAccountMenu(session, shellMenuRoutes(accountsApp, (slot) => void navigate({ to: '/u/$slot', params: { slot: String(slot) } }), config.adminHome));
  // A page that draws its own frame (Yahel Account) is shown without the app's bar.
  const standalone = useMatches({ select: (matches) => matches.some((match) => match.staticData.standalone) });

  // Another tab signed this account out, or gave its slot to another account: drop what it cached and let the guard decide.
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

  if (standalone) return <Outlet />;
  return (
    <>
      <header className="app-bar ws-glass">
        <Link to="/" className="app-bar__brand">
          <img src="/favicon.svg" alt="" />
          Yahel
        </Link>
        {menu ? <AccountMenu {...menu} labels={menuMessages} /> : null}
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
