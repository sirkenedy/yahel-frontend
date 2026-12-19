import { createFileRoute, redirect } from '@tanstack/react-router';
import { accountSections } from '../../../../features/account/sections';

export const Route = createFileRoute('/u/$slot/account/')({
  beforeLoad: ({ params }) => {
    throw redirect({ href: accountSections(params.slot)[0]!.href, replace: true });
  },
});
