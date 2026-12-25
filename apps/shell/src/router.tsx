import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import type { AccountsApp, Session } from '@yahel/auth';
import { routeTree } from './routeTree.gen';
import { accountsApp, session } from './session';

export interface RouterContext {
  session: Session;
  queryClient: QueryClient;
  /** Sign-in and adding an account happen in the accounts app; these are its addresses. */
  accountsApp: AccountsApp;
}

// Every read here is the account's own (security, linked apps), and a change made in this tab marks what it touched out
// of date at once, so a read stays fresh for 5 minutes: moving between pages, a remount or coming back to the tab reads
// nothing again.
const ACCOUNT_READ_STALE_TIME = 5 * 60_000;

export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: ACCOUNT_READ_STALE_TIME, retry: 1 } } });

export const router = createRouter({ routeTree, context: { session, queryClient, accountsApp }, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
