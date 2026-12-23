import { describe, expect, it } from 'vitest';
import { backOf, initialConfirmState, openingStep, reduce, resumeStep, stepNamed, waysOf } from './machine';
import type { ConfirmFacts } from './machine';

const facts = (overrides: Partial<ConfirmFacts> = {}): ConfirmFacts => ({ methods: ['passkey', 'password', 'totp', 'sms', 'backupCode'], passkeyOnThisDevice: false, passkeysOffered: true, ...overrides });

describe('confirm machine', () => {
  it('lists the ways set up in the design’s order, leaving out the prompt and a passkey this browser can’t use', () => {
    expect(waysOf(facts({ methods: ['passkey', 'prompt', 'password', 'totp', 'sms', 'backupCode'] }))).toEqual(['passkey', 'password', 'totp', 'sms', 'backupCode']);
    expect(waysOf(facts({ passkeysOffered: false }))).toEqual(['password', 'totp', 'sms', 'backupCode']);
    expect(waysOf(facts({ methods: ['backupCode', 'password'] }))).toEqual(['password', 'backupCode']);
  });

  it('opens on the passkey made on this device, else the password, else the first way, else the choice', () => {
    expect(openingStep(facts({ passkeyOnThisDevice: true }))).toBe('passkey');
    expect(openingStep(facts({ passkeyOnThisDevice: true, passkeysOffered: false }))).toBe('password');
    expect(openingStep(facts())).toBe('password');
    expect(openingStep(facts({ methods: ['passkey', 'totp'] }))).toBe('passkey');
    expect(openingStep(facts({ methods: ['totp', 'sms'] }))).toBe('authenticator');
    expect(openingStep(facts({ methods: ['sms'] }))).toBe('text-code');
    expect(openingStep(facts({ methods: ['prompt'] }))).toBe('choose');
  });

  it('shows only a step that can be shown: a way set up, the choice, or verified once answered', () => {
    expect(resumeStep('backup-code', initialConfirmState, facts())).toBe('backup-code');
    expect(resumeStep('backup-code', initialConfirmState, facts({ methods: ['password'] }))).toBe('password');
    expect(resumeStep('choose', initialConfirmState, facts())).toBe('choose');
    expect(resumeStep(null, initialConfirmState, facts())).toBe('password');
    expect(resumeStep('verified', initialConfirmState, facts())).toBe('password');
    expect(resumeStep('verified', reduce(initialConfirmState, { type: 'verified', returnPath: '/u/0/security' }), facts())).toBe('verified');
  });

  it('goes back from the first step to Yahel Account, from the choice to the first step, and from a way to the choice', () => {
    expect(backOf('password', facts())).toBe('leave');
    expect(backOf('choose', facts())).toBe('password');
    expect(backOf('backup-code', facts())).toBe('choose');
    expect(backOf('passkey', facts({ passkeyOnThisDevice: true }))).toBe('leave');
    expect(backOf('verified', facts())).toBeNull();
  });

  it('remembers a spent challenge and where an answered one goes', () => {
    expect(reduce(initialConfirmState, { type: 'expired' }).expired).toBe(true);
    expect(reduce(initialConfirmState, { type: 'verified', returnPath: '/u/1/x' }).returnPath).toBe('/u/1/x');
  });

  it('knows a step only by its exact name', () => {
    expect(stepNamed('text-code')).toBe('text-code');
    expect(stepNamed('Text-code')).toBeNull();
    expect(stepNamed(undefined)).toBeNull();
  });
});
