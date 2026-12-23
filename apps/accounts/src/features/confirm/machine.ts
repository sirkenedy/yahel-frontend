import type { ConfirmMethod } from '@yahel/api-client';

export const confirmSteps = ['passkey', 'choose', 'password', 'authenticator', 'text-code', 'backup-code', 'verified'] as const;
export type ConfirmStep = (typeof confirmSteps)[number];

/**
 * The step that takes each answer, in the order "Try another way" lists them. The Yahel prompt has none: the server
 * never offers it yet (`GET /me/confirm/challenges/:id` leaves `prompt` out), so it is never listed.
 */
const stepOfMethod = { passkey: 'passkey', password: 'password', totp: 'authenticator', sms: 'text-code', backupCode: 'backup-code' } as const satisfies Partial<Record<ConfirmMethod, ConfirmStep>>;
export type ConfirmWay = keyof typeof stepOfMethod;
const wayOrder = Object.keys(stepOfMethod) as ConfirmWay[];

/**
 * Everything the flow remembers between steps, in memory only. No password or code is kept: each goes from its field
 * straight into its request. What is kept is the outcome: where the shell continues, or that the challenge is spent.
 */
export interface ConfirmState {
  /** The path in Yahel Account the answered challenge gave back (`/u/<slot>/…`). */
  returnPath: string | null;
  /** The challenge can't be answered any more: expired, used, or not this account's. */
  expired: boolean;
}

export const initialConfirmState: ConfirmState = { returnPath: null, expired: false };

export type ConfirmEvent = { type: 'verified'; returnPath: string } | { type: 'expired' };

export function reduce(state: ConfirmState, event: ConfirmEvent): ConfirmState {
  switch (event.type) {
    case 'verified':
      return { ...state, returnPath: event.returnPath };
    case 'expired':
      return { ...state, expired: true };
  }
}

/** What the server said about the challenge, and what this browser can do. */
export interface ConfirmFacts {
  methods: readonly ConfirmMethod[];
  passkeyOnThisDevice: boolean;
  /** This browser can show a passkey prompt at all. */
  passkeysOffered: boolean;
}

/** The ways this person can answer here, in the design's order: those set up that this app and browser can take. */
export const waysOf = (facts: ConfirmFacts): ConfirmWay[] => wayOrder.filter((way) => facts.methods.includes(way) && (way !== 'passkey' || facts.passkeysOffered));

/**
 * Where the challenge opens: on the passkey when this device has one, otherwise the password, otherwise the first way
 * set up. With none this app can take, "Try another way", which still offers help.
 */
export function openingStep(facts: ConfirmFacts): ConfirmStep {
  const ways = waysOf(facts);
  if (facts.passkeyOnThisDevice && ways.includes('passkey')) return 'passkey';
  if (ways.includes('password')) return 'password';
  const [first] = ways;
  return first ? stepOfMethod[first] : 'choose';
}

export const stepOf = (way: ConfirmWay) => stepOfMethod[way];

/** The step that can honestly be shown when `step` is asked for, so a reload, a pasted address or Forward lands somewhere that works. */
export function resumeStep(step: ConfirmStep | null, state: ConfirmState, facts: ConfirmFacts): ConfirmStep {
  if (step === 'verified') return state.returnPath ? step : openingStep(facts);
  if (step === 'choose') return step;
  const way = wayOrder.find((candidate) => stepOfMethod[candidate] === step);
  return way && waysOf(facts).includes(way) ? stepOfMethod[way] : openingStep(facts);
}

/** Where the step's Back leads: an earlier step, `leave` for the first step (back to Yahel Account), or nowhere once verified. */
export function backOf(step: ConfirmStep, facts: ConfirmFacts): ConfirmStep | 'leave' | null {
  if (step === 'verified') return null;
  const opening = openingStep(facts);
  if (step === opening) return 'leave';
  return step === 'choose' ? opening : 'choose';
}

export const stepNamed = (name: string | undefined): ConfirmStep | null => confirmSteps.find((step) => step === name) ?? null;

export const directionOf = (from: ConfirmStep, to: ConfirmStep) => (confirmSteps.indexOf(to) < confirmSteps.indexOf(from) ? 'back' : 'forward');
