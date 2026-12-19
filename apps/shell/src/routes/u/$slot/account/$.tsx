import { createFileRoute, redirect } from '@tanstack/react-router';

// Yahel Account used to live under `/u/<slot>/account`; old links land on the same page without that segment.
export const Route = createFileRoute('/u/$slot/account/$')({
  beforeLoad: ({ params }) => {
    throw redirect({ href: `/u/${params.slot}/${params._splat ?? ''}`, replace: true });
  },
});
