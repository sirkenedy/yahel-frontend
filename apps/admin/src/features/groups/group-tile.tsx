import { FlowIcon } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';

/** The tinted square a group, or a group's access type, is drawn with. */
export const GroupTile = ({ icon = 'people-outline', size = 'small' }: { icon?: FlowIconName; size?: 'small' | 'large' }) => (
  <span className="groups-tile" data-size={size} aria-hidden="true">
    <FlowIcon name={icon} />
  </span>
);
