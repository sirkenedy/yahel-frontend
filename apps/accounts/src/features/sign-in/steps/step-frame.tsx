import { AccountChip } from '@yahel/ui';
import type { ReactNode } from 'react';
import { faceOf } from '../../../flow/accounts';
import type { Feedback } from '../../../flow/feedback';
import { FlowStepFrame } from '../../../flow/step-frame';
import type { FeedbackNext } from '../../../flow/step-frame';
import type { FlowRequest } from '../../../flow/use-flow-request';
import type { SignInNext } from '../feedback';
import { stepPath } from '../machine';
import { signInMessages as m } from '../messages';
import { useSignInFlow } from '../sign-in-flow';

interface StepFrameProps {
  title: string;
  lede?: ReactNode;
  /** What sits above the heading in place of the account's chip. */
  lead?: ReactNode;
  requests?: readonly FlowRequest[];
  feedback?: Feedback | null;
  toFix?: readonly string[];
  /** What this step's feedback can offer beyond what every sign-in step can. */
  next?: Partial<Record<SignInNext, FeedbackNext | null>>;
  children: ReactNode;
}

/** The shared step frame, given what sign-in knows: the way back, whose account it is, and where its feedback can lead. */
export function StepFrame({ title, lede, lead, requests, feedback, toFix, next, children }: StepFrameProps) {
  const { state, actions, meta } = useSignInFlow();
  const showsAccount = state.email !== null && state.step !== 'choose' && state.step !== 'email' && state.step !== 'help' && state.step !== 'help-sent';

  return (
    <FlowStepFrame
      title={title}
      pageTitle={m.pageTitle(title)}
      lede={lede}
      requests={requests}
      feedback={feedback ?? state.leaveFeedback}
      toFix={toFix}
      next={{ 'reset-password': { label: m.resetYourPassword, href: stepPath('recover') }, 'sign-in-again': { label: m.signInAgain, href: stepPath('password') }, support: meta.screens.exits.support ? { label: m.contactSupport, href: meta.screens.exits.support } : null, 'remove-account': { label: m.removeAnAccount, onPress: actions.openRemoval }, ...next }}
      screens={meta.screens}
      direction={meta.direction}
      back={meta.backHref ? { href: meta.backHref, label: m.back } : null}
      // Done names the account signed in; every other step the one being signed in to, which may be another.
      lead={lead ?? (showsAccount ? <AccountChip {...faceOf((state.step === 'done' ? (state.profile?.email ?? state.email) : (state.email ?? state.profile?.email)) ?? '', state.accounts, state.profile)} /> : null)}
    >
      {children}
    </FlowStepFrame>
  );
}
