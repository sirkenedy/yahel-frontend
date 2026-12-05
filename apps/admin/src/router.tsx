import { QueryClient } from '@tanstack/react-query';
import { isSubscriptionRequired } from '@yahel/api-client';
import { createRouter } from '@tanstack/react-router';
import type { AccountsApp } from '@yahel/auth';
import type { AdminSession } from './shared/admin-session';
import { config } from './config';
import { routeTree } from './routeTree.gen';
import { accountsApp, session } from './session';

export interface RouterContext {
  session: AdminSession;
  queryClient: QueryClient;
  /** Sign-in and choosing an account happen in the accounts app; these are its addresses, asking for an administrator. */
  accountsApp: AccountsApp;
  config: typeof config;
}

// A 402 stays a 402 until the trial starts, so it is not asked again.
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: (failures, error) => failures < 1 && !isSubscriptionRequired(error) } } });

export const router = createRouter({ routeTree, context: { session, queryClient, accountsApp, config }, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
