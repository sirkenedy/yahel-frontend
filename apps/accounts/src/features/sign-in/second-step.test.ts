import { describe, expect, it } from 'vitest';
import { firstSecondStepWay, secondStepWays } from './second-step';

const all = { textCodes: true, passkeys: true };

describe('second step ways', () => {
  it('offers only what the account has set up and this browser can do', () => {
    expect(secondStepWays({ methods: ['totp', 'passkey', 'sms'], backupCodes: true }, all)).toEqual(['app', 'text', 'passkey', 'backup']);
    expect(secondStepWays({ methods: ['totp', 'passkey', 'sms'], backupCodes: false }, { textCodes: false, passkeys: false })).toEqual(['app']);
    expect(secondStepWays({ methods: ['sms'], backupCodes: true }, all)).toEqual(['text', 'backup']);
  });

  it('reads an answer that names no steps as the app’s code and backup codes', () => {
    expect(secondStepWays(null, all)).toEqual(['app', 'backup']);
  });

  it('opens on the app, else a passkey, else what is left', () => {
    expect(firstSecondStepWay(['app', 'text', 'passkey', 'backup'])).toBe('app');
    expect(firstSecondStepWay(['text', 'passkey', 'backup'])).toBe('passkey');
    expect(firstSecondStepWay(['text', 'backup'])).toBe('text');
    expect(firstSecondStepWay(['backup'])).toBe('backup');
    expect(firstSecondStepWay([])).toBe('app');
  });
});
