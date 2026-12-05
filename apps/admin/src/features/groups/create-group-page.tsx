import { groupsMessages as m } from './messages';
import { GroupsPlaceholder } from './placeholder';
import type { GroupsPageProps } from './placeholder';

/** Creating a group: its details, then its access. */
export function CreateGroupPage({ slot, crumbs, crumbsLabel }: GroupsPageProps) {
  return <GroupsPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.createTitle} />;
}
