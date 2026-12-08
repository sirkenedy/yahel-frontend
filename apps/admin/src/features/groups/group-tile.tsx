import { ConsoleIcon } from '@yahel/ui';
import type { ConsoleIconName } from '@yahel/ui';

/** The tinted square a group, or a group's access type, is drawn with. */
export const GroupTile = ({ icon = 'people-outline', size = 'small' }: { icon?: ConsoleIconName; size?: 'small' | 'large' }) => (
  <span className="groups-tile" data-size={size} aria-hidden="true">
    <ConsoleIcon name={icon} />
  </span>
);
