import { Outlet, createFileRoute, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { AccountMenu } from '@yahel/ui';
import { AccountFrame } from '../../../../features/account/account-frame';
import { menuMessages } from '../../../../features/account/messages';
import { shellMenuRoutes, useAccountMenu } from '../../../../features/account/use-account-menu';
import { config } from '../../../../config';

export const Route = createFileRoute('/u/$slot/account')({ staticData: { standalone: true }, component: AccountLayout });

function AccountLayout() {
  const { session, accountsApp } = Route.useRouteContext();
  const { slot } = Route.useParams();
  const router = useRouter();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const menu = useAccountMenu(session, shellMenuRoutes(accountsApp, (next) => void navigate({ to: '/u/$slot', params: { slot: String(next) } }), config.adminHome));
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
