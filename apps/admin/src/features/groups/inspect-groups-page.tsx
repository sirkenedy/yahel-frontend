import { groupsMessages as m } from './messages';
import { GroupsPlaceholder } from './placeholder';
import type { GroupsPageProps } from './placeholder';

/** Inspect groups: who is in which group, directly or through another. */
export function InspectGroupsPage({ slot, crumbs, crumbsLabel }: GroupsPageProps) {
  return <GroupsPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.inspectTitle} />;
}
