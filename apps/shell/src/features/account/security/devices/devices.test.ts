import type { AccountDevice, DeviceSession } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { appsLine, appsOn, inactiveDays, isIphone, isPhone, modelOf, momentOf } from './devices';

const session = (overrides: Partial<DeviceSession>): DeviceSession => ({ sessionId: 's', current: false, app: null, browser: null, os: null, location: null, signedInAt: '2026-12-01T10:00:00Z', lastActiveAt: null, ...overrides });
const now = new Date('2026-12-20T12:00:00');

describe('devices', () => {
  it('lists the browsers and Yahel apps on a device once each, and shortens more than two as board 34 does', () => {
    const device = { sessions: [session({ browser: 'Chrome' }), session({ app: { clientId: 'drive', name: 'Yahel Drive' } }), session({ browser: 'Chrome' }), session({ app: { clientId: 'mail', name: 'Yahel Mail' } }), session({ browser: 'Safari' })] };
    expect(appsOn(device)).toEqual(['Chrome', 'Yahel Drive', 'Yahel Mail', 'Safari']);
    expect(appsLine(appsOn(device))).toBe('Chrome, Yahel Drive… +2');
    expect(appsLine(['Yahel Mail', 'Yahel Drive'])).toBe('Yahel Mail, Yahel Drive');
    expect(appsLine([])).toBeNull();
  });

  it('says how long an inactive device has gone unused in whole months of days, never under 28', () => {
    expect(inactiveDays('2026-03-15T12:00:00', now)).toBe(270);
    expect(inactiveDays('2026-11-21T12:00:00', now)).toBe(28);
    expect(inactiveDays(null, now)).toBe(28);
  });

  it('names the model as the browser reports it, or the kind of device when it reports none', () => {
    expect(modelOf({ deviceName: 'iPhone 15', kind: 'phone', os: 'iOS 18' })).toBe('iPhone 15');
    expect(modelOf({ deviceName: null, kind: 'computer', os: 'Windows 11' })).toBe('Unknown Windows computer');
    expect(modelOf({ deviceName: null, kind: 'tablet', os: null })).toBe('Unknown tablet');
  });

  it('knows a phone or tablet, and an iPhone', () => {
    expect(isPhone({ kind: 'tablet' } as AccountDevice)).toBe(true);
    expect(isPhone({ kind: 'computer' } as AccountDevice)).toBe(false);
    expect(isIphone({ kind: 'phone', os: 'iOS 18' })).toBe(true);
    expect(isIphone({ kind: 'phone', os: 'Android 13' })).toBe(false);
  });

  it('says when something happened on a device: minutes ago today, else the day and time', () => {
    expect(momentOf('2026-12-20T11:44:00', now, 'en-GB')).toBe('16 minutes ago');
    expect(momentOf('2026-12-12T21:47:00', now, 'en-GB')).toMatch(/^12 Dec, 21:47$/);
  });
});
