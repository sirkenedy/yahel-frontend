import { Outlet, createFileRoute, redirect, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { keepAccountDataFor, slotOf } from '@yahel/auth';
import { AccountMenu } from '@yahel/ui';
import { AccountFrame } from '../../features/account/account-frame';
import { menuMessages } from '../../features/account/messages';
import { sameSectionFor } from '../../features/account/sections';
import { shellMenuRoutes, useAccountMenu } from '../../features/account/use-account-menu';
import { config } from '../../config';

export const Route = createFileRoute('/u/$slot')({
  // The slot in the address names the account. This tab uses it if it is signed in in this browser; if not, the accounts app's sign-in.
  beforeLoad: async ({ context, params }) => {
    const slot = slotOf(params.slot);
    if (slot === null) throw redirect({ to: '/u/$slot', params: { slot: '0' }, replace: true });
    const { status, slot: using } = context.session.store.getState();
    if (!(status === 'signed-in' && using === slot) && !(await context.session.switchTo(slot))) throw redirect({ href: context.accountsApp.signIn() });
    // A session made before handles has none: the slot then names the account for the cache.
    keepAccountDataFor(context.queryClient, context.session.store.getState().handle ?? `slot-${slot}`);
  },
  component: AccountLayout,
});

/** Yahel Account: every page of the account in this slot, in the boards' frame. */
function AccountLayout() {
  const { session, accountsApp } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const router = useRouter();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  // Another account opens in the same section of its own Yahel Account.
  const menu = useAccountMenu(session, shellMenuRoutes(accountsApp, (next) => void navigate({ href: sameSectionFor(slot, String(next), pathname) }), config.adminHome));
  return (
    <AccountFrame
      slot={slot}
      pathname={pathname}
      links={{ help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }}
      navigate={(href) => void router.navigate({ href })}
      menu={menu ? <AccountMenu {...menu} labels={menuMessages} /> : null}
    >
      <Outlet />
    </AccountFrame>
  );
}
