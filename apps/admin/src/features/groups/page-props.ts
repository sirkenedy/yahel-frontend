import type { ConsoleCrumb } from '@yahel/ui';
import type { AdminSession } from '../../shared/admin-session';

/** What every Groups page is handed by its route. */
export interface GroupsPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}
