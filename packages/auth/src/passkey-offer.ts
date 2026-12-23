import { browserStorage } from './session';
import type { KeyValueStorage } from './session';

/** "Not now" on "Simplify your sign-in" holds for 30 days, on this browser, for that account. */
export const PASSKEY_OFFER_SNOOZE = 30 * 86_400_000;

/**
 * By the account's handle, hashed (32-bit FNV-1a), so storage holds neither who the account is nor the handle that
 * names it here (rulebook 4.1). A collision between two of one browser's ten accounts would only share a "Not now".
 */
export const passkeyOfferKey = (handle: string) => {
  let hash = 0x811c9dc5;
  for (const char of handle) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return `yahel.passkey-offer.${hash.toString(16).padStart(8, '0')}`;
};
const keyOf = passkeyOfferKey;

/** Whether "Not now" was pressed for this account on this browser in the last 30 days. Storage that can't be read counts as not. */
export function passkeyOfferSnoozed(handle: string, storage: KeyValueStorage | null = browserStorage(), now = Date.now()) {
  try {
    const at = Number(storage?.getItem(keyOf(handle)));
    return Number.isFinite(at) && at > 0 && at <= now && now - at < PASSKEY_OFFER_SNOOZE;
  } catch {
    return false;
  }
}

/** Remembers "Not now" for this account on this browser. Holds only the time it was pressed. */
export function snoozePasskeyOffer(handle: string, storage: KeyValueStorage | null = browserStorage(), now = Date.now()) {
  try {
    storage?.setItem(keyOf(handle), String(now));
  } catch {
    // Storage full or blocked: the offer just comes back next time.
  }
}
