import { AccountChip } from '@yahel/ui';
import type { ReactNode } from 'react';
import { faceOf } from '../../../flow/accounts';
import type { Feedback } from '../../../flow/feedback';
import { FlowStepFrame } from '../../../flow/step-frame';
import type { FlowRequest } from '../../../flow/use-flow-request';
import { useConfirmFlow } from '../confirm-flow';
import { confirmMessages as m } from '../messages';

interface StepFrameProps {
  title: string;
  lede?: ReactNode;
  requests?: readonly FlowRequest[];
  feedback?: Feedback | null;
  children: ReactNode;
}

/** The shared step frame, given what "Confirm it's you" knows: the way back and whose account it is. */
export function StepFrame({ title, lede, requests, feedback, children }: StepFrameProps) {
  const { state, meta } = useConfirmFlow();
  return (
    <FlowStepFrame
      title={title}
      pageTitle={m.pageTitle(title)}
      lede={lede}
      requests={requests}
      feedback={feedback}
      screens={meta.screens}
      direction={meta.direction}
      back={meta.backHref ? { href: meta.backHref, label: m.back } : null}
      lead={<AccountChip {...faceOf(state.email, state.account ? [state.account] : [], state.profile)} />}
    >
      {children}
    </FlowStepFrame>
  );
}
