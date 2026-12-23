import { createFileRoute } from '@tanstack/react-router';
import { FindPhonePage } from '../../../../../features/account/security/find/find-phone-page';

export const Route = createFileRoute('/u/$slot/security/find/$clientId')({ component: FindPhoneRoute });

function FindPhoneRoute() {
  const { clientId } = Route.useParams();
  return <FindPhonePage key={clientId} clientId={clientId} />;
}
