import type { Session } from '@yahel/auth';
import type { ConsoleCrumb } from '@yahel/ui';
import { ConsolePage, ConsolePlaceholder, FlowLink } from '@yahel/ui';
import { groupsMessages as m } from './messages';

export interface GroupsPageProps {
  session: Session;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

/** A Groups page whose screens are on their way: its title, and the way back to the list. */
export function GroupsPlaceholder({ slot, crumbs, crumbsLabel, title, backToList = true }: Pick<GroupsPageProps, 'slot' | 'crumbs' | 'crumbsLabel'> & { title: string; backToList?: boolean }) {
  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} title={title}>
      <ConsolePlaceholder
        icon="people-outline"
        look="page"
        title={m.soonTitle}
        action={
          backToList ? (
            <FlowLink href={`/u/${slot}/groups`} variant="link">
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
