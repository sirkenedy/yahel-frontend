import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { CodeForm, sixDigitProblem } from './code-form';
import { StepFrame } from './step-frame';
import { TryAnotherWay } from './try-another-way';

/** Board 17: a code from the authenticator app. */
export function AuthenticatorStep() {
  const { state, actions, meta } = useConfirmFlow();
  const request = meta.requests.authenticator;
  return (
    <StepFrame title={m.authenticatorTitle} lede={m.authenticatorLede(state.email)} requests={[request]}>
      <CodeForm label={m.codeLabel} problemOf={sixDigitProblem} onValid={actions.checkAuthenticatorCode} request={request} />
      <TryAnotherWay />
    </StepFrame>
  );
}
