import { useQuery } from '@tanstack/react-query';
import type { PolicyUnitNode, WorkspaceGroup, WorkspaceMember } from '@yahel/api-client';
import { FlowChip, FlowChips, FlowIcon, PriorityList, SearchField, UnitTree } from '@yahel/ui';
import type { PriorityListItem } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { UnitIcon } from '../../shared/unit-icon';
import { kindOf } from '../../shared/units';
import { directorySettingsMessages } from './messages';
import { groupSearchQuery, userSearchQuery } from './queries';
import { findUnits, hasOwn } from './settings';
import type { ScopeSearch } from './settings';
import { useDebouncedValue } from './use-debounced-value';

const m = directorySettingsMessages.appliesTo;
const SEARCH_DELAY = 250;

export type ScopeTab = NonNullable<ScopeSearch['tab']>;

/** Units, Groups and Users, as one segmented control. */
export function ScopeTabs({ tab, onTab }: { tab: ScopeTab; onTab: (tab: ScopeTab) => void }) {
  return (
    <FlowChips label={m.tabs} isLabelHidden layout="segmented" value={tab} onChange={onTab}>
      <FlowChip value="units">{m.units}</FlowChip>
      <FlowChip value="groups">{m.groups}</FlowChip>
      <FlowChip value="users">{m.users}</FlowChip>
    </FlowChips>
  );
}

/** The Guests unit's tile, as the Units page draws it; other units have none here. */
export function GuestsTile({ unit }: { unit: Pick<PolicyUnitNode, 'isGuest' | 'path' | 'parent'> }) {
  return kindOf({ isGuest: unit.isGuest, path: unit.path, parentId: unit.parent?._id ?? null }) === 'guest' ? <UnitIcon kind="guest" size="small" /> : null;
}

/** The dot of a unit with its own setting, named for assistive technology. */
function OwnMark({ unit, organisation }: { unit: PolicyUnitNode; organisation: string }) {
  const label = unit.isGuest ? m.ownMarkGuests(organisation) : m.ownMark;
  return (
    <span className="ds-own" title={label}>
      <span className="ws-console-hidden">{label}</span>
    </span>
  );
}

/** The units as a tree, or a search's matches with their paths. A dot marks a unit with its own setting. */
export function UnitsPanel({ units, selected, onPick, organisation }: { units: readonly PolicyUnitNode[]; selected: string | null; onPick: (unitId: string) => void; organisation: string }) {
  const [query, setQuery] = useState('');
  const found = findUnits(units, query);
  const own = new Set(units.filter(hasOwn).map((unit) => unit._id));
  return (
    <div className="ds-panel">
      <SearchField label={m.searchUnits} placeholder={m.searchUnits} value={query} onChange={setQuery} />
      {query.trim() ? (
        found.length ? (
          <ul className="ds-results" aria-label={m.unitsFound}>
            {found.map(({ unit, path }) => (
              <li key={unit._id}>
                <button type="button" className="ds-result" aria-current={unit._id === selected || undefined} onClick={() => onPick(unit._id)}>
                  <GuestsTile unit={unit} />
                  <span className="ds-result__text">
                    <span className="ds-result__name">{unit.name}</span> {path ? (
                      <span className="ds-result__detail" data-kind="path">
                        {path}
                      </span>
                    ) : null}
                  </span>
                  {own.has(unit._id) ? <OwnMark unit={unit} organisation={organisation} /> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ds-help">{m.noUnits}</p>
        )
      ) : (
        <div className="ds-tree">
          <UnitTree
            label={m.unitsTree}
            units={units.map((unit) => ({ id: unit._id, name: unit.name, parentId: unit.parent?._id ?? null }))}
            mode="one"
            startFolded
            selected={selected ? [selected] : []}
            onChange={([unitId]) => (unitId ? onPick(unitId) : undefined)}
            toggleLabel={m.toggleUnit}
            icon={(row) => {
              const unit = units.find((one) => one._id === row.id);
              return unit ? <GuestsTile unit={unit} /> : null;
            }}
            note={(row) => {
              const unit = units.find((one) => one._id === row.id);
              return unit && own.has(unit._id) ? <OwnMark unit={unit} organisation={organisation} /> : null;
            }}
          />
        </div>
      )}
      <p className="ds-legend">
        <span className="ds-own" aria-hidden="true" />
        {m.ownMark}
      </p>
    </div>
  );
}

const isSecurity = (group: Pick<WorkspaceGroup, 'labels'>) => group.labels.includes('security');

/** Add a security group, and the groups with a setting in priority order, dragged or moved with the arrow keys. */
export function GroupsPanel({
  session,
  tenantId,
  items,
  currentId,
  inList,
  onPick,
  onAdd,
  onMakeSecurity,
  onMove,
  onRemove,
}: {
  session: AdminSession;
  tenantId: string;
  items: readonly PriorityListItem[];
  currentId: string | null;
  inList: ReadonlySet<string>;
  onPick: (groupId: string) => void;
  onAdd: (group: WorkspaceGroup) => void;
  onMakeSecurity: (group: WorkspaceGroup) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (groupId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), SEARCH_DELAY);
  const found = useQuery(groupSearchQuery(session, tenantId, search));
  const results = query.trim() && found.data ? found.data : [];
  return (
    <div className="ds-panel">
      <SearchField label={m.addGroup} placeholder={m.addGroup} value={query} onChange={setQuery} />
      {query.trim() && search ? (
        <ul className="ds-results" aria-label={m.groupsFound} aria-busy={found.isFetching}>
          {results.map((group) => (
            <li key={group._id} className="ds-group-result">
              <span className="ds-result__text">
                <span className="ds-result__nameline">
                  <span className="ds-result__name">{group.name}</span>
                  {isSecurity(group) ? (
                    <>
                      {' '}
                      <span className="ds-tag" data-tone="info">
                        {m.security}
                      </span>
                    </>
                  ) : null}
                </span>{' '}
                <span className="ds-result__detail">{group.email}</span>
                {isSecurity(group) ? null : (
                  <span className="ds-result__warning">
                    {m.notSecurity}{' '}
                    <button type="button" className="ds-inline" onClick={() => onMakeSecurity(group)}>
                      {m.makeOne}
                    </button>
                  </span>
                )}
              </span>
              {inList.has(group._id) ? (
                <span className="ds-added" role="img" aria-label={m.added(group.name)}>
                  <FlowIcon name="check" />
                </span>
              ) : isSecurity(group) ? (
                <button
                  type="button"
                  className="ds-add"
                  aria-label={m.add(group.name)}
                  onClick={() => {
                    setQuery('');
                    onAdd(group);
                  }}
                >
                  <FlowIcon name="plus" />
                </button>
              ) : null}
            </li>
          ))}
          {found.data && !results.length ? <li className="ds-help ds-help--inside">{m.noGroups}</li> : null}
        </ul>
      ) : null}
      {items.length ? (
        <>
          <div className="ds-priority-head">
            <span className="ds-label">{m.priority}</span>
            <span className="ds-priority-hint">{m.dragHint}</span>
          </div>
          <PriorityList label={m.priorityList} items={items} currentId={currentId} onPick={onPick} onMove={onMove} onRemove={onRemove} handleLabel={m.reorder} removeLabel={m.remove} />
        </>
      ) : (
        <p className="ds-help">{m.groupsEmpty}</p>
      )}
    </div>
  );
}

const initials = (member: WorkspaceMember) =>
  [member.person?.firstName, member.person?.lastName]
    .flatMap((part) => (part ? [part.charAt(0)] : []))
    .join('')
    .toUpperCase() || (member.person?.email ?? '?').charAt(0).toUpperCase();

/** Look one person up: a search by name or address, then who is picked, with a way to clear it. */
export function UsersPanel({ session, tenantId, picked, onPick, onClear }: { session: AdminSession; tenantId: string; picked: { name: string; unit: string } | null; onPick: (memberId: string) => void; onClear: () => void }) {
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), SEARCH_DELAY);
  const found = useQuery(userSearchQuery(session, tenantId, search));
  const results = query.trim() && found.data ? found.data : [];
  return (
    <div className="ds-panel">
      <SearchField label={m.searchUsers} placeholder={m.searchUsers} value={query} onChange={setQuery} />
      {query.trim() && search ? (
        <ul className="ds-results" aria-label={m.usersFound} aria-busy={found.isFetching}>
          {results.map((member) => (
            <li key={member._id}>
              <button
                type="button"
                className="ds-result"
                onClick={() => {
                  setQuery('');
                  onPick(member._id);
                }}
              >
                <span className="ds-avatar" aria-hidden="true">
                  {initials(member)}
                </span>
                <span className="ds-result__text">
                  <span className="ds-result__name">{member.person?.displayName ?? member.person?.email ?? m.formerMember}</span>{' '}
                  <span className="ds-result__detail">{[member.ou?.name, member.person?.email].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
          {found.data && !results.length ? <li className="ds-help ds-help--inside">{m.noUsers}</li> : null}
        </ul>
      ) : null}
      {picked ? (
        <div className="ds-picked">
          <span className="ds-picked__text">
            <span className="ds-picked__name">{picked.name}</span> <span className="ds-picked__unit">{picked.unit}</span>
          </span>
          <button type="button" className="ds-iconbutton" aria-label={m.clearUser(picked.name)} onClick={onClear}>
            <FlowIcon name="close" />
          </button>
        </div>
      ) : null}
      <p className="ds-help">{m.usersHelp}</p>
    </div>
  );
}
