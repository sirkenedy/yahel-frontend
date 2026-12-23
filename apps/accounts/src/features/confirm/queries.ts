import { queryOptions } from '@tanstack/react-query';
import { readChallenge } from './challenge-entry';
import type { ConfirmEntryContext, ConfirmSession } from './challenge-entry';
import type { ConfirmSearch } from './search';

// The server keeps a passkey challenge 60 seconds; a fresh one is fetched before that while the step is open.
const PASSKEY_CHALLENGE_LIFETIME = 50_000;

/** Asks for the passkey challenge ahead of the press, so the prompt opens inside it. The challenge stays in the checker. */
export const passkeyChallengeQuery = ({ checker, handle, id }: Pick<ConfirmSession, 'checker' | 'handle' | 'id'>) =>
  queryOptions({
    queryKey: ['confirm', handle, 'passkey-challenge', id],
    queryFn: () => {
      checker.prepare();
      return true;
    },
    staleTime: PASSKEY_CHALLENGE_LIFETIME,
    refetchInterval: PASSKEY_CHALLENGE_LIFETIME,
    gcTime: 0,
  });

/**
 * The challenge, read as the account the link names, and where it stands. Only data: the tab is switched to the account
 * after a ready read, outside the query. Read once per challenge, since an answered one can't be read again.
 */
export const challengeEntryQuery = (context: ConfirmEntryContext, search: ConfirmSearch) =>
  queryOptions({
    queryKey: ['confirm', search.account, 'entry', search.c],
    queryFn: () => readChallenge(context, search),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
