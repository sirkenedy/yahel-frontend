import { FlowButton, FlowPasswordField, FlowStep, PasswordStrength, UsernameHint } from '@yahel/ui';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { signInMessages as m } from '../messages';
import { useSignInFlow } from '../sign-in-flow';
import { forField } from '../../../flow/feedback';
import { useStepField } from '../../../flow/use-step-field';
import { newPasswordProblem, passwordStrength } from '../validation';
import { StepFrame } from './step-frame';
import type { SignInFlowValue } from '../sign-in-flow';

/** The new password after a reset code. */
export const NewPasswordStep = () => <ChoosePassword lede={m.newPasswordLede} of={({ meta, actions }) => [meta.requests.newPassword, actions.saveNewPassword]} />;

/**
 * The new password an administrator asked for, chosen in the middle of signing in: the same look and rules, with
 * its own lede, because the sign-in that led here already proved the old password.
 */
export const ChangePasswordStep = () => <ChoosePassword lede={m.changePasswordLede} of={({ meta, actions }) => [meta.requests.changePassword, actions.changePassword]} />;

type RequestOf = (flow: SignInFlowValue) => readonly [SignInFlowValue['meta']['requests']['newPassword'], (password: string) => void];

function ChoosePassword({ lede, of }: { lede: string; of: RequestOf }) {
  const flow = useSignInFlow();
  const { state } = flow;
  const [request, save] = of(flow);
  const [revealed, setRevealed] = useState(false);
  const password = useStepField({ problemOf: newPasswordProblem, onValid: save, hasFormat: true, refusal: forField(request.feedback, 'password') });
  const score = passwordStrength(password.value, state.email?.split('@')[0]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    setRevealed(false);
    password.submit(event);
  };

  return (
    <StepFrame title={m.newPasswordTitle} lede={lede} requests={[request]}>
      <FlowStep.Form onSubmit={submit}>
        <FlowStep.Body>
          <UsernameHint value={state.email ?? ''} />
          <FlowPasswordField
            label={m.newPasswordLabel}
            name="new-password"
            autoComplete="new-password"
            help={m.newPasswordHelp}
            showText={m.show}
            hideText={m.hide}
            showLabel={m.showPassword}
            hideLabel={m.hidePassword}
            isRevealed={revealed}
            onRevealedChange={setRevealed}
            value={password.value}
            onChange={password.change}
            onBlur={password.blur}
            isValid={password.isValid}
            error={password.error}
            inputRef={password.inputRef}
            isRequired
          />
          <PasswordStrength score={score}>{m.strength(m.strengthVerdicts[score], password.value.length)}</PasswordStrength>
        </FlowStep.Body>
        <FlowStep.Actions>
          <FlowButton type="submit" variant="primary" isPending={request.isPending} pendingLabel={m.saving}>
            {m.saveAndSignIn}
          </FlowButton>
        </FlowStep.Actions>
      </FlowStep.Form>
    </StepFrame>
  );
}
