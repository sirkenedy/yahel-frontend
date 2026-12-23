import type { SecondStep } from '@yahel/api-client';
import type { SignInState } from './machine';

/** The ways the second step can be answered: a code from the app, a texted code, a passkey, a backup code. */
export type SecondStepWay = 'app' | 'text' | 'passkey' | 'backup';

/** What this app and browser can offer besides what the account has set up. */
export interface SecondStepAbilities {
  textCodes: boolean;
  passkeys: boolean;
}

// An older server names no steps: it only ever asked for the app's code, and backup codes may be left.
const unnamed = { methods: ['totp'] as SecondStep[], backupCodes: true };

/** The ways offered on "One more step.", in the order the links list them: only what the account has and this browser can do. */
export function secondStepWays(secondSteps: SignInState['secondSteps'], { textCodes, passkeys }: SecondStepAbilities): SecondStepWay[] {
  const { methods, backupCodes } = secondSteps ?? unnamed;
  return [
    ...(methods.includes('totp') ? (['app'] as const) : []),
    ...(methods.includes('sms') && textCodes ? (['text'] as const) : []),
    ...(methods.includes('passkey') && passkeys ? (['passkey'] as const) : []),
    ...(backupCodes ? (['backup'] as const) : []),
  ];
}

/**
 * The way the step opens on: the authenticator app where there is one, else a passkey (nothing to type), else a text,
 * else a backup code. With none at all, the app's code is asked for, as the server would still check it.
 */
export const firstSecondStepWay = (ways: readonly SecondStepWay[]): SecondStepWay => ways.find((way) => way === 'app') ?? ways.find((way) => way === 'passkey') ?? ways[0] ?? 'app';
