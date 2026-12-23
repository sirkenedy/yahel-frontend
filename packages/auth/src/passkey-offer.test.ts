import { describe, expect, it } from 'vitest';
import { PASSKEY_OFFER_SNOOZE, passkeyOfferKey, passkeyOfferSnoozed, snoozePasskeyOffer } from './passkey-offer';

const memory = () => {
  const data: Record<string, string> = {};
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => void (data[key] = value), removeItem: (key: string) => void delete data[key] };
};

describe('passkey offer snooze', () => {
  it('holds "Not now" for 30 days, for that account only, keyed by its handle', () => {
    const storage = memory();
    const now = 1_800_000_000_000;
    snoozePasskeyOffer('h-0', storage, now);

    expect(storage.data).toEqual({ [passkeyOfferKey('h-0')]: String(now) });
    expect(Object.keys(storage.data)[0]).not.toContain('h-0');
    expect(passkeyOfferSnoozed('h-0', storage, now + PASSKEY_OFFER_SNOOZE - 1)).toBe(true);
    expect(passkeyOfferSnoozed('h-0', storage, now + PASSKEY_OFFER_SNOOZE)).toBe(false);
    expect(passkeyOfferSnoozed('h-1', storage, now)).toBe(false);
  });

  it('reads nothing it can’t make sense of, or storage it can’t reach, as not snoozed', () => {
    const storage = memory();
    storage.data[passkeyOfferKey('h-0')] = 'soon';
    expect(passkeyOfferSnoozed('h-0', storage)).toBe(false);
    expect(passkeyOfferSnoozed('h-0', null)).toBe(false);
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => undefined };
    expect(passkeyOfferSnoozed('h-0', broken)).toBe(false);
    expect(() => snoozePasskeyOffer('h-0', broken)).not.toThrow();
  });

  it('keys each handle apart, the same way every time', () => {
    expect(passkeyOfferKey('handle-0-amara')).toBe(passkeyOfferKey('handle-0-amara'));
    expect(passkeyOfferKey('handle-0-amara')).not.toBe(passkeyOfferKey('handle-1-amara'));
    expect(passkeyOfferKey('handle-0-amara')).toMatch(/^yahel\.passkey-offer\.[0-9a-f]{8}$/);
  });

  it('doesn’t trust a time from the future', () => {
    const storage = memory();
    snoozePasskeyOffer('h-0', storage, 2_000);
    expect(passkeyOfferSnoozed('h-0', storage, 1_000)).toBe(false);
  });
});
