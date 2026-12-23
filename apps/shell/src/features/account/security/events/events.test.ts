import type { SecurityEventDetails } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { eventDeviceIcon, eventDeviceOf, eventWhen, eventWording, needsChecking, undoOf } from './events';
import { securedText, securePoints } from './secure-account';

const device = { clientId: 'client-windows', name: 'Windows PC', os: 'Windows 11', firstSeenAt: null, lastSeenAt: null, location: null, signedIn: true, recognisedAt: null };
const event = (overrides: Partial<SecurityEventDetails>): SecurityEventDetails => ({
  id: 'ev',
  kind: 'new_sign_in',
  createdAt: '2026-12-12T21:47:00',
  location: null,
  deviceName: 'Windows PC',
  os: 'Windows 11',
  browser: 'Edge',
  fromThisDevice: false,
  isNew: true,
  state: 'open',
  ref: null,
  device,
  ...overrides,
});

describe('security events', () => {
  it('words a new sign-in as the prototype does, offering to sign the device out while it is still signed in', () => {
    expect(eventWording(event({}))).toEqual({ heading: 'New sign-in on Windows PC', text: 'If this wasn’t you, someone else may know your password. We’ll help you sign this device out.' });
    expect(eventWording(event({ state: 'recognised' })).text).toBe('If this wasn’t you, someone else may know your password.');
    expect(eventWording(event({ device: null })).text).toBe('If this wasn’t you, someone else may know your password.');
    expect(eventWording(event({ kind: 'passkey_added' }))).toEqual({ heading: 'New passkey added to your account', text: 'If you didn’t add a passkey, someone might be using your account.' });
    expect(eventWording(event({ kind: 'two_step_phone_added' })).heading).toBe('New 2-Step Verification phone added');
  });

  it('tells where the event’s device stands', () => {
    expect(eventDeviceOf(event({ fromThisDevice: true }))).toBe('this');
    expect(eventDeviceOf(event({}))).toBe('other');
    expect(eventDeviceOf(event({ device: { ...device, signedIn: false } }))).toBe('gone');
    expect(eventDeviceOf(event({ device: null }))).toBe('gone');
  });

  it('heads an event with its time and day, or Today', () => {
    expect(eventWhen('2026-12-12T21:47:00', new Date('2026-12-20T12:00:00'), 'en-GB')).toBe('21:47 · 12 December 2026');
    expect(eventWhen('2026-12-20T10:15:00', new Date('2026-12-20T12:00:00'), 'en-US')).toBe('10:15 AM · Today');
  });

  it('asks to check only an open new sign-in from another device', () => {
    expect(needsChecking(event({}))).toBe(true);
    expect(needsChecking(event({ fromThisDevice: true }))).toBe(false);
    expect(needsChecking(event({ state: 'recognised' }))).toBe(false);
    expect(needsChecking(event({ kind: 'password_changed' }))).toBe(false);
  });

  it('promises to undo only what the backend takes back', () => {
    expect(undoOf({ kind: 'passkey_added' })).toBe('remove the new passkey');
    expect(undoOf({ kind: 'authenticator_added' })).toBe('remove the authenticator');
    expect(undoOf({ kind: 'two_step_phone_added' })).toBe('remove the new phone number');
    expect(undoOf({ kind: 'recovery_phone_changed' })).toBe('put back your previous recovery phone');
    expect(undoOf({ kind: 'recovery_email_changed' })).toBe('put back your previous recovery email');
    expect(undoOf({ kind: 'password_changed' })).toBeNull();
  });

  it('lists what securing does: from this device it undoes the change, from another it says so after the sign-out', () => {
    const here = { kind: 'event', device: 'this', name: 'MacBook Pro' } as const;
    expect(securePoints({ ...here, undo: 'remove the new phone number' }, false)).toEqual(['Sign you out everywhere else', 'Ask you to change your password', 'Undo the change: remove the new phone number']);
    expect(securePoints({ ...here, undo: null }, true)).toEqual(['Sign you out everywhere else', 'Ask you to check your passkeys', 'Undo the change: check your recent changes']);
    expect(securePoints({ kind: 'event', device: 'other', name: 'iPhone 15', undo: 'put back your previous recovery email' }, false)).toEqual([
      'We’ll sign out iPhone 15 now',
      'We’ll undo the change: put back your previous recovery email',
      'Then you’ll change your password',
      'Turn on 2-Step Verification after, so this can’t happen again',
    ]);
    expect(securePoints({ kind: 'device', name: 'Windows PC' }, false)).toEqual(['We’ll sign out Windows PC now', 'Then you’ll change your password', 'Turn on 2-Step Verification after, so this can’t happen again']);
  });

  it('draws a phone for iOS and Android, a computer otherwise', () => {
    expect(eventDeviceIcon('iOS 18')).toBe('phone');
    expect(eventDeviceIcon('macOS')).toBe('computer');
    expect(eventDeviceIcon(null)).toBe('computer');
  });

  it('says what securing did, on the way to the password or, without one, the passkeys', () => {
    expect(securedText({ kind: 'device', name: 'Windows PC' }, false, [])).toBe('We signed out Windows PC. Now change your password.');
    expect(securedText({ kind: 'device', name: 'Windows PC' }, true, [])).toBe('We signed out Windows PC. Now check your passkeys.');
    expect(securedText({ kind: 'event', device: 'this', name: 'MacBook Pro', undo: '' }, false, [])).toBe('Signed out everywhere else. Now change your password.');
    expect(securedText({ kind: 'event', device: 'other', name: 'iPhone 15', undo: '' }, false, [])).toBe('We signed out iPhone 15. Now change your password.');
    expect(securedText({ kind: 'event', device: 'gone', name: 'iPhone 15', undo: '' }, false, [])).toBe('Now change your password.');
    expect(securedText({ kind: 'event', device: 'this', name: 'MacBook Pro', undo: '' }, true, ['passkey'])).toBe('Signed out everywhere else. Now check your passkeys. We kept your passkey, as it’s how you sign in.');
  });
});
