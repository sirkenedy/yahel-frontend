import { groupsMessages as m } from './messages';
import { GroupsPlaceholder } from './placeholder';
import type { GroupsPageProps } from './placeholder';

export type GroupTab = 'overview' | 'members' | 'access';

export interface GroupPageProps extends GroupsPageProps {
  groupId: string;
  tab: GroupTab;
  onTab: (tab: GroupTab) => void;
}

/** One group: its overview, members and access settings. */
export function GroupPage({ slot, crumbs, crumbsLabel }: GroupPageProps) {
  return <GroupsPlaceholder slot={slot} crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.groupTitle} />;
}
