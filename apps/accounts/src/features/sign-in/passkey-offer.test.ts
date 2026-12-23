import { describe, expect, it } from 'vitest';
import { hasPasskeyHere } from './passkey-offer';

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
