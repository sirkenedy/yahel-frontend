import { describe, expect, it } from 'vitest';
import { confirmNonce, holdConfirm, takeConfirm } from './confirm-hold';
import type { KeyValueStorage } from './session';

const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value), removeItem: (key) => void data.delete(key) };
};

describe('holding a change while the person confirms it is them', () => {
  it('gives it back once, for the nonce and account it was held for', () => {
    const storage = memory();
    const nonce = confirmNonce();
    holdConfirm({ nonce, challengeId: 'ch-1', change: 'passkey-remove', target: 'cred-1', account: '0:h' }, storage, 1_000);
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{20,}$/);
    expect(takeConfirm(nonce, '0:h', storage, 2_000)).toMatchObject({ challengeId: 'ch-1', change: 'passkey-remove', target: 'cred-1' });
    expect(takeConfirm(nonce, '0:h', storage, 2_000)).toBeNull();
  });

  it('refuses its own nonce for another account, or a stale hold, and forgets the hold', () => {
    for (const [account, at] of [['1:other', 2_000], ['0:h', 1_000 + 11 * 60_000]] as const) {
      const storage = memory();
      const nonce = confirmNonce();
      holdConfirm({ nonce, challengeId: 'ch-1', change: 'two-step-off', account: '0:h' }, storage, 1_000);
      expect(takeConfirm(nonce, account, storage, at)).toBeNull();
      expect(storage.data.size).toBe(0);
    }
  });

  it('refuses a forged or missing nonce and keeps the genuine change waiting for its own way back', () => {
    for (const offered of [confirmNonce(), 'forged', undefined]) {
      const storage = memory();
      const nonce = confirmNonce();
      holdConfirm({ nonce, challengeId: 'ch-1', change: 'two-step-off', account: '0:h' }, storage, 1_000);
      expect(takeConfirm(offered, '0:h', storage, 2_000)).toBeNull();
      expect(takeConfirm(nonce, '0:h', storage, 3_000)).toMatchObject({ challengeId: 'ch-1', change: 'two-step-off' });
    }
  });

  it('forgets an expired hold whatever nonce is offered', () => {
    const storage = memory();
    holdConfirm({ nonce: confirmNonce(), challengeId: 'ch-1', change: 'two-step-off', account: '0:h' }, storage, 1_000);
    expect(takeConfirm('forged', '0:h', storage, 1_000 + 11 * 60_000)).toBeNull();
    expect(storage.data.size).toBe(0);
  });

  it('keeps nothing secret: only the change, its id, the account key, the challenge and the time', () => {
    const storage = memory();
    holdConfirm({ nonce: confirmNonce(), challengeId: 'ch-1', change: 'phone-remove', target: 'ph-1', account: '0:h' }, storage, 1_000);
    expect(Object.keys(JSON.parse([...storage.data.values()][0]!)).sort()).toEqual(['account', 'at', 'challengeId', 'change', 'nonce', 'target']);
  });
});
