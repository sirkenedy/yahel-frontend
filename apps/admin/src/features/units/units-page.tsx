import type { Session } from '@yahel/auth';
import type { ConsoleCrumb } from '@yahel/ui';
import { ConsolePage, ConsolePlaceholder } from '@yahel/ui';
import { unitsMessages as m } from './messages';

export interface UnitsPageProps {
  session: Session;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/** Directory › Organisational units: the unit tree, and moving people between units. */
export function UnitsPage({ crumbs, crumbsLabel }: UnitsPageProps) {
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title}>
      <ConsolePlaceholder icon="unit" look="page" title={m.soonTitle}>
        {m.soon}
      </ConsolePlaceholder>
    </ConsolePage>
  );
}
