import { createFileRoute } from '@tanstack/react-router';
import { BillingPage } from '../../../../features/console/billing-page';

export const Route = createFileRoute('/u/$slot/_console/billing')({ component: Billing });

function Billing() {
  const { session, workspace } = Route.useRouteContext();
  const { slot } = Route.useParams();
  return <BillingPage session={session} tenantId={workspace.tenantId} slot={slot} />;
}
