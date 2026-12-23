import { queryOptions } from '@tanstack/react-query';
import type { PasskeyChecker } from '@yahel/auth';
import { enterChallenge } from './challenge-entry';
import type { ConfirmEntryContext } from './challenge-entry';
import type { ConfirmSearch } from './search';

// The server keeps a passkey challenge 60 seconds; a fresh one is fetched before that while the step is open.
const PASSKEY_CHALLENGE_LIFETIME = 50_000;

/** Asks for the passkey challenge ahead of the press, so the prompt opens inside it. The challenge stays in the checker. */
export const passkeyChallengeQuery = (checker: PasskeyChecker<unknown>, id: string) =>
  queryOptions({
    queryKey: ['confirm', 'passkey-challenge', id],
    queryFn: () => {
      checker.prepare();
      return true;
    },
    staleTime: PASSKEY_CHALLENGE_LIFETIME,
    refetchInterval: PASSKEY_CHALLENGE_LIFETIME,
    gcTime: 0,
  });

/**
 * The challenge entered as the account the link names: this tab is switched to it (as choosing it in sign-in does)
 * and the challenge read. Read once per challenge; what it holds lasts as long as the page.
 */
export const challengeEntryQuery = (context: ConfirmEntryContext, search: ConfirmSearch) =>
  queryOptions({
    queryKey: ['confirm', search.account, 'entry', search.c],
    queryFn: () => enterChallenge(context, search),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
