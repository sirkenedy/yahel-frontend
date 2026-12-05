import { useQuery } from '@tanstack/react-query';
import { ConsoleBanner, ConsoleMenu, ConsolePage, FlowButton, FlowIcon, FlowNotice, SearchField } from '@yahel/ui';
import type { ConsoleCrumb, ConsoleMenuItem } from '@yahel/ui';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { rootOf, unitsOrRoot } from '../../shared/units';
import type { Unit } from '../../shared/units';
import { unitsMessages as m } from './messages';
import { unitsQuery } from './queries';
import { CreateUnitDialog, EditUnitDialog } from './unit-details-dialogs';
import { CantDeleteDialog, DeleteUnitDialog } from './unit-delete-dialogs';
import { UnitIcon } from './unit-icon';
import { MoveUnitDialog } from './unit-move-dialog';
import { UnitPeoplePanel } from './unit-people-panel';
import { foldableOf, kidsOf, rowsOf, totalOf } from './unit-tree';
import type { TreeRow, UnitContents } from './unit-tree';
import './units.css';

export interface UnitsPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
}

type Open =
  | { kind: 'create'; parentId: string }
  | { kind: 'edit' | 'move' | 'delete'; id: string }
  | { kind: 'blocked'; id: string; contents: UnitContents }
  | { kind: 'people'; id: string; forDelete: boolean };

/** Directory › Organisational units: the unit tree, creating, editing, moving and deleting units, and moving the people in them. */
export function UnitsPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel }: UnitsPageProps) {
  const list = useQuery(unitsQuery(session, tenantId));
  const [q, setQ] = useState('');
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [tip, setTip] = useState(true);
  const [open, setOpen] = useState<Open | null>(null);
  const [tagged, setTagged] = useState<{ id: string; tag: string } | null>(null);

  const units = list.data ? unitsOrRoot(list.data, tenantId, organisation) : [];
  const root = rootOf(units);
  const byId = (id: string) => units.find((unit) => unit._id === id) ?? null;
  const searching = q.trim().length > 0;
  const rows = rowsOf(units, { q, closed, withDescription: true });
  const foldable = foldableOf(units);
  const anyOpen = foldable.some((unit) => !closed.has(unit._id)) || (!!root && closed.has(root._id));
  const people = kidsOf(units, null).reduce((sum, top) => sum + totalOf(top, units), 0);
  const close = () => setOpen(null);
  /** Shows a unit that just arrived somewhere: its parents unfolded, the search cleared, and a tag on it. */
  const reveal = (unit: Unit, tag: string) => {
    setClosed((before) => {
      const next = new Set(before);
      for (let at: Unit | null = byId(unit.parentId ?? ''); at; at = at.parentId ? byId(at.parentId) : null) next.delete(at._id);
      return next;
    });
    setQ('');
    setTagged({ id: unit._id, tag });
  };
  const toggle = (id: string) =>
    setClosed((before) => {
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const askDelete = (unit: Unit) => {
    const kids = kidsOf(units, unit._id);
    // What the list already knows rules out most refusals; the server's count, which includes invited people, decides the rest.
    if (unit.memberCount > 0 || kids.length) setOpen({ kind: 'blocked', id: unit._id, contents: { people: unit.memberCount, subUnits: kids.map((kid) => ({ _id: kid._id, name: kid.name })) } });
    else setOpen({ kind: 'delete', id: unit._id });
  };

  const menuOf = ({ kind }: TreeRow): ConsoleMenuItem[] => [
    { id: 'add', label: m.menu.add },
    ...(kind === 'unit' ? [{ id: 'move', label: m.menu.move }] : []),
    kind === 'root' ? { id: 'edit', label: m.menu.edit, detail: m.menu.editRootOff, isDisabled: true } : { id: 'edit', label: m.menu.edit },
    { id: 'people', label: m.menu.people },
    ...(kind === 'unit' ? [{ id: 'delete', label: m.menu.delete }] : []),
  ];
  const act = (unit: Unit, action: string) => {
    if (action === 'add') setOpen({ kind: 'create', parentId: unit._id });
    else if (action === 'people') setOpen({ kind: 'people', id: unit._id, forDelete: false });
    else if (action === 'delete') askDelete(unit);
    else if (action === 'move' || action === 'edit') setOpen({ kind: action, id: unit._id });
  };

  const row = (one: TreeRow, index: number) => {
    const { unit, depth, kind, kids, isOpen, place } = one;
    const total = totalOf(unit, units);
    const tag = tagged?.id === unit._id ? tagged.tag : null;
    return (
      <li key={unit._id} className="units-row" data-first={index === 0 || undefined} style={{ '--depth': depth } as CSSProperties}>
        <span className="units-row__name">
          {kids && !place ? (
            <button type="button" className="units-chevron" aria-expanded={isOpen} aria-label={m.toggle(unit.name, isOpen)} onClick={() => toggle(unit._id)}>
              <FlowIcon name="chevron-forward" />
            </button>
          ) : (
            <span className="units-chevron-space" aria-hidden="true" />
          )}
          <UnitIcon kind={kind} />
          <span className="units-row__titles">
            <span className="units-row__title">
              <span className="units-row__unit">{unit.name}</span>
              {kind === 'root' ? <span className="units-tag">{m.topLevel}</span> : null}
              {kind === 'guest' ? (
                <span className="units-tag">
                  <FlowIcon name="lock" />
                  {m.forGuests}
                </span>
              ) : null}
              {tag ? (
                <span className="units-tag" data-tone="new">
                  {tag}
                </span>
              ) : null}
            </span>
            {place ? <span className="units-row__place">{m.inPath(place)}</span> : null}
            <span className="units-row__phone">{m.phoneLine(unit.memberCount, kids)}</span>
          </span>
        </span>
        <span className="units-row__people">
          {kind !== 'guest' && unit.memberCount > 0 ? (
            <button type="button" className="units-count" aria-label={m.showPeople(unit.memberCount, unit.name)} onClick={() => setOpen({ kind: 'people', id: unit._id, forDelete: false })}>
              {unit.memberCount}
            </button>
          ) : (
            <span className="units-row__number">{unit.memberCount}</span>
          )}
          {total !== unit.memberCount ? <span className="units-row__sub">{m.including(total)}</span> : null}
        </span>
        <span className="units-row__description">{unit.description || m.noDescription}</span>
        <span className="units-row__actions">
          {kind === 'guest' ? (
            <span className="units-row__managed" title={m.managedWhy}>
              <FlowIcon name="lock" />
              <span>{m.managed}</span>
            </span>
          ) : (
            <>
              <span className="units-row__quick">
                <FlowButton variant="round" aria-label={m.addSubUnitTo(unit.name)} onPress={() => act(unit, 'add')}>
                  <FlowIcon name="plus" />
                </FlowButton>
                <FlowButton variant="round" aria-label={kind === 'root' ? m.rootMoveOff : m.moveUnit(unit.name)} isDisabled={kind === 'root'} onPress={() => act(unit, 'move')}>
                  <FlowIcon name="folder-move" />
                </FlowButton>
              </span>
              <ConsoleMenu look="row" label={m.actions(unit.name)} heading={unit.name} items={menuOf(one)} onAction={(action) => act(unit, action)} />
            </>
          )}
        </span>
      </li>
    );
  };

  const target = open && open.kind !== 'create' ? byId(open.id) : null;

  return (
    <ConsolePage
      wide
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={list.data ? m.subline(units.length, people) : undefined}
      actions={
        <FlowButton variant="primary" icon="plus" size="small" isDisabled={!root} onPress={() => root && setOpen({ kind: 'create', parentId: root._id })}>
          {m.create}
        </FlowButton>
      }
    >
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : (
        <div className="units-page">
          {tip ? (
            <ConsoleBanner
              icon="folder"
              title={m.tip.title}
              action={
                <FlowButton variant="round" aria-label={m.tip.dismiss} onPress={() => setTip(false)}>
                  <FlowIcon name="close" />
                </FlowButton>
              }
            >
              {m.tip.body}
            </ConsoleBanner>
          ) : null}
          <div className="units-tools">
            <span className="units-tools__search">
              <SearchField label={m.search} placeholder={m.searchPlaceholder} value={q} onChange={setQ} />
            </span>
            {searching ? (
              <FlowButton variant="quiet" size="small" icon="close" onPress={() => setQ('')}>
                {m.clearSearch}
              </FlowButton>
            ) : null}
            <FlowButton variant="quiet" size="small" isDisabled={searching || !foldable.length} onPress={() => setClosed(anyOpen ? new Set(foldable.map((unit) => unit._id)) : new Set())}>
              {anyOpen ? m.collapseAll : m.expandAll}
            </FlowButton>
          </div>
          {searching ? (
            <p className="units-matches" role="status">
              {m.matches(rows.length, q.trim())}
            </p>
          ) : null}
          <div className="units-table">
            <div className="units-table__head" aria-hidden="true">
              <span>{m.columns.unit}</span>
              <span>{m.columns.people}</span>
              <span>{m.columns.description}</span>
              <span />
            </div>
            {rows.length ? (
              <ul className="units-table__rows" aria-label={m.table}>
                {rows.map(row)}
              </ul>
            ) : (
              <div className="units-table__none">
                <span>{m.noMatch(q.trim())}</span>
                <FlowButton variant="quiet" size="small" onPress={() => setQ('')}>
                  {m.clearSearch}
                </FlowButton>
              </div>
            )}
          </div>
        </div>
      )}

      {open?.kind === 'create' ? (
        <CreateUnitDialog
          session={session}
          tenantId={tenantId}
          units={units}
          parentId={open.parentId}
          onClose={close}
          onCreated={(created) => {
            setTip(false);
            reveal(created, m.newTag);
            close();
          }}
        />
      ) : null}
      {open?.kind === 'edit' && target ? <EditUnitDialog session={session} tenantId={tenantId} units={units} unit={target} onClose={close} /> : null}
      {open?.kind === 'move' && target ? (
        <MoveUnitDialog
          session={session}
          tenantId={tenantId}
          units={units}
          unit={target}
          onClose={close}
          onMoved={(moved) => {
            reveal(moved, m.movedTag);
            close();
          }}
        />
      ) : null}
      {open?.kind === 'delete' && target ? <DeleteUnitDialog session={session} tenantId={tenantId} unit={target} onClose={close} onBlocked={(contents) => setOpen({ kind: 'blocked', id: target._id, contents })} /> : null}
      {open?.kind === 'blocked' && target ? <CantDeleteDialog unit={target} contents={open.contents} onClose={close} onMovePeople={() => setOpen({ kind: 'people', id: target._id, forDelete: true })} /> : null}
      {open?.kind === 'people' && target ? (
        <UnitPeoplePanel session={session} tenantId={tenantId} slot={slot} units={units} unit={target} forDelete={open.forDelete} onClose={close} onDelete={() => setOpen({ kind: 'delete', id: target._id })} />
      ) : null}
    </ConsolePage>
  );
}
