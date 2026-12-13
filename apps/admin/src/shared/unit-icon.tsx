import { FlowIcon } from '@yahel/ui';
import type { UnitKind } from './units';
import './unit-icon.css';

const icons = { root: 'building', guest: 'person', unit: 'folder' } as const;

/** A unit's tile: the organisation in ink, Guests outlined, the rest in the accent's tint. */
export const UnitIcon = ({ kind, size = 'regular' }: { kind: UnitKind; size?: 'regular' | 'small' }) => (
  <span className="units-icon" data-kind={kind} data-size={size === 'small' ? 'small' : undefined} aria-hidden="true">
    <FlowIcon name={icons[kind]} />
  </span>
);
