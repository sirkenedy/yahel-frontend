import { FlowButton, FlowPasswordField, FlowStep, UsernameHint } from '@yahel/ui';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { forField } from '../../../flow/feedback';
import { useStepField } from '../../../flow/use-step-field';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { StepFrame } from './step-frame';
import { TryAnotherWay } from './try-another-way';

/** Board 15: the password. A wrong one is told at the field. */
export function PasswordStep() {
  const { state, actions, meta } = useConfirmFlow();
  const [revealed, setRevealed] = useState(false);
  const request = meta.requests.password;
  const password = useStepField({ problemOf: (value) => (value === '' ? m.passwordRequired : null), onValid: actions.checkPassword, refusal: forField(request.feedback, 'password') });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    // A revealed password is hidden again before anything else happens, so it is not left on screen.
    setRevealed(false);
    password.submit(event);
  };

  return (
    <StepFrame title={m.passwordTitle} lede={m.aboutTo(state.change)} requests={[request]}>
      <FlowStep.Form onSubmit={submit}>
        <FlowStep.Body>
          <UsernameHint value={state.email} />
          <FlowPasswordField
            label={m.passwordLabel}
            name="password"
            autoComplete="current-password"
            showText={m.show}
            hideText={m.hide}
            showLabel={m.showPassword}
            hideLabel={m.hidePassword}
            isRevealed={revealed}
            onRevealedChange={setRevealed}
            value={password.value}
            onChange={password.change}
            error={password.error}
            inputRef={password.inputRef}
            isRequired
          />
        </FlowStep.Body>
        <FlowStep.Actions>
          <FlowButton type="submit" variant="primary" isPending={request.isPending} pendingLabel={m.checking}>
            {m.next}
          </FlowButton>
        </FlowStep.Actions>
      </FlowStep.Form>
      <TryAnotherWay>
        {actions.forgotPassword ? (
          <FlowButton variant="link" onPress={actions.forgotPassword}>
            {m.forgotPassword}
          </FlowButton>
        ) : null}
      </TryAnotherWay>
    </StepFrame>
  );
}
