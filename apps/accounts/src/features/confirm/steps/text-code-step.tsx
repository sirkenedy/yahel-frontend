import { FlowButton, FlowStep } from '@yahel/ui';
import { ResendLink } from '../../../flow/resend-link';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { CodeForm, sixDigitProblem } from './code-form';
import { StepFrame } from './step-frame';
import { TryAnotherWay } from './try-another-way';

/**
 * A code texted to the 2-Step phone. No board draws it: it follows the authenticator's (board 17). Nothing is sent
 * until the person asks, then the code is typed here, with a way to send another.
 */
export function TextCodeStep() {
  const { state, actions, meta } = useConfirmFlow();
  const { sendText, resendText, textCode } = meta.requests;
  const smsTo = state.smsTo ?? '';

  if (!state.textedTo) {
    return (
      <StepFrame title={m.textTitle} lede={m.textLede(smsTo)} requests={[sendText]}>
        <FlowStep.Actions>
          <FlowButton variant="primary" onPress={actions.sendTextCode} isPending={sendText.isPending} pendingLabel={m.sending}>
            {m.sendCode}
          </FlowButton>
        </FlowStep.Actions>
        <TryAnotherWay />
      </StepFrame>
    );
  }

  return (
    <StepFrame title={m.textSentTitle} lede={m.textSentLede(state.textedTo)} requests={[textCode, resendText]}>
      <CodeForm label={m.codeLabel} problemOf={sixDigitProblem} onValid={actions.checkTextCode} request={textCode} />
      <TryAnotherWay>
        <ResendLink request={resendText} onPress={actions.resendTextCode} label={m.resend} waitLabel={m.resendIn} pendingLabel={m.sending} />
      </TryAnotherWay>
    </StepFrame>
  );
}
