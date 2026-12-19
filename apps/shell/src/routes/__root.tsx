import { useQueryClient } from '@tanstack/react-query';
import { Outlet, createRootRouteWithContext, useRouter } from '@tanstack/react-router';
import { forgetAccountData, refreshAccounts } from '@yahel/auth';
import { useEffect } from 'react';
import type { RouterContext } from '../router';

export const Route = createRootRouteWithContext<RouterContext>()({ component: Root });

function Root() {
  const { session } = Route.useRouteContext();
  const router = useRouter();
  const queryClient = useQueryClient();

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

  return <Outlet />;
}
