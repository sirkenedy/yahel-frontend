import { createFileRoute } from '@tanstack/react-router';
import { DevicePage } from '../../../../../features/account/security/devices/device-page';

export const Route = createFileRoute('/u/$slot/security/devices/$clientId')({ component: DeviceRoute });

function DeviceRoute() {
  const { clientId } = Route.useParams();
  return <DevicePage key={clientId} clientId={clientId} />;
}
