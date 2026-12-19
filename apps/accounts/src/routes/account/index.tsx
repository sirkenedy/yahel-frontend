import { createFileRoute, redirect } from '@tanstack/react-router';
import { firstSection } from '../../features/account/sections';

export const Route = createFileRoute('/account/')({
  beforeLoad: () => {
    throw redirect({ href: firstSection.href, replace: true });
  },
});
