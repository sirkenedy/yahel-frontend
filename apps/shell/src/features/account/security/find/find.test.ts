import type { AccountDevice } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { finishStep, lastSynced, phoneWhere, phonesOf, startOfSteps, toggleStep } from './find';

const now = new Date('2026-12-20T12:00:00');
const device = (overrides: Partial<AccountDevice>) => ({ clientId: 'c', deviceName: 'iPhone 15', os: 'iOS 18', kind: 'phone', lastSeenAt: '2026-12-20T11:44:00', lastKnownLocation: { city: 'Lagos', country: 'NG' }, inactive: false, ...overrides }) as AccountDevice;

describe('find your phone', () => {
  it('moves through the five steps: each finished one is ticked and the next opens, none after the last', () => {
    let progress = startOfSteps;
    expect(progress).toEqual({ open: 'check', done: [] });
    progress = finishStep(progress, 'check');
    expect(progress).toEqual({ open: 'lock', done: ['check'] });
    progress = finishStep(finishStep(finishStep(progress, 'lock'), 'call'), 'out');
    expect(progress.open).toBe('network');
    progress = finishStep(progress, 'network');
    expect(progress).toEqual({ open: null, done: ['check', 'lock', 'call', 'out', 'network'] });
    expect(finishStep(progress, 'out').done).toHaveLength(5);
  });

  it('opens a step from its header, and closes the one open', () => {
    expect(toggleStep(startOfSteps, 'call').open).toBe('call');
    expect(toggleStep(startOfSteps, 'check').open).toBeNull();
  });

  it('lists only phones and tablets', () => {
    expect(phonesOf([{ kind: 'computer', sessionCount: 1, devices: [device({ kind: 'computer', clientId: 'mac' })] }, { kind: 'phone', sessionCount: 1, devices: [device({ clientId: 'iphone' })] }]).map((one) => one.clientId)).toEqual(['iphone']);
  });

  it('says where and when a phone was last seen, as board 38 does', () => {
    expect(phoneWhere(device({}), now, 'en-GB')).toMatch(/^Lagos, Nigeria · 16 minutes ago$/);
    expect(phoneWhere(device({ inactive: true, lastSeenAt: '2026-03-14T10:00:00' }), now, 'en-GB')).toMatch(/· last seen 14 Mar$/);
  });

  it('says when the phone last synced: today with how long ago, else its day', () => {
    expect(lastSynced(device({}), now, 'en-GB')).toBe('Today (16 minutes ago)');
    expect(lastSynced(device({ lastSeenAt: '2026-11-29T10:00:00' }), now, 'en-GB')).toBe('29 Nov');
    expect(lastSynced(device({ lastSeenAt: null }), now, 'en-GB')).toBeNull();
  });
});
