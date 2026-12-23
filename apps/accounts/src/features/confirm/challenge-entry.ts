import type { QueryClient } from '@tanstack/react-query';
import { isApiError, passkeyCheckOf } from '@yahel/api-client';
import type { AccountCapabilities, ApiClient, ClientAccount, ConfirmChallenge, ConfirmPassed } from '@yahel/api-client';
import { createSecurityClient } from '@yahel/api-client/security';
import type { SecurityClient } from '@yahel/api-client/security';
import { browserPasskeyEnvironment, createPasskeyChecker } from '@yahel/auth';
import type { PasskeyChecker, PasskeyClient, PasskeyEnvironment, Session } from '@yahel/auth';
import { accountsQuery } from '../../flow/accounts';
import { isSpentChallenge } from './feedback';
import type { ConfirmFacts } from './machine';
import type { ConfirmSearch } from './search';
import { createConfirmStore } from './store';
import type { ConfirmStore } from './store';

export interface ConfirmEntryContext {
  session: Session;
  queryClient: QueryClient;
  capabilities: Pick<AccountCapabilities, 'directory'>;
  passkeys: Pick<PasskeyClient, 'isSupported'> | null;
}

/** What one challenge's screens share for as long as it is open: its state, its client and its passkey check. */
export interface ConfirmSession {
  id: string;
  /** The account the challenge is for. */
  handle: string;
  store: ConfirmStore;
  security: SecurityClient;
  checker: PasskeyChecker<ConfirmPassed>;
}

/**
 * Where the challenge stands for this tab. `signed-out`: the account it names isn't signed in here (or isn't one of
 * this browser's at all), so no answer could reach the session that started it. `unavailable`: it could not be read.
 * Plain data only: what a challenge's screens hold while it is open is `confirmSessionFor`'s.
 */
export type ConfirmEntry =
  | { status: 'ready'; account: ClientAccount | null; challenge: ConfirmChallenge; facts: ConfirmFacts }
  | { status: 'expired' }
  | { status: 'signed-out'; account: ClientAccount | null }
  | { status: 'unavailable' };

let open: ConfirmSession | null = null;

/** The challenge's own state, kept for as long as the page is open and started afresh for another challenge or account. */
export function confirmSessionFor(id: string, handle: string, session: Session, environment: PasskeyEnvironment = browserPasskeyEnvironment()): ConfirmSession {
  if (open?.id === id && open.handle === handle) return open;
  const security = createSecurityClient(session.api);
  const check = passkeyCheckOf(
    () => security.confirm.passkeyBegin(id),
    (body) => security.confirm.passkeyFinish(id, body),
  );
  open = { id, handle, store: createConfirmStore(), security, checker: createPasskeyChecker(check, environment) };
  return open;
}

/**
 * Who to read the challenge as: this tab's own client when it is already that account, else one for the account's
 * slot that leaves this tab where it is. Null when the account isn't signed in in this browser.
 */
async function readerFor({ session }: ConfirmEntryContext, handle: string, account: ClientAccount | null): Promise<ApiClient | null> {
  if (session.store.getState().handle === handle) return session.api;
  return account?.signedIn ? session.clientFor(account.slot, handle) : null;
}

const isSignedOut = (error: unknown) => isApiError(error) && (error.status === 401 || error.code === 'SESSION_EXPIRED');

/**
 * Reads the challenge as the account the link names, without making it this tab's account: a link naming a challenge
 * that isn't there switches nothing. The challenge's own screens never ask for another account.
 */
export async function readChallenge(context: ConfirmEntryContext, search: ConfirmSearch): Promise<ConfirmEntry> {
  const { c: id, account: handle } = search;
  if (!id || !handle) return { status: 'expired' };
  const accounts = await context.queryClient.ensureQueryData(accountsQuery(context.capabilities.directory)).catch(() => null);
  const account = accounts?.find((known) => known.handle === handle) ?? null;
  const reader = await readerFor(context, handle, account);
  if (!reader) return accounts ? { status: 'signed-out', account } : { status: 'unavailable' };

  let challenge: ConfirmChallenge;
  try {
    challenge = await createSecurityClient(reader).confirm.get(id);
  } catch (error) {
    if (isSpentChallenge(error)) return { status: 'expired' };
    return isSignedOut(error) ? { status: 'signed-out', account } : { status: 'unavailable' };
  }
  const facts: ConfirmFacts = { methods: challenge.methods, passkeyOnThisDevice: challenge.passkeyOnThisDevice, passkeysOffered: context.passkeys?.isSupported() ?? false };
  return { status: 'ready', account, challenge, facts };
}

/**
 * Makes the account a challenge was read as this tab's, as choosing it in sign-in does: only once the challenge is
 * known to be real. Resolves false when it can no longer be used. Nothing of another account is cached to clear: the
 * shell sends people here with a page load.
 */
export async function enterAccount(session: Session, handle: string, account: ClientAccount | null) {
  if (session.store.getState().handle === handle) return true;
  return Boolean(account?.signedIn) && (await session.switchTo(account!.slot, handle));
}
