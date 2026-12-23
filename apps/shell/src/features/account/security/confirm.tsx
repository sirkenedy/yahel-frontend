import { useMutation } from '@tanstack/react-query';
import { confirmNonce, holdConfirm, isConfirmRequired, needsSecondStep, takeConfirm } from '@yahel/auth';
import type { ConfirmChange } from '@yahel/auth';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { returnPathOf } from './confirm-return';
import type { ConfirmReturnSearch } from './confirm-return';
import { useSecurity } from './context';

// "Confirm it's you" happens in the accounts app (sign-in boards 12 to 19). A change the server refuses with
// CONFIRM_REQUIRED starts a challenge holding the way back here, `?confirmed=<nonce>`; the change and its target are held
// in this tab against that nonce (`holdConfirm`), and the page goes to the accounts app. Back here, the change held for it
// runs once more by itself. A change that needs something
// typed first (a new password, a phone number) asks before the form opens instead, so nothing typed is lost.

/** The server keeps a confirm 10 minutes; this tab trusts its own for a little less. */
const FRESH_FOR = 9 * 60_000;
/** When this tab last came back from "Confirm it's you", by account. In memory only: a reload asks again, which is safe. */
const confirmedAt = new Map<string, number>();

interface ConfirmGate {
  /** Starts "Confirm it's you" for `change` and goes to the accounts app. Rejects when the challenge can't be started. */
  start: (change: ConfirmChange, options?: { target?: string; secondStep?: boolean }) => Promise<void>;
  /** The change the page is leaving to confirm, while it goes. */
  leavingFor: ConfirmChange | null;
  /** The change to finish now that the person is back from confirming, given once. */
  take: (change: ConfirmChange) => { target?: string } | null;
  /** Whether `change` is waiting to be finished, without taking it. */
  isWaiting: (change: ConfirmChange) => boolean;
  /** The change waiting to be finished, if any, without taking it. */
  waitingChange: () => ConfirmChange | null;
  /** This tab came back from confirming in the last few minutes. */
  isFresh: () => boolean;
}

const ConfirmContext = createContext<ConfirmGate | null>(null);

const useConfirmGate = () => {
  const gate = use(ConfirmContext);
  if (!gate) throw new Error('This needs a ConfirmProvider');
  return gate;
};

export interface ConfirmProviderProps {
  /** The page's path, without its search. */
  pathname: string;
  returned: ConfirmReturnSearch;
  /** Takes the way back out of the address, so a reload or Back doesn't run the change again. */
  clearReturn: () => void;
  /** Goes to the accounts app. */
  leave: (href: string) => void;
  children: ReactNode;
}

/** The one "Confirm it's you" of Security and sign-in. Render it keyed by the account. */
export function ConfirmProvider({ pathname, returned, clearReturn, leave, children }: ConfirmProviderProps) {
  const { security, account, handle, accountsApp } = useSecurity();
  const [leavingFor, setLeavingFor] = useState<ConfirmChange | null>(null);
  // What to finish: only the change this tab held for the nonce the way back carries, read once. A crafted link names a
  // nonce nobody held, so it finishes nothing and counts as no confirm.
  const waiting = useRef<{ held: { change: ConfirmChange; target?: string } | null; genuine: boolean } | null>(null);
  if (waiting.current == null) {
    const held = takeConfirm(returned.confirmed, account);
    waiting.current = { held: held ? { change: held.change, ...(held.target ? { target: held.target } : {}) } : null, genuine: held !== null };
  }
  useEffect(() => {
    if (waiting.current?.genuine) confirmedAt.set(account, Date.now());
    if (returned.returning) clearReturn();
  }, [returned, clearReturn, account]);

  const start = useCallback(
    async (change: ConfirmChange, { target, secondStep }: { target?: string; secondStep?: boolean } = {}) => {
      // The accounts app finds the account by its handle; without one it would have nothing to confirm as.
      if (!handle) throw new Error('This account has no handle in this browser');
      setLeavingFor(change);
      try {
        const nonce = confirmNonce();
        const { challengeId } = await security.confirm.start({ returnPath: returnPathOf(pathname, nonce), ...(secondStep ? { secondStep } : {}) });
        holdConfirm({ nonce, challengeId, change, ...(target ? { target } : {}), account });
        leave(accountsApp.confirm(challengeId, handle, change));
      } catch (error) {
        setLeavingFor(null);
        throw error;
      }
    },
    [security, pathname, leave, accountsApp, handle, account],
  );
  const take = useCallback(
    (change: ConfirmChange) => {
      const box = waiting.current;
      const held = box?.held;
      if (!box || held?.change !== change) return null;
      box.held = null;
      return held.target ? { target: held.target } : {};
    },
    [],
  );
  const isWaiting = useCallback((change: ConfirmChange) => waiting.current?.held?.change === change, []);
  const waitingChange = useCallback(() => waiting.current?.held?.change ?? null, []);
  const isFresh = useCallback(() => Date.now() - (confirmedAt.get(account) ?? 0) < FRESH_FOR, [account]);
  const gate = useMemo(() => ({ start, leavingFor, take, isWaiting, waitingChange, isFresh }), [start, leavingFor, take, isWaiting, waitingChange, isFresh]);
  return <ConfirmContext value={gate}>{children}</ConfirmContext>;
}

export interface GuardedChangeOptions<Target extends string | undefined, Data> {
  change: ConfirmChange;
  /**
   * A 2-Step change while 2-Step Verification is on: the confirm must be a second step, so the challenge leaves out the
   * password from the start, rather than after a password confirm the server then turns down.
   */
  secondStep?: boolean;
  run: (target: Target) => Promise<Data>;
  onSuccess?: (data: Data, target: Target) => void;
}

/**
 * A change the server may want "Confirm it's you" for: `run(target)` sends it, at most once at a time; a refusal for want
 * of a confirm goes to the accounts app (with a second step when the server asks for one), and back here the change runs
 * again by itself with the same target. `error` is any other failure; the request keeps nothing after it settles.
 */
export function useGuardedChange<Target extends string | undefined = undefined, Data = unknown>({ change, secondStep = false, run, onSuccess }: GuardedChangeOptions<Target, Data>) {
  const gate = useConfirmGate();
  const [startFailed, setStartFailed] = useState<unknown>(null);
  // Back from confirming, a second refusal is told rather than sending the person round again.
  const resumed = useRef(false);
  const mutation = useMutation({
    mutationFn: run,
    gcTime: 0,
    onSuccess,
    onError: (error, target) => {
      if (!isConfirmRequired(error)) return;
      // Back from a password confirm that wasn't enough, once more with a second step; otherwise a second refusal is told.
      const wantsSecondStep = needsSecondStep(error);
      if (resumed.current && !(wantsSecondStep && !secondStep)) return void setStartFailed(error);
      gate.start(change, { ...(target ? { target } : {}), secondStep: secondStep || wantsSecondStep }).catch(setStartFailed);
    },
  });
  const { mutate } = mutation;
  const send = useCallback(
    (target: Target) => {
      if (mutation.isPending || gate.leavingFor) return;
      resumed.current = false;
      setStartFailed(null);
      mutate(target);
    },
    [mutate, mutation.isPending, gate.leavingFor],
  );
  const { take } = gate;
  useEffect(() => {
    const back = take(change);
    if (!back) return;
    resumed.current = true;
    mutate(back.target as Target);
  }, [take, change, mutate]);
  const confirming = isConfirmRequired(mutation.error) && !startFailed;
  return {
    send,
    isPending: mutation.isPending || gate.leavingFor === change || confirming,
    error: startFailed ?? (isConfirmRequired(mutation.error) ? null : mutation.error),
    data: mutation.data,
    isSuccess: mutation.isSuccess,
    reset: () => {
      setStartFailed(null);
      mutation.reset();
    },
  };
}

/**
 * "Confirm it's you" before a form whose answer can't wait in the address (a new password, a phone number). `ask()`
 * opens it at once when this tab confirmed in the last few minutes, otherwise goes to confirm and opens it on the way
 * back. `isOpen` says it may show; `close()` ends it. `secondStep` as for `useGuardedChange` (a 2-Step phone while 2-Step
 * Verification is on).
 */
export function useConfirmFirst(change: ConfirmChange, { secondStep = false }: { secondStep?: boolean } = {}) {
  const gate = useConfirmGate();
  // Back from confirming for this form, it opens at once.
  const [isOpen, setOpen] = useState(() => gate.isWaiting(change));
  const [error, setError] = useState<unknown>(null);
  const { take } = gate;
  useEffect(() => void take(change), [take, change]);
  const ask = useCallback(() => {
    if (gate.leavingFor) return;
    setError(null);
    if (gate.isFresh()) setOpen(true);
    else gate.start(change, { secondStep }).catch(setError);
  }, [gate, change, secondStep]);
  /**
   * The server wanted a confirm after all (it ran out meanwhile, or a password confirm wasn't enough): goes now, whatever
   * this tab thought. Pass the refusal, so a second step is asked for when the server wants one.
   */
  const again = useCallback(
    (refusal?: unknown) => {
      setOpen(false);
      gate.start(change, { secondStep: secondStep || needsSecondStep(refusal) }).catch(setError);
    },
    [gate, change, secondStep],
  );
  return { isOpen, ask, again, close: useCallback(() => setOpen(false), []), isLeaving: gate.leavingFor === change, error };
}

/** The change this page is back to finish, read once as it opens: a page opens the part that finishes it. */
export function useReturningChange() {
  const gate = useConfirmGate();
  const [change] = useState(gate.waitingChange);
  return change;
}
