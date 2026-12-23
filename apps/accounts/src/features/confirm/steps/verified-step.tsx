import { FlowButton, FlowStep, FlowWaiting } from '@yahel/ui';
import { useEffect } from 'react';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';
import { StepFrame } from './step-frame';

// Long enough to read "You're verified", short enough not to wait for.
const RETURN_AFTER = 1500;

/** Board 19: verified, and on the way back to Yahel Account by itself, with the button for anyone quicker. */
export function VerifiedStep() {
  const { state, actions } = useConfirmFlow();
  const { returnNow } = actions;

  useEffect(() => {
    const timer = window.setTimeout(returnNow, RETURN_AFTER);
    return () => window.clearTimeout(timer);
  }, [returnNow]);

  return (
    <StepFrame title={m.verifiedTitle} lede={m.takingYouBack(state.change)}>
      <FlowStep.Body>
        <FlowWaiting title={m.returningTo(state.returnTo.host)}>{m.wontAskAgain}</FlowWaiting>
      </FlowStep.Body>
      <FlowStep.Actions>
        <FlowButton variant="primary" onPress={returnNow}>
          {m.backToAccount}
        </FlowButton>
      </FlowStep.Actions>
    </StepFrame>
  );
}
