import { isApiError } from '@yahel/api-client';
import type { PasskeyAssertionOptions, PasskeyCheck } from '@yahel/api-client';
import { CHALLENGE_FRESH_FOR, assertWithPasskey } from './passkeys';
import type { PasskeyEnvironment } from './passkeys';

/** A sensitive change was refused for want of a recent "Confirm it's you" on this session. */
export const isConfirmRequired = (error: unknown) => isApiError(error) && error.code === 'CONFIRM_REQUIRED';

/** The confirm must be with a second step, not the password: 2-Step Verification is in effect. */
export const needsSecondStep = (error: unknown) => isConfirmRequired(error) && isApiError(error) && error.details?.['needs'] === 'secondStep';

/**
 * The browser half of a passkey check that is not a sign-in ("Confirm it's you", "Try it out"). `prepare` fetches the
 * server's challenge ahead, when the screen opens, so that `check`, called from the press, opens the device's prompt at
 * once: some browsers only allow it inside the press itself. A challenge is used once; after a press that did not pass,
 * the next is fetched straight away.
 */
export function createPasskeyChecker<Result>(passkeyCheck: PasskeyCheck<Result>, environment: PasskeyEnvironment) {
  let prepared: { options: Promise<PasskeyAssertionOptions>; at: number } | null = null;
  const checker = {
    /** Never throws; if it fails, `check` asks again. */
    prepare() {
      if (!environment.credentials) return;
      const options = passkeyCheck.begin();
      options.catch(() => undefined);
      prepared = { options, at: Date.now() };
    },
    /** Call from a press handler. Resolves `null` when the prompt was closed, timed out or found no passkey. */
    async check(): Promise<Result | null> {
      const ready = prepared && Date.now() - prepared.at < CHALLENGE_FRESH_FOR ? prepared.options : null;
      prepared = null;
      let passed = false;
      try {
        const options = await (ready ? ready.catch(() => passkeyCheck.begin()) : passkeyCheck.begin());
        const assertion = await assertWithPasskey(options, environment);
        if (!assertion) return null;
        const result = await passkeyCheck.finish(options.challengeToken, assertion);
        passed = true;
        return result;
      } finally {
        if (!passed) checker.prepare();
      }
    },
  };
  return checker;
}

export type PasskeyChecker<Result> = ReturnType<typeof createPasskeyChecker<Result>>;
