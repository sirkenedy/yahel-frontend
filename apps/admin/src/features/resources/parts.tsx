import type { ResourceBooker, ResourceCategory } from '@yahel/api-client';
import { ConsoleIcon, ConsoleMenu, FlowButton, FlowNotice } from '@yahel/ui';
import type { ConsoleMenuItem, ConsoleIconName } from '@yahel/ui';
import type { ReactNode } from 'react';
import type { BookersRefusal } from './failures';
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

interface RefusedNoticeProps {
  refusal: BookersRefusal;
  /** The list that was refused: it names the groups. */
  bookers: readonly ResourceBooker[];
  organisation: string;
  title?: string;
  actionLabel?: (count: number) => string;
  isPending: boolean;
  onRemove: () => void;
}

/** A save of who can book that the server refused: each entry it named, in words, and one action that takes them out and saves again. */
export function RefusedNotice({ refusal, bookers, organisation, title = m.page.refused.title, actionLabel = m.page.refused.remove, isPending, onRemove }: RefusedNoticeProps) {
  const r = m.page.refused;
  const groupName = (id: string) => bookers.find((one) => one.type === 'group' && one.group?._id === id)?.group?.name ?? null;
  const lines = [...refusal.groups.map((id) => ({ key: id, text: r.group(groupName(id)) })), ...refusal.entries.map((entry) => ({ key: entry.value, text: r.entry[entry.reason](entry.value, organisation) }))];
  return (
    <FlowNotice
      tone="danger"
      title={title}
      actions={
        <FlowButton size="small" onPress={onRemove} isPending={isPending} pendingLabel={m.saving}>
          {actionLabel(lines.length)}
        </FlowButton>
      }
    >
      {lines.map((line) => (
        <span key={line.key} className="res-refused" data-sensitive>
          {line.text}
        </span>
      ))}
    </FlowNotice>
  );
}
