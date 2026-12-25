import type { AccountDevice, DeviceSession, PasskeyItem } from '@yahel/api-client';

type DeviceHere = Pick<AccountDevice, 'current' | 'firstSeenAt'> & { sessions: readonly Pick<DeviceSession, 'current' | 'signedInAt'>[] };

/**
 * Whether this device already holds a passkey of the account: one made here (its device is the one `GET /auth/devices`
 * calls current) on the device itself, not on a phone reached by QR code or a security key. A passkey made before the
 * server kept where, has no record: it may well be here, so it counts, and the offer is not made.
 */
export function hasPasskeyHere(devices: readonly Pick<AccountDevice, 'clientId' | 'current'>[], passkeys: readonly Pick<PasskeyItem, 'kind' | 'createdFromClientId'>[]) {
  const here = devices.find((device) => device.current)?.clientId ?? null;
  return passkeys.some((passkey) => passkey.createdFromClientId === null || (passkey.createdFromClientId === here && passkey.kind !== 'hybrid' && passkey.kind !== 'securityKey'));
}

/**
 * Whether the account knew this device before this sign-in: `GET /auth/devices` lists it as current, first seen strictly
 * before the current session's sign-in. The server records a device only after the sign-in that first sees it, so a
 * device new in this sign-in is either not listed yet or first seen after it. No record, or no date, is not familiar.
 */
export function isFamiliarDevice(devices: readonly DeviceHere[]) {
  const here = devices.find((device) => device.current);
  const signedInAt = here?.sessions.find((session) => session.current)?.signedInAt;
  if (!here?.firstSeenAt || !signedInAt) return false;
  return Date.parse(here.firstSeenAt) < Date.parse(signedInAt);
}
