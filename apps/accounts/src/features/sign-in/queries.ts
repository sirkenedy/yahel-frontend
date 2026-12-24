import { queryOptions } from '@tanstack/react-query';
import type { ApiClient, RecoveryChannels } from '@yahel/api-client';
import type { PasskeyClient, PasskeyRegistrar } from '@yahel/auth';

// These run before anyone is signed in, so the keys carry the feature and no account context;
// they are cleared with everything else on sign-out.

// The server keeps a challenge 60 seconds; the passkey client asks again at the press for one older than 50.
const CHALLENGE_LIFETIME = 50_000;

/** Asks the server for a passkey challenge ahead of the press. The challenge itself stays inside the passkey client. */
export const passkeyChallengeQuery = (passkeys: PasskeyClient | null, email: string | null) =>
  queryOptions({
    queryKey: ['sign-in', 'passkey-challenge', email],
    queryFn: () => {
      passkeys?.prepare(email ?? undefined);
      return true;
    },
    staleTime: CHALLENGE_LIFETIME,
    gcTime: 0,
  });

export const recoveryOptionsQuery = (recovery: RecoveryChannels, email: string | null) =>
  queryOptions({
    queryKey: ['sign-in', 'recovery-options', email],
    queryFn: () => recovery.options(email ?? ''),
    enabled: email !== null,
    staleTime: Infinity,
  });

/** The app an OAuth sign-in is for, by its request id; public. No abort signal: a page read, not a type-ahead (CLAUDE.md). */
export const oauthRequestQuery = (api: ApiClient, requestId: string | undefined) =>
  queryOptions({
    queryKey: ['sign-in', 'oauth-request', requestId],
    queryFn: () => api.oauth.request(requestId ?? ''),
    enabled: requestId !== undefined,
    staleTime: Infinity,
    retry: false,
  });

/**
 * Asks for a passkey challenge for the second step once the person has chosen the passkey there, and keeps it fresh while
 * they look at it, so the prompt opens inside the press. Every begin is an audited call, so someone answering with a code
 * never sends one.
 */
export const secondStepPasskeyQuery = (prepare: () => void, challengeToken: string | null) =>
  queryOptions({
    queryKey: ['sign-in', 'second-step-passkey', challengeToken],
    queryFn: () => {
      prepare();
      return true;
    },
    staleTime: CHALLENGE_LIFETIME,
    refetchInterval: CHALLENGE_LIFETIME,
    gcTime: 0,
  });

/** Asks for a passkey creation challenge while "Simplify your sign-in" is open, so Continue opens the prompt inside the press. */
export const passkeyCreationQuery = (registrar: PasskeyRegistrar | null) =>
  queryOptions({
    queryKey: ['sign-in', 'passkey-creation'],
    queryFn: async () => {
      await registrar?.prepare();
      return true;
    },
    staleTime: CHALLENGE_LIFETIME,
    refetchInterval: CHALLENGE_LIFETIME,
    gcTime: 0,
  });
