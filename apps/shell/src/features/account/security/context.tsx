import '@yahel/ui/account-security.css';
import type { ApiClient } from '@yahel/api-client';
import { createSecurityClient } from '@yahel/api-client/security';
import type { SecurityClient } from '@yahel/api-client/security';
import type { AccountsApp, Session } from '@yahel/auth';
import type { ConfirmPerson } from '@yahel/ui';
import { createContext, use, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useStore } from 'zustand';
import { accountKeyOf } from '../linked-apps/linked-apps';
import { devicePath, eventPath, securityPath } from './security';
import type { SecurityPage } from './security';

/** What every page of Security and sign-in needs of the account in the address's slot. */
export interface SecurityAccount {
  /** The base client, for what is not security's own (linked apps, countries). */
  api: ApiClient;
  security: SecurityClient;
  /** The cache's key for this account (`accountKeyOf`): one account's settings are never shown as another's. */
  account: string;
  slot: string;
  /** This browser's name for the account, which "Confirm it's you" in the accounts app looks it up by. */
  handle: string | null;
  locale: string | null;
  person: ConfirmPerson;
  /** What the strength meter looks for in a new password. */
  firstName: string;
  accountsApp: AccountsApp;
  path: (page?: SecurityPage) => string;
  devicePath: (clientId: string) => string;
  eventPath: (id: string) => string;
  linkedAppsPath: string;
}

const SecurityContext = createContext<SecurityAccount | null>(null);

export function useSecurity() {
  const account = use(SecurityContext);
  if (!account) throw new Error('useSecurity needs a SecurityProvider');
  return account;
}

/** Gives every page under it the account of `slot`, as the session has it now. */
export function SecurityProvider({ session, accountsApp, slot, children }: { session: Session; accountsApp: AccountsApp; slot: string; children: ReactNode }) {
  const { handle, profile } = useStore(session.store);
  const security = useMemo(() => createSecurityClient(session.api), [session.api]);
  const email = profile?.email ?? '';
  const name = profile?.displayName ?? ([profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || email);
  const firstName = profile?.firstName ?? '';
  const locale = profile?.locale ?? null;
  const value = useMemo<SecurityAccount>(
    () => ({
      api: session.api,
      security,
      account: accountKeyOf(slot, handle),
      slot,
      handle,
      locale,
      person: { name, email },
      firstName,
      accountsApp,
      path: (page) => securityPath(slot, page),
      devicePath: (clientId) => devicePath(slot, clientId),
      eventPath: (id) => eventPath(slot, id),
      linkedAppsPath: `/u/${slot}/linked-apps`,
    }),
    [session.api, security, slot, handle, locale, name, email, firstName, accountsApp],
  );
  return <SecurityContext value={value}>{children}</SecurityContext>;
}
