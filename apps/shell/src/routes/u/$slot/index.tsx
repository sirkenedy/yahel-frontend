import { createFileRoute, redirect } from '@tanstack/react-router';
import { accountSections } from '../../../features/account/sections';

// Yahel Account opens at its first section.
export const Route = createFileRoute('/u/$slot/')({
  beforeLoad: ({ params }) => {
    throw redirect({ href: accountSections(params.slot)[0]!.href, replace: true });
  },
});
