import { useMutation } from '@tanstack/react-query';
import { isApiError, passkeyConfirmationOf } from '@yahel/api-client';
import type { ApiClient } from '@yahel/api-client';
import { useCallback, useRef, useState } from 'react';
import { assertWithPasskey, browserPasskeyEnvironment } from './passkeys';
import type { PasskeyEnvironment } from './passkeys';

// "Confirm it's you" (step-up): a sensitive change answers 403 CONFIRM_REQUIRED unless this session confirmed, with its
// password or a passkey, in the last ten minutes. Any route may answer it; nothing here keeps a list of them.

export const isConfirmRequired = (error: unknown) => isApiError(error) && error.code === 'CONFIRM_REQUIRED';

/** The person closed "Confirm it's you" without confirming: the change is not made, and nothing is said about it. */
export class ConfirmCancelled extends Error {
  constructor() {
    super('Confirm it’s you was closed');
  }
}

export const isConfirmCancelled = (error: unknown) => error instanceof ConfirmCancelled;

/**
 * Runs `run`. When the server answers `CONFIRM_REQUIRED`, `ask` is awaited (it rejects when the person gives up) and
 * `run` is tried once more, whatever it answers then. Any other answer is `run`'s own.
 */
export async function confirmAndRetry<T>(run: () => Promise<T>, ask: () => Promise<void>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isConfirmRequired(error)) throw error;
  }
  await ask();
  return run();
}

/**
 * Holds a request that needs "Confirm it's you" until the person has: `withConfirm(run)` runs it, opens the dialog
 * (`isOpen`) on `CONFIRM_REQUIRED` and tries once more after `confirmed()`; `cancel()` ends it with `ConfirmCancelled`.
 * The dialog itself is the app's, from `@yahel/ui` (`ConfirmIdentityDialog`), with `useConfirmIdentity` behind it.
 */
export function useConfirmGate() {
  const [isOpen, setOpen] = useState(false);
  const waiting = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);
  const ask = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        waiting.current?.reject(new ConfirmCancelled());
        waiting.current = { resolve, reject };
        setOpen(true);
      }),
    [],
  );
  const withConfirm = useCallback(<T>(run: () => Promise<T>) => confirmAndRetry(run, ask), [ask]);
  const settle = (confirmed: boolean) => {
    if (confirmed) waiting.current?.resolve();
    else waiting.current?.reject(new ConfirmCancelled());
    waiting.current = null;
    setOpen(false);
  };
  return { isOpen, withConfirm, confirmed: () => settle(true), cancel: () => settle(false) };
}

export type WithConfirm = ReturnType<typeof useConfirmGate>['withConfirm'];

/** The passkey was not given: the prompt was closed or timed out. Not an error to show. */
class PromptClosed extends Error {}

/** What is wrong at the password field: nothing typed, or the wrong password (or passkey). */
export type ConfirmProblem = 'empty' | 'wrong' | null;
/** What went wrong that the field cannot say: too many tries (429), or anything else (connection, server). */
export type ConfirmFailure = 'too-many' | 'failed' | null;

/**
 * "Confirm it's you" itself: with the password, or for an account without one with a passkey. One request per press; a
 * wrong password leaves the person where they are, with `problem` set. The app words `problem` and `failure`.
 */
export function useConfirmIdentity(api: ApiClient, { withPasskey, onConfirmed, environment = browserPasskeyEnvironment }: { withPasskey: boolean; onConfirmed: () => void; environment?: () => PasskeyEnvironment }) {
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<ConfirmProblem>(null);
  const confirm = useMutation({
    mutationFn: async (typed: string) => {
      if (!withPasskey) return api.me.confirm.password({ password: typed });
      const confirmation = passkeyConfirmationOf(api);
      const options = await confirmation.begin();
      const assertion = await assertWithPasskey(options, environment());
      if (!assertion) throw new PromptClosed();
      return confirmation.finish(options.challengeToken, assertion);
    },
    onSuccess: () => {
      setPassword('');
      setProblem(null);
      onConfirmed();
    },
    onError: (error) => {
      if (isApiError(error) && error.code === 'INVALID_CREDENTIALS') setProblem('wrong');
    },
  });
  const error = confirm.error;
  const failure: ConfirmFailure = !error || error instanceof PromptClosed || (isApiError(error) && error.code === 'INVALID_CREDENTIALS') ? null : isApiError(error) && (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') ? 'too-many' : 'failed';
  return {
    password,
    setPassword: (value: string) => {
      setPassword(value);
      setProblem(null);
    },
    problem,
    failure,
    isPending: confirm.isPending,
    submit: () => {
      if (!withPasskey && !password) return setProblem('empty');
      confirm.mutate(password);
    },
    reset: () => {
      confirm.reset();
      setPassword('');
      setProblem(null);
    },
  };
}
