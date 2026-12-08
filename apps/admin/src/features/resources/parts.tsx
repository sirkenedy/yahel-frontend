import type { ResourceCategory } from '@yahel/api-client';
import { ConsoleIcon, ConsoleMenu, FlowButton } from '@yahel/ui';
import type { ConsoleMenuItem, ConsoleIconName } from '@yahel/ui';
import type { ReactNode } from 'react';
import { resourcesMessages as m } from './messages';

const icons: Record<ResourceCategory | 'building' | 'place' | 'feature' | 'outside' | 'person' | 'file', ConsoleIconName> = {
  meeting_space: 'door',
  equipment: 'package',
  building: 'building',
  place: 'pin',
  feature: 'tag',
  outside: 'globe',
  person: 'person',
  file: 'file',
};

/** The tile before a name: a door for a room, a box for equipment, a building, a tag for a feature. */
export function KindTile({ kind, size = 'regular' }: { kind: keyof typeof icons; size?: 'regular' | 'large' }) {
  return (
    <span className="res-tile" data-kind={kind} data-size={size === 'large' ? 'large' : undefined} aria-hidden="true">
      <ConsoleIcon name={icons[kind]} />
    </span>
  );
}

interface TabBarProps {
  /** What the tab is for, in one line. */
  intro: string;
  /** Occasional tasks, such as uploading a list, behind ⋯. */
  more?: { items: ConsoleMenuItem[]; onAction: (id: string) => void };
  /** The tab's one primary action; on a phone the + button stands in for it. */
  primary?: { label: string; onPress: () => void; isDisabled?: boolean };
}

/** The bar every tab opens with: what it is for, its ⋯ menu and its one primary button. */
export function TabBar({ intro, more, primary }: TabBarProps) {
  return (
    <div className="res-tabbar">
      <p className="res-tabbar__intro">{intro}</p>
      <div className="res-tabbar__actions">
        {more ? <ConsoleMenu look="row" label={m.moreActions} heading={m.moreActions} items={more.items} onAction={more.onAction} /> : null}
        {primary ? (
          <span className="res-tabbar__primary">
            <FlowButton variant="primary" size="small" icon="plus" onPress={primary.onPress} isDisabled={primary.isDisabled}>
              {primary.label}
            </FlowButton>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** A small rounded word on a row: a feature, a floor, New. */
export const Tag = ({ children, tone }: { children: ReactNode; tone?: 'new' | 'floor' }) => (
  <span className="res-tag" data-tone={tone}>
    {children}
  </span>
);

/** Closes a dialog unless it is busy saving. */
export const closeUnless = (busy: boolean, onClose: () => void) => (open: boolean) => (open || busy ? undefined : onClose());
