import { createFileRoute, redirect } from '@tanstack/react-router';

// The account lives in the accounts app now (Yahel Account); old links and bookmarks go there, as the same account.
export const Route = createFileRoute('/u/$slot/account')({
  beforeLoad: ({ context }) => {
    throw redirect({ href: context.accountsApp.manage(context.session.store.getState().handle) });
  },
});
