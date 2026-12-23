import { createFileRoute, redirect } from '@tanstack/react-router';
import { stepPath } from '../../features/sign-in/machine';
import { stepInsteadOf } from '../../features/sign-in/route-guard';
import { PasskeyOfferStep } from '../../features/sign-in/steps/passkey-offer-step';

export const Route = createFileRoute('/signin/passkey-offer')({
  beforeLoad: ({ context }) => {
    const instead = stepInsteadOf('passkey-offer', context.signIn, context.facts);
    if (instead) throw redirect({ to: stepPath(instead), replace: true });
  },
  component: PasskeyOfferStep,
});
