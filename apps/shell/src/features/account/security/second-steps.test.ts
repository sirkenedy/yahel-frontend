import { describe, expect, it } from 'vitest';
import { momentOf, passkeyIconOf, passkeyNameOf, passkeyNames, turnsOffTwoStep } from './security';

const now = new Date('2026-12-20T15:00:00.000Z');

describe('momentOf', () => {
  it('says “just now” in the first minute, the hours today, and the day after that', () => {
    expect(momentOf('2026-12-20T14:59:30.000Z', now, 'en-GB', 'just now')).toBe('just now');
    expect(momentOf('2026-12-20T13:00:00.000Z', now, 'en-GB', 'just now')).toBe('2 hours ago');
    expect(momentOf('2026-12-01T10:00:00.000Z', now, 'en-GB', 'just now')).toBe('1 Dec');
    expect(momentOf('2025-12-01T10:00:00.000Z', now, 'en-GB', 'just now')).toBe('1 Dec 2025');
  });
});

describe('turnsOffTwoStep', () => {
  it('is true only while 2-Step Verification is on and the step removed is the last one', () => {
    expect(turnsOffTwoStep({ on: true, methods: ['totp'] }, 'totp')).toBe(true);
    expect(turnsOffTwoStep({ on: false, methods: ['totp'] }, 'totp')).toBe(false);
    expect(turnsOffTwoStep({ on: true, methods: ['totp', 'sms'] }, 'totp')).toBe(false);
    expect(turnsOffTwoStep({ on: true, methods: ['totp', 'passkey'] }, 'totp')).toBe(false);
  });

  it('counts a passkey as the last step only when it is the last passkey', () => {
    expect(turnsOffTwoStep({ on: true, methods: ['passkey'] }, 'passkey', 1)).toBe(true);
    expect(turnsOffTwoStep({ on: true, methods: ['passkey'] }, 'passkey', 2)).toBe(false);
    expect(turnsOffTwoStep({ on: true, methods: ['passkey', 'totp'] }, 'passkey', 1)).toBe(false);
  });
});

describe('passkeyNames', () => {
  const numbered = (number: number) => `Passkey ${number}`;

  it('keeps each passkey’s own name and calls one without a name “Passkey”', () => {
    const names = passkeyNames([{ credentialId: 'a', deviceName: 'MacBook Pro' }, { credentialId: 'b', deviceName: null }], 'Passkey', numbered);
    expect([...names.values()]).toEqual(['MacBook Pro', 'Passkey']);
  });

  it('numbers them when more than one has no name, so each can be told apart', () => {
    const names = passkeyNames([{ credentialId: 'a', deviceName: null }, { credentialId: 'b', deviceName: 'iPhone 15' }, { credentialId: 'c', deviceName: null }], 'Passkey', numbered);
    expect([...names.values()]).toEqual(['Passkey 1', 'iPhone 15', 'Passkey 2']);
  });
});

describe('passkeyIconOf', () => {
  const devices = [
    { clientId: 'mac', kind: 'computer' as const },
    { clientId: 'phone', kind: 'phone' as const },
  ];

  it('draws a passkey on the device it was made on, a phone for another device, and a key for a security key', () => {
    expect(passkeyIconOf({ kind: 'platform', createdFromClientId: 'mac' }, devices)).toBe('computer');
    expect(passkeyIconOf({ kind: 'platform', createdFromClientId: 'phone' }, devices)).toBe('phone');
    expect(passkeyIconOf({ kind: 'hybrid', createdFromClientId: 'mac' }, devices)).toBe('phone');
    expect(passkeyIconOf({ kind: 'securityKey', createdFromClientId: null }, devices)).toBe('key');
  });

  it('falls back to a passkey when it is not known where it lives', () => {
    expect(passkeyIconOf({ kind: null, createdFromClientId: null }, devices)).toBe('passkey');
    expect(passkeyIconOf({ kind: 'platform', createdFromClientId: 'gone' }, devices)).toBe('passkey');
  });
});

describe('passkeyNameOf', () => {
  it('takes 1 to 20 characters once trimmed, as the server does', () => {
    expect(passkeyNameOf('  Work MacBook ')).toBe('Work MacBook');
    expect(passkeyNameOf('x'.repeat(20))).toBe('x'.repeat(20));
    expect(passkeyNameOf('   ')).toBeNull();
    expect(passkeyNameOf('x'.repeat(21))).toBeNull();
  });
});
