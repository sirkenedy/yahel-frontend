import '@yahel/ui/flow-security.css';
import type { ComponentType } from 'react';
import { useConfirmFlow } from './confirm-flow';
import type { ConfirmStep } from './machine';
import { AuthenticatorStep } from './steps/authenticator-step';
import { BackupCodeStep } from './steps/backup-code-step';
import { ChooseStep } from './steps/choose-step';
import { PasskeyStep } from './steps/passkey-step';
import { PasswordStep } from './steps/password-step';
import { TextCodeStep } from './steps/text-code-step';
import { VerifiedStep } from './steps/verified-step';

const screens: Record<ConfirmStep, ComponentType> = {
  passkey: PasskeyStep,
  choose: ChooseStep,
  password: PasswordStep,
  authenticator: AuthenticatorStep,
  'text-code': TextCodeStep,
  'backup-code': BackupCodeStep,
  verified: VerifiedStep,
};

/** The step the address names (`?step=`). One route serves every step, so the app’s first load carries one route, not seven. */
export function ConfirmStepScreen() {
  const { state } = useConfirmFlow();
  const Screen = screens[state.step];
  return <Screen key={state.step} />;
}
