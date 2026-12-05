import type { Session } from '@yahel/auth';
import type { ConsoleCrumb } from '@yahel/ui';
import { ConsolePage, ConsolePlaceholder, FlowLink } from '@yahel/ui';
import { audiencesMessages as m } from './messages';

export interface AudiencesPageProps {
  session: Session;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/** A Target audiences page whose screens are on their way: its title, and the way back to the list. */
export function AudiencesPlaceholder({ slot, crumbs, crumbsLabel, title, backToList = true }: Pick<AudiencesPageProps, 'slot' | 'crumbs' | 'crumbsLabel'> & { title: string; backToList?: boolean }) {
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={title}>
      <ConsolePlaceholder
        icon="people-outline"
        look="page"
        title={m.soonTitle}
        action={
          backToList ? (
            <FlowLink href={`/u/${slot}/audiences`} variant="link">
              {m.back}
            </FlowLink>
          ) : undefined
        }
      >
        {m.soon}
      </ConsolePlaceholder>
    </ConsolePage>
  );
}
