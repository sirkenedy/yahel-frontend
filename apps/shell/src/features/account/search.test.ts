import type { SecuritySummary } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { accountSearchItems } from './search';

const summary = {
  password: { set: true, changedAt: null },
  twoStep: { on: true, methods: ['totp'], backupCodesLeft: 8, onSince: null, phones: [{ id: 'p', phone: '+234 *** *** 0142', first: true, addedAt: '', usableAt: '', usable: true }] },
  passkeys: { count: 0 },
  backupCodes: { left: 8, createdAt: null },
  recoveryEmail: { set: true, active: true, value: 'a***@mail.example', pending: null, verified: true },
  recoveryPhone: { set: false, active: false, value: null, pending: null },
  otherSessions: 0,
  recentEvents: [],
  newEventsCount: 0,
  recommendations: [{ kind: 'add_recovery_phone' }],
} satisfies SecuritySummary;

describe('the account search', () => {
  it('finds every security setting and Linked apps, saying how each stands', () => {
    const items = accountSearchItems('2', summary);
    const byLabel = Object.fromEntries(items.map((item) => [item.label, item]));
    expect(byLabel['2-Step Verification']).toEqual({ id: '/u/2/security/two-step', label: '2-Step Verification', detail: 'On' });
    expect(byLabel['Authenticator app']!.detail).toBe('On');
    expect(byLabel['2-Step Verification phones']!.detail).toBe('1 number');
    expect(byLabel['Recovery phone']!.detail).toBe('Not set');
    expect(byLabel['Recovery email']!.detail).toBe('a***@mail.example');
    expect(byLabel['Security checkup']!.detail).toBe('1 recommendation');
    expect(byLabel['Linked apps']!.id).toBe('/u/2/linked-apps');
  });

  it('words each setting as not set up before the read has come back', () => {
    const items = accountSearchItems('0', undefined);
    expect(items.find((item) => item.label === 'Backup codes')!.detail).toBe('One-time codes for when you lose your phone');
    expect(items.find((item) => item.label === '2-Step Verification phones')!.detail).toBe('Get codes by text');
  });
});
