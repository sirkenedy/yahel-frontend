import { describe, expect, it } from 'vitest';
import { hasPasskeyHere, isFamiliarDevice } from './passkey-offer';

const devices = [
  { clientId: 'client-macbook', current: true },
  { clientId: 'client-iphone', current: false },
];

describe('hasPasskeyHere', () => {
  it('finds a passkey made on this device, on the device itself', () => {
    expect(hasPasskeyHere(devices, [{ kind: 'platform', createdFromClientId: 'client-macbook' }])).toBe(true);
  });

  it('doesn’t count one made elsewhere, or by a phone or key reached from here', () => {
    expect(hasPasskeyHere(devices, [{ kind: 'platform', createdFromClientId: 'client-iphone' }])).toBe(false);
    expect(hasPasskeyHere(devices, [{ kind: 'hybrid', createdFromClientId: 'client-macbook' }])).toBe(false);
    expect(hasPasskeyHere(devices, [{ kind: 'securityKey', createdFromClientId: 'client-macbook' }])).toBe(false);
    expect(hasPasskeyHere(devices, [])).toBe(false);
  });

  it('counts a passkey with no record of where it was made, so nobody is offered one they may already have', () => {
    expect(hasPasskeyHere(devices, [{ kind: null, createdFromClientId: null }])).toBe(true);
  });
});

describe('isFamiliarDevice', () => {
  const signedInAt = '2026-12-25T10:00:00.000Z';
  const here = (firstSeenAt: string | null, sessions = [{ current: true, signedInAt }]) => [{ current: false, firstSeenAt: '2026-01-01T00:00:00.000Z', sessions: [{ current: false, signedInAt: '2026-01-01T00:00:00.000Z' }] }, { current: true, firstSeenAt, sessions }];

  it('is familiar when this device was first seen before this sign-in', () => {
    expect(isFamiliarDevice(here('2026-12-01T09:00:00.000Z'))).toBe(true);
  });

  it('isn’t when this device was first seen in this very sign-in, or after it', () => {
    expect(isFamiliarDevice(here(signedInAt))).toBe(false);
    expect(isFamiliarDevice(here('2026-12-25T10:00:00.004Z'))).toBe(false);
  });

  it('isn’t when this device has no record yet, no date, or no current session', () => {
    expect(isFamiliarDevice([])).toBe(false);
    expect(isFamiliarDevice(here('2026-12-25T10:00:00.004Z').filter((device) => !device.current))).toBe(false);
    expect(isFamiliarDevice(here(null))).toBe(false);
    expect(isFamiliarDevice(here('2026-12-01T09:00:00.000Z', []))).toBe(false);
  });
});
