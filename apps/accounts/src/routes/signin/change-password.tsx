import { createFileRoute, redirect } from '@tanstack/react-router';
import { stepPath } from '../../features/sign-in/machine';
import { stepInsteadOf } from '../../features/sign-in/route-guard';
import { ChangePasswordStep } from '../../features/sign-in/steps/change-password-step';

export const Route = createFileRoute('/signin/change-password')({
  beforeLoad: ({ context }) => {
    const instead = stepInsteadOf('change-password', context.signIn, context.facts);
    if (instead) throw redirect({ to: stepPath(instead), replace: true });
  },
  component: ChangePasswordStep,
});
