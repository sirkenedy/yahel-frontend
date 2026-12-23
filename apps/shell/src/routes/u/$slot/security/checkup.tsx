import { createFileRoute } from '@tanstack/react-router';
import { CheckupPage } from '../../../../features/account/security/checkup/checkup-page';
import { checkupSearchOf, sectionOf } from '../../../../features/account/security/checkup/checkup-search';

export const Route = createFileRoute('/u/$slot/security/checkup')({ validateSearch: checkupSearchOf, component: CheckupRoute });

function CheckupRoute() {
  return <CheckupPage open={sectionOf(Route.useSearch())} />;
}
