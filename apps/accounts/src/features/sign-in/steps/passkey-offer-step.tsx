import '@yahel/ui/flow-security.css';
import { FlowArtCard, FlowButton, FlowNotice, FlowStep, FlowWaiting } from '@yahel/ui';
import { signInMessages as m } from '../messages';
import { useSignInFlow } from '../sign-in-flow';
import { StepFrame } from './step-frame';

/** Boards 20 and 21: "Simplify your sign-in" after a password, then the wait while the device makes the passkey. */
export function PasskeyOfferStep() {
  const { state, actions, meta } = useSignInFlow();
  const request = meta.requests.createPasskey;

  if (request.isPending) {
    return (
      <StepFrame title={m.offerTitle} lede={m.offerCreatingLede} requests={[request]}>
        <FlowStep.Body>
          <FlowWaiting title={m.offerCreating}>{m.passkeyWaitingDetail}</FlowWaiting>
        </FlowStep.Body>
      </StepFrame>
    );
  }

  return (
    <StepFrame title={m.offerTitle} lede={m.offerLede} requests={[request]}>
      <FlowStep.Body>
        <FlowArtCard illustration="passkey" title={m.offerOwnDevice}>
          {m.offerOwnDeviceDetail}
        </FlowArtCard>
        {state.passkeyOfferCancelled ? <FlowNotice>{m.offerCancelled}</FlowNotice> : null}
      </FlowStep.Body>
      <FlowStep.Actions>
        <FlowButton variant="primary" onPress={actions.createPasskey}>
          {m.offerContinue}
        </FlowButton>
        <FlowButton variant="quiet" onPress={actions.declinePasskey}>
          {m.offerNotNow}
        </FlowButton>
      </FlowStep.Actions>
    </StepFrame>
  );
}
