import { tabStorage } from './session';
import type { KeyValueStorage } from './session';
import type { ConfirmChange } from './accounts-app';

/**
 * What an app keeps while the person is away confirming it's them: which change waits, for which account, and the
 * one-time nonce the way back must carry. None of it is secret; it is what makes a way back genuine, so a crafted
 * link (`?confirmed=…&resume=…`) can never run a change by itself. Kept in this tab only, and taken once.
 */
export interface HeldConfirm {
  nonce: string;
  challengeId: string;
  change: ConfirmChange;
  target?: string;
  account: string;
  at: number;
}

const KEY = 'yahel.confirm';
/** A challenge lives 10 minutes on the server; a way back after that is no way back. */
const HELD_FOR = 10 * 60_000;

/** A fresh one-time nonce for a way back: 128 random bits, URL-safe. */
export const confirmNonce = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** Keeps what waits for the confirm, with the nonce (`confirmNonce`) its way back carries. Replaces anything held before. */
export function holdConfirm(held: Omit<HeldConfirm, 'at'>, storage: KeyValueStorage | null = tabStorage(), now = Date.now()) {
  storage?.setItem(KEY, JSON.stringify({ ...held, at: now }));
}

/**
 * The change that waited, when `nonce` is the one held for `account` and is still fresh; `null` otherwise. Whatever was
 * held is forgotten once a nonce is offered, matched or not.
 */
export function takeConfirm(nonce: string | undefined, account: string, storage: KeyValueStorage | null = tabStorage(), now = Date.now()): HeldConfirm | null {
  if (!nonce || !storage) return null;
  let held: Partial<HeldConfirm> | null;
  try {
    held = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<HeldConfirm> | null;
  } catch {
    held = null;
  }
  storage.removeItem(KEY);
  if (!held || held.nonce !== nonce || held.account !== account || typeof held.at !== 'number' || now - held.at > HELD_FOR || now < held.at) return null;
  return held as HeldConfirm;
}
