import { describe, expect, it } from 'vitest';
import type { ClientAccount, Profile } from '@yahel/api-client';
import type { SessionState } from '@yahel/auth';
import { faceOf, isSignedInAs, statusOf } from './accounts';

const words = { personal: 'Personal', work: 'Work account', signedOut: 'Signed out', personalAccount: 'Personal account', workAccount: 'Work account', admin: (organisation: string) => `Admin · ${organisation}` };

describe('statusOf', () => {
  it('names the organisation, else the kind of account, while signed in', () => {
    expect(statusOf({ signedIn: true, organisation: 'Northwind Studio', kind: 'business' }, words)).toBe('Northwind Studio');
    expect(statusOf({ signedIn: true, organisation: null, kind: 'business' }, words)).toBe('Work account');
    expect(statusOf({ signedIn: true, organisation: null, kind: 'personal' }, words)).toBe('Personal');
    expect(statusOf({ signedIn: false, organisation: 'Northwind Studio', kind: 'business' }, words)).toBe('Signed out');
  });
});

describe('isSignedInAs', () => {
  const as = (status: SessionState['status'], email: string | null) => ({ status, profile: email ? ({ email } as SessionState['profile']) : null });

  it('is the account asked for, whatever the case of its address, or anyone when none is', () => {
    expect(isSignedInAs(as('signed-in', 'amara@northwind.example'), 'Amara@Northwind.example')).toBe(true);
    expect(isSignedInAs(as('signed-in', 'kayode@personal.example'), 'amara@northwind.example')).toBe(false);
    expect(isSignedInAs(as('signed-in', 'kayode@personal.example'), null)).toBe(true);
    expect(isSignedInAs(as('signed-out', null), null)).toBe(false);
  });
});

describe('faceOf', () => {
  const entry = { handle: 'h-0', slot: 0, displayName: 'Amara Okafor', initials: 'AO', avatarUrl: null, email: 'amara@northwind.example', kind: 'business', organisation: 'Northwind Studio', role: 'OWNER', signedIn: true } as ClientAccount;
  const profile = { email: 'amara@northwind.example', firstName: 'Amara', lastName: 'Okafor', displayName: null, photo: null } as unknown as Profile;

  it('draws an account the same from its address alone as from the menu, so a step’s chip matches the header', () => {
    const menu = faceOf(profile.email, [entry], profile);
    expect(faceOf('Amara@Northwind.example', [entry])).toEqual({ ...menu, email: 'Amara@Northwind.example' });
    expect(menu).toEqual({ name: 'Amara Okafor', email: 'amara@northwind.example', initials: 'AO', avatarUrl: null });
  });

  it('falls back to the signed-in profile, then to the address alone', () => {
    expect(faceOf(profile.email, [], profile).name).toBe('Amara Okafor');
    expect(faceOf('someone@else.example', [entry], profile)).toEqual({ name: '', email: 'someone@else.example', initials: null, avatarUrl: null });
  });
});
