import type { AccountDevice, PasskeyItem } from '@yahel/api-client';

/**
 * Whether this device already holds a passkey of the account: one made here (its device is the one `GET /auth/devices`
 * calls current) on the device itself, not on a phone reached by QR code or a security key. A passkey made before the
 * server kept where, has no record: it may well be here, so it counts, and the offer is not made.
 */
export function hasPasskeyHere(devices: readonly Pick<AccountDevice, 'clientId' | 'current'>[], passkeys: readonly Pick<PasskeyItem, 'kind' | 'createdFromClientId'>[]) {
  const here = devices.find((device) => device.current)?.clientId ?? null;
  return passkeys.some((passkey) => passkey.createdFromClientId === null || (passkey.createdFromClientId === here && passkey.kind !== 'hybrid' && passkey.kind !== 'securityKey'));
}
