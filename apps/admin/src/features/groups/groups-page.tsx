import { groupsMessages as m } from './messages';
import { GroupsPlaceholder } from './placeholder';
import type { GroupsPageProps } from './placeholder';

/** Directory › Groups: every group in the organisation. */
export function GroupsPage({ slot, crumbs, crumbsLabel }: GroupsPageProps) {
  return <GroupsPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title} backToList={false} />;
}
