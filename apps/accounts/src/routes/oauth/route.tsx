import { Outlet, createFileRoute } from '@tanstack/react-router';
import { AppFrame } from '../../features/chrome/app-frame';
import { PageRouteError } from '../../route-error';

export const Route = createFileRoute('/oauth')({
  component: AppAccessLayout,
  errorComponent: PageRouteError,
});

function AppAccessLayout() {
  const { config } = Route.useRouteContext();
  return (
    <AppFrame links={{ home: '/signin', help: config.helpUrl, privacy: config.privacyUrl, terms: config.termsUrl }}>
      <Outlet />
    </AppFrame>
  );
}
