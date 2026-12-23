import { FlowButton, FlowCallout, FlowIcon, FlowNotice, FlowStep, FlowWaiting } from '@yahel/ui';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { StepFrame } from './step-frame';
import { TryAnotherWay } from './try-another-way';

/** Boards 12 and 13: the passkey, then the wait for the device's prompt. */
export function PasskeyStep() {
  const { state, actions, meta } = useConfirmFlow();
  const request = meta.requests.passkey;

  return (
    <StepFrame title={m.passkeyTitle} lede={m.aboutTo(state.change)} requests={[request]}>
      <FlowStep.Body>
        {request.isPending ? (
          <FlowWaiting title={m.passkeyWaiting}>{m.passkeyWaitingDetail}</FlowWaiting>
        ) : (
          <FlowCallout icon={<FlowIcon name="passkey" />} title={m.passkeyAsks}>
            {state.passkeyOnThisDevice ? m.passkeyHere : m.passkeyAnywhere}
          </FlowCallout>
        )}
        {state.passkeyCancelled && !request.isPending ? <FlowNotice>{m.passkeyCancelled}</FlowNotice> : null}
      </FlowStep.Body>
      {request.isPending ? null : (
        <FlowStep.Actions>
          <FlowButton variant="primary" onPress={actions.startPasskey}>
            {m.continue}
          </FlowButton>
        </FlowStep.Actions>
      )}
      <TryAnotherWay />
    </StepFrame>
  );
}
