import { queryOptions } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { isApiError, passkeyCheckOf } from '@yahel/api-client';
import type { AccountCapabilities, ClientAccount, ConfirmChallenge, ConfirmPassed } from '@yahel/api-client';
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
  store: ConfirmStore;
  security: SecurityClient;
  checker: PasskeyChecker<ConfirmPassed>;
}

/**
 * Where the challenge stands for this tab. `signed-out`: the account it names isn't signed in here (or isn't one of
 * this browser's at all), so no answer could reach the session that started it. `unavailable`: it could not be read.
 */
export type ConfirmEntry =
  | { status: 'ready'; account: ClientAccount | null; challenge: ConfirmChallenge; facts: ConfirmFacts; flow: ConfirmSession }
  | { status: 'expired' }
  | { status: 'signed-out'; account: ClientAccount | null }
  | { status: 'unavailable' };

/**
 * The challenge, as its account sees it: the masked address, the ways set up and where a text would go. Keyed by the
 * account's handle, so another account's answer is never read. Read once: an answered challenge can't be read again.
 */
const challengeQuery = (security: SecurityClient, handle: string, id: string) =>
  queryOptions({
    queryKey: ['confirm', handle, 'challenge', id],
    queryFn: () => security.confirm.get(id),
    staleTime: Infinity,
    retry: false,
  });

let open: ConfirmSession | null = null;

/** The challenge's own state, kept for as long as the page is open and started afresh for another challenge. */
function sessionFor(id: string, session: Session, environment: PasskeyEnvironment): ConfirmSession {
  if (open?.id === id) return open;
  const security = createSecurityClient(session.api);
  const check = passkeyCheckOf(
    () => security.confirm.passkeyBegin(id),
    (body) => security.confirm.passkeyFinish(id, body),
  );
  open = { id, store: createConfirmStore(), security, checker: createPasskeyChecker(check, environment) };
  return open;
}

/**
 * Makes the account the link names this tab's account, as choosing it in sign-in does. Resolves false when it isn't
 * signed in in this browser. Nothing of another account is cached to clear: the shell sends people here with a page
 * load, and the challenge itself is read under the account's handle.
 */
async function beAccount({ session }: ConfirmEntryContext, handle: string, account: ClientAccount | null) {
  if (session.store.getState().handle === handle) return true;
  return Boolean(account?.signedIn) && (await session.switchTo(account!.slot, account!.handle));
}

const isSignedOut = (error: unknown) => isApiError(error) && (error.status === 401 || error.code === 'SESSION_EXPIRED');

/** Opens the challenge as the account it is for and reads it. The challenge's own screens never ask for another account. */
export async function enterChallenge(context: ConfirmEntryContext, search: ConfirmSearch, environment: PasskeyEnvironment = browserPasskeyEnvironment()): Promise<ConfirmEntry> {
  const { c: id, account: handle } = search;
  if (!id || !handle) return { status: 'expired' };
  const accounts = await context.queryClient.ensureQueryData(accountsQuery(context.capabilities.directory)).catch(() => null);
  const account = accounts?.find((known) => known.handle === handle) ?? null;
  if (!(await beAccount(context, handle, account))) return accounts ? { status: 'signed-out', account } : { status: 'unavailable' };

  const flow = sessionFor(id, context.session, environment);
  if (flow.store.getState().expired) return { status: 'expired' };
  let challenge: ConfirmChallenge;
  try {
    challenge = await context.queryClient.ensureQueryData(challengeQuery(flow.security, handle, id));
  } catch (error) {
    if (isSpentChallenge(error)) return { status: 'expired' };
    return isSignedOut(error) ? { status: 'signed-out', account } : { status: 'unavailable' };
  }
  const facts: ConfirmFacts = { methods: challenge.methods, passkeyOnThisDevice: challenge.passkeyOnThisDevice, passkeysOffered: context.passkeys?.isSupported() ?? false };
  return { status: 'ready', account, challenge, facts, flow };
}
