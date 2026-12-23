import { FlowLink, FlowStep } from '@yahel/ui';
import type { ReactNode } from 'react';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';

/** "Try another way", under every way of answering, with whatever else the step offers before it. */
export function TryAnotherWay({ children }: { children?: ReactNode }) {
  const { meta } = useConfirmFlow();
  return (
    <FlowStep.Links>
      {children}
      <FlowLink href={meta.hrefOf('choose')}>{m.tryAnotherWay}</FlowLink>
    </FlowStep.Links>
  );
}
