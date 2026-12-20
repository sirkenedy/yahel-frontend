import { useMutation } from '@tanstack/react-query';
import { isApiError, passkeyConfirmationOf } from '@yahel/api-client';
import type { ApiClient, PasskeyAssertionOptions, PasskeyConfirmation } from '@yahel/api-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHALLENGE_FRESH_FOR, assertWithPasskey, browserPasskeyEnvironment } from './passkeys';
import type { PasskeyEnvironment } from './passkeys';

// "Confirm it's you" (step-up): a sensitive change answers 403 CONFIRM_REQUIRED unless this session confirmed, with its
// password or a passkey, in the last ten minutes. Any route may answer it; nothing here keeps a list of them.

export const isConfirmRequired = (error: unknown) => isApiError(error) && error.code === 'CONFIRM_REQUIRED';

/** The person closed "Confirm it's you" without confirming, or left the page: the change is not made, and nothing is said about it. */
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
 * Holds every request that needs "Confirm it's you" until the person has: `withConfirm(run)` runs it, opens the dialog
 * (`isOpen`) on `CONFIRM_REQUIRED`, and once `confirmed()` tries each held request once more. `cancel()` ends every held
 * one with `ConfirmCancelled`, as does the gate going away. The dialog itself is the app's, from `@yahel/ui`
 * (`ConfirmIdentityDialog`), with `useConfirmIdentity` behind it.
 */
export function useConfirmGate() {
  const [isOpen, setOpen] = useState(false);
  const waiting = useRef<{ resolve: () => void; reject: (error: Error) => void }[]>([]);
  const ask = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        waiting.current.push({ resolve, reject });
        setOpen(true);
      }),
    [],
  );
  const withConfirm = useCallback(<T,>(run: () => Promise<T>) => confirmAndRetry(run, ask), [ask]);
  const settle = useCallback((confirmed: boolean) => {
    const held = waiting.current;
    waiting.current = [];
    for (const request of held) {
      if (confirmed) request.resolve();
      else request.reject(new ConfirmCancelled());
    }
    setOpen(false);
  }, []);
  useEffect(() => () => settle(false), [settle]);
  const confirmed = useCallback(() => settle(true), [settle]);
  const cancel = useCallback(() => settle(false), [settle]);
  return { isOpen, withConfirm, confirmed, cancel };
}

export type WithConfirm = ReturnType<typeof useConfirmGate>['withConfirm'];

/**
 * The browser half of confirming with a passkey. `prepare` fetches the server's challenge ahead, when the step or dialog
 * opens, so that `confirm`, called from the press, opens the device's prompt at once: some browsers only allow it inside
 * the press itself. A challenge is used once; after a press that did not confirm, the next is fetched straight away.
 */
export function createPasskeyConfirmer(confirmation: PasskeyConfirmation, environment: PasskeyEnvironment) {
  let prepared: { options: Promise<PasskeyAssertionOptions>; at: number } | null = null;
  const confirmer = {
    /** Never throws; if it fails, `confirm` asks again. */
    prepare() {
      if (!environment.credentials) return;
      const options = confirmation.begin();
      options.catch(() => undefined);
      prepared = { options, at: Date.now() };
    },
    /** Call from a press handler. Resolves `false` when the prompt was closed, timed out or found no passkey. */
    async confirm() {
      const ready = prepared && Date.now() - prepared.at < CHALLENGE_FRESH_FOR ? prepared.options : null;
      prepared = null;
      let confirmed = false;
      try {
        const options = await (ready ? ready.catch(() => confirmation.begin()) : confirmation.begin());
        const assertion = await assertWithPasskey(options, environment);
        if (!assertion) return false;
        await confirmation.finish(options.challengeToken, assertion);
        confirmed = true;
        return true;
      } finally {
        if (!confirmed) confirmer.prepare();
      }
    },
  };
  return confirmer;
}

/** The passkey was not given: the prompt was closed or timed out. Not an error to show. */
class PromptClosed extends Error {}

/** The password route's answer for an account without a password. */
const isNoPassword = (error: unknown) => isApiError(error) && error.status === 403 && error.code === 'FORBIDDEN';

/** What is wrong at the password field: nothing typed, or the wrong password (or passkey). */
export type ConfirmProblem = 'empty' | 'wrong' | null;
/** What went wrong that the field cannot say: too many tries (429), or anything else (connection, server). */
export type ConfirmFailure = 'too-many' | 'failed' | null;

export const confirmFailureOf = (error: unknown): ConfirmFailure => {
  if (!error || error instanceof PromptClosed || (isApiError(error) && error.code === 'INVALID_CREDENTIALS')) return null;
  return isApiError(error) && (error.status === 429 || error.code === 'TOO_MANY_REQUESTS') ? 'too-many' : 'failed';
};

export interface ConfirmIdentityOptions {
  withPasskey: boolean;
  /** The step or dialog is showing: an account without a password has its passkey challenge fetched ahead. */
  active: boolean;
  onConfirmed: () => void;
  /** The server says the account has no password: confirm with a passkey instead. */
  onNoPassword?: () => void;
  environment?: () => PasskeyEnvironment;
}

/**
 * "Confirm it's you" itself: with the password, or for an account without one with a passkey. One request per press,
 * even when a second press lands before the busy state is drawn; a wrong password leaves the person where they are, with
 * `problem` set. The password is never the request's input, so the query client keeps no copy of it, and nothing of a
 * confirmation stays in its cache once it is done. The app words `problem` and `failure`.
 */
export function useConfirmIdentity(api: ApiClient, { withPasskey, active, onConfirmed, onNoPassword, environment = browserPasskeyEnvironment }: ConfirmIdentityOptions) {
  const [password, setPassword] = useState('');
  const typed = useRef('');
  const busy = useRef(false);
  const [problem, setProblem] = useState<ConfirmProblem>(null);
  const passkey = useMemo(() => createPasskeyConfirmer(passkeyConfirmationOf(api), environment()), [api, environment]);
  useEffect(() => {
    if (active && withPasskey) passkey.prepare();
  }, [active, withPasskey, passkey]);
  const confirm = useMutation({
    gcTime: 0,
    mutationFn: async () => {
      if (!withPasskey) return void (await api.me.confirm.password({ password: typed.current }));
      if (!(await passkey.confirm())) throw new PromptClosed();
    },
    onSuccess: () => {
      typed.current = '';
      setPassword('');
      setProblem(null);
      confirm.reset();
      onConfirmed();
    },
    onError: (error) => {
      if (isApiError(error) && error.code === 'INVALID_CREDENTIALS') setProblem('wrong');
      if (!withPasskey && isNoPassword(error) && onNoPassword) {
        confirm.reset();
        onNoPassword();
      }
    },
    onSettled: () => {
      busy.current = false;
    },
  });
  const { reset: resetRequest, isError } = confirm;
  const reset = useCallback(() => {
    resetRequest();
    typed.current = '';
    setPassword('');
    setProblem(null);
  }, [resetRequest]);
  return {
    password,
    setPassword: (value: string) => {
      typed.current = value;
      setPassword(value);
      setProblem(null);
      if (isError) resetRequest();
    },
    problem,
    failure: confirmFailureOf(confirm.error),
    isPending: confirm.isPending,
    submit: () => {
      if (busy.current) return;
      if (!withPasskey && !typed.current) return setProblem('empty');
      busy.current = true;
      confirm.mutate();
    },
    reset,
  };
}
