import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import type { MemberListQuery } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { AccountFace, ConsolePage, ConsolePlaceholder, DataTable, FilterChip, FlowButton, FlowChip, FlowChips, FlowIcon, FlowLink, FlowNotice, SearchField, StatusTag, useCompactConsole } from '@yahel/ui';
import type { ConsoleCrumb, DataTableColumn, DataTableSort } from '@yahel/ui';
import { useRef, useState } from 'react';
import { useStore } from 'zustand';
import { BulkActions } from './bulk-actions';
import type { BulkReport } from './bulk-actions';
import { DownloadDialog } from './download-dialog';
import { bulkMessages as b, guestsMessages as gm, personWords as w, usersMessages as m } from './messages';
import { MemberRowActions, MemberRowDialogs } from './member-row-actions';
import type { MemberRowAction } from './member-row-actions';
import { MoreMenu } from './more-menu';
import { nameOf, personOf, statusFilters, statusTone, whenOf } from './people';
import type { Person, StatusFilter } from './people';
import { everyoneMatching, peopleCountQuery, peopleQuery, unitsQuery } from './queries';
import { UnitsPanel } from './units-panel';
import type { UnitPick } from './units-panel';
import { countedTree, movableUnits, ORGANISATION_UNIT, rootOf, unitFilterOf, unitOf, unitsOrRoot } from '../../shared/units';
import { useDebouncedValue } from './use-debounced-value';

export interface UsersSearch {
  q: string;
  status: StatusFilter;
  /** The units picked; none means everyone. */
  units: string[];
  pick: UnitPick;
  sort: 'ascending' | 'descending';
}

export interface UsersPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  search: UsersSearch;
  /** The search, the status and the units are part of the address, so a view can be shared or bookmarked. */
  onSearch: (next: UsersSearch) => void;
}

/** How long typing has to pause before the server is asked. */
const SEARCH_PAUSE = 300;

/** A person's face: their picture or initials when Admin knows them, otherwise a plain outline. */
export function PersonFace({ person, size = 'small' }: { person: Person; size?: 'small' | 'large' }) {
  if (person.name && person.email) return <AccountFace name={person.name} email={person.email} initials={person.initials} avatarUrl={person.photo} size={size} toneKey={person.member._id} />;
  return (
    <span className={`ws-flow-avatar ws-flow-avatar--outline${size === 'small' ? ' ws-flow-avatar--small' : ''}`} aria-hidden="true">
      <FlowIcon name="person" />
    </span>
  );
}

export const PersonStatus = ({ person }: { person: Person }) => (
  <StatusTag tone={statusTone[person.member.status]}>
    {w.status[person.member.status]}
  </StatusTag>
);

/** Who is in the organisation: units to narrow by, a table the server searches, filters, sorts and counts, and actions on the people selected. */
export function UsersPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: UsersPageProps) {
  const me = useStore(session.store, (state) => state.profile);
  const unitList = useQuery(unitsQuery(session, tenantId));
  const compact = useCompactConsole();
  const [unitsShown, setUnitsShown] = useState<boolean | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [chosen, setChosen] = useState<ReadonlyMap<string, Person>>(new Map());
  const [report, setReport] = useState<BulkReport | null>(null);
  const [target, setTarget] = useState<{ person: Person; action: MemberRowAction } | null>(null);
  const showRef = useRef<HTMLButtonElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  // After the panel or a filter chip goes, focus moves to what took its place, once it has been drawn.
  const setFocusNext = (which: 'show' | 'panel' | 'scope') =>
    requestAnimationFrame(() => {
      const target = which === 'show' ? showRef.current : which === 'panel' ? document.querySelector<HTMLElement>('.users-units [role="radio"], .users-units button') : (scopeRef.current?.querySelector<HTMLElement>('button') ?? document.querySelector<HTMLElement>('.users-tools input'));
      target?.focus();
    });

  const units = unitList.data ? unitsOrRoot(unitList.data, tenantId, organisation) : [];
  const root = rootOf(units);
  // Guests have their own page, so the Guests unit is never one of the units picked here.
  const picked = search.units.filter((id) => units.some((unit) => unit._id === id && !unit.isGuest) && !(search.pick === 'one' && id === root?._id));
  const ouIds = unitFilterOf(picked);
  // Units in the address are only known once the units are; until then nothing is asked, so the list isn't fetched twice.
  const ready = !search.units.length || !unitList.isPending;
  const scope: MemberListQuery = ouIds.length ? { type: 'internal', ouIds, includeSubUnits: true } : { type: 'internal' };
  const q = useDebouncedValue(search.q.trim(), SEARCH_PAUSE);
  const listQuery: MemberListQuery = { ...scope, search: q || undefined, status: search.status === 'all' ? undefined : search.status, sort: 'name', order: search.sort === 'ascending' ? 'ASC' : 'DESC' };

  const list = useInfiniteQuery({ ...peopleQuery(session, tenantId, listQuery), enabled: ready, placeholderData: keepPreviousData });
  // Without units picked, the All chip is everyone, so it isn't asked for twice.
  const chipQueries = statusFilters.filter((status) => status !== 'all' || ouIds.length).map((status): MemberListQuery => ({ ...scope, status: status === 'all' ? undefined : status }));
  const [everyone, ...asked] = useQueries({
    queries: [{ type: 'internal' as const }, ...chipQueries].map((query) => ({ ...peopleCountQuery(session, tenantId, query), enabled: ready })),
  });
  const chips = ouIds.length ? asked : [everyone, ...asked];
  const counted = units.filter((unit) => unit._id !== root?._id && unit._id !== ORGANISATION_UNIT && !unit.isGuest);
  const unitCounts = useQueries({ queries: counted.map((unit) => peopleCountQuery(session, tenantId, { type: 'internal', ouIds: [unit._id], includeSubUnits: true })) });
  const countOf = (unit: { _id: string }) => (unit._id === root?._id ? everyone?.data : unitCounts[counted.findIndex((one) => one._id === unit._id)]?.data);

  const people = (list.data?.pages ?? []).flatMap((page) => page.items).map((member) => personOf(member, me));
  // The last-administrator rule needs everyone; a search, a status or a unit, or a page not loaded yet, leaves it to the server.
  const wholeOrganisation = list.hasNextPage || q || search.status !== 'all' || ouIds.length ? undefined : people;
  const shownTotal = list.data?.pages[0]?.meta.total ?? 0;
  const total = everyone?.data;
  const unitName = (person: Person) => unitOf(person.member, units)?.name ?? person.member.ou?.name ?? '';
  const sort: DataTableSort = { columnId: 'name', direction: search.sort, onChange: (next) => onSearch({ ...search, sort: next.direction }) };
  // The ticked people as the list now shows them; one no longer shown keeps how they were when ticked.
  const selected = [...chosen.keys()].map((id) => people.find(({ member }) => member._id === id) ?? chosen.get(id)!);
  const countsFailed = [everyone, ...asked, ...unitCounts].some((count) => count?.isError);
  const pickedUnits = units.filter((unit) => picked.includes(unit._id));
  const setUnits = (next: { pick: UnitPick; units: string[] }) => onSearch({ ...search, pick: next.pick, units: next.units });
  const stop = (id: string) => {
    setUnits({ pick: search.pick, units: picked.filter((one) => one !== id) });
    setFocusNext('scope');
  };
  const choose = (ids: Set<string>) =>
    setChosen((before) => {
      const next = new Map<string, Person>();
      for (const id of ids) {
        const person = people.find(({ member }) => member._id === id) ?? before.get(id);
        if (person) next.set(id, person);
      }
      return next;
    });
  const rowsOf = (list: readonly Person[]) => list.map((person) => ({ person, unit: unitName(person) }));

  const columns: DataTableColumn<Person>[] = [
    {
      id: 'name',
      header: m.columns.name,
      sortable: true,
      cell: (person) => (
        <span className="ws-console-person">
          <PersonFace person={person} />
          <span className="ws-console-person__text">
            <span>{nameOf(person)}</span>
            <span className="ws-console-person__sub">{person.email ?? w.added(whenOf(person.member.createdAt) ?? w.notYet)}</span>
            <span className="ws-console-person__meta">{m.meta(unitName(person), w.role[person.member.role])}</span>
          </span>
        </span>
      ),
    },
    { id: 'unit', header: m.columns.unit, cell: (person) => <span className="users-unit">{unitName(person)}</span>, secondary: true, width: '15.6%' },
    { id: 'role', header: m.columns.role, cell: (person) => w.role[person.member.role], secondary: true, width: '8.5%' },
    { id: 'status', header: m.columns.status, cell: (person) => <PersonStatus person={person} />, width: '12%' },
    { id: 'twoStep', header: m.columns.twoStep, secondary: true, wideOnly: true, width: '7%', cell: (person) => (person.member.twoStep.enrolled ? w.twoStep.on : w.twoStep.off) },
    { id: 'last', header: m.columns.lastSignIn, cell: (person) => whenOf(person.member.lastSignInAt) ?? w.notYet, secondary: true, width: '13.2%' },
    { id: 'actions', header: gm.columns.actions, cell: (person) => <MemberRowActions person={person} everyone={wholeOrganisation} unitsReady={!!unitList.data} onAction={(action) => setTarget({ person, action })} />, width: '10%' },
  ];

  const reset = (
    <FlowButton variant="link" onPress={() => onSearch({ q: '', status: 'all', units: [], pick: search.pick, sort: search.sort })}>
      {m.showAll}
    </FlowButton>
  );
  const empty = (
    <ConsolePlaceholder icon={q ? 'search' : 'people'} align="center" title={q ? m.noMatchTitle(q) : search.status !== 'all' ? m.noneWithStatus(w.status[search.status]) : m.noneInUnits} action={reset}>
      {q ? m.noMatch : null}
    </ConsolePlaceholder>
  );

  const panel = (onHide?: () => void) => (
    <UnitsPanel tree={countedTree(units, countOf, `/u/${slot}/guests`)} pick={search.pick} selected={picked.length ? picked : root ? [root._id] : []} onChange={setUnits} manageHref={`/u/${slot}/units`} onHide={onHide} />
  );
  // As designed: the panel starts open where the organisation has units of its own, and closed where it has none yet.
  const unitsHidden = !(unitsShown ?? (!compact && movableUnits(units).length > 0));
  const showPanel = !unitsHidden && units.length > 0;

  return (
    <ConsolePage
      wide
      crumbs={crumbs}
      crumbsLabel={crumbsLabel}
      title={m.title}
      lede={total !== undefined ? m.count(total, organisation) : undefined}
      actions={
        <>
          <FlowButton variant="quiet" size="small" icon="download" onPress={() => setDownloading(true)} isDisabled={!list.data}>
            {m.download}
          </FlowButton>
          <MoreMenu session={session} tenantId={tenantId} slot={slot} />
          <FlowLink variant="primary" icon="plus" href={`/u/${slot}/users/add`}>
            {m.add}
          </FlowLink>
        </>
      }
    >
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failed}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      ) : (
        <div className="users-layout">
          {showPanel
            ? panel(() => {
                setUnitsShown(false);
                setFocusNext('show');
              })
            : null}
          <div className="users-main">
            <div className="users-scope" ref={scopeRef}>
              {units.length && unitsHidden ? (
                <FlowButton
                  ref={showRef}
                  variant="quiet"
                  size="small"
                  icon="filter"
                  onPress={() => {
                    setUnitsShown(true);
                    setFocusNext('panel');
                  }}
                >
                  {m.units.show}
                </FlowButton>
              ) : null}
              {pickedUnits.length === 0 ? (
                <span className="users-scope__text">{m.scope.everyone(organisation)}</span>
              ) : (
                <>
                  <span className="users-scope__text">{search.pick === 'one' ? m.scope.oneLabel : m.scope.several(pickedUnits.length)}</span>
                  {pickedUnits.map((unit) => (
                    <FilterChip key={unit._id} removeLabel={m.scope.stop} onRemove={() => stop(unit._id)}>
                      {search.pick === 'one' ? m.scope.withInside(unit.name) : unit.name}
                    </FilterChip>
                  ))}
                </>
              )}
            </div>
            {unitList.isError ? <p className="ws-console-note">{m.units.failed}</p> : null}
            <div className="users-tools">
              <span className="users-tools__search">
                <SearchField label={m.search} placeholder={m.searchPlaceholder} value={search.q} onChange={(next) => onSearch({ ...search, q: next })} />
              </span>
              <FlowChips label={m.filter} isLabelHidden value={search.status} onChange={(status) => onSearch({ ...search, status })} layout="filter">
                {statusFilters.map((status, index) => (
                  <FlowChip key={status} value={status} badge={chips[index]?.data === undefined ? undefined : String(chips[index].data)}>
                    {status === 'all' ? m.all : w.status[status]}
                  </FlowChip>
                ))}
              </FlowChips>
            </div>
            {report ? (
              <FlowNotice
                tone="danger"
                title={b.partly(report.done, report.total)}
                actions={
                  <FlowButton variant="quiet" size="small" onPress={() => setReport(null)}>
                    {b.dismiss}
                  </FlowButton>
                }
              >
                <p>{b.notChanged(report.failed.length)}</p>
                <ul className="users-failed">
                  {report.failed.map((one) => (
                    <li key={one.id}>{b.failedFor(one.name, one.reason)}</li>
                  ))}
                </ul>
              </FlowNotice>
            ) : null}
            {selected.length ? (
              <BulkActions
                session={session}
                tenantId={tenantId}
                organisation={organisation}
                selected={selected}
                units={units}
                onClear={() => setChosen(new Map())}
                onReport={setReport}
              />
            ) : null}
            <DataTable
              label={m.table}
              columns={columns}
              rows={people}
              rowKey={(person) => person.member._id}
              rowHref={(person) => `/u/${slot}/users/${person.member._id}`}
              empty={empty}
              selection={{ selected: new Set(chosen.keys()), onChange: choose, allLabel: m.selectAll, rowLabel: (person) => m.select(nameOf(person)) }}
              sort={sort}
              footer={
                <>
                  <span>{total === undefined || shownTotal === total ? m.shown(shownTotal) : m.shownOf(shownTotal, total)}</span>
                  <span>{m.clickHint}</span>
                </>
              }
            />
            {countsFailed ? <p className="ws-console-note">{m.countsFailed}</p> : null}
            {list.isFetchNextPageError ? (
              <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{m.tryAgain}</FlowButton>}>
                {m.moreFailed}
              </FlowNotice>
            ) : list.hasNextPage ? (
              <div className="users-more">
                <FlowButton variant="quiet" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={m.loadingMore}>
                  {m.showMore}
                </FlowButton>
              </div>
            ) : null}
          </div>
        </div>
      )}
      {target ? (
        <MemberRowDialogs
          key={`${target.person.member._id}-${target.action}`}
          session={session}
          tenantId={tenantId}
          slot={slot}
          organisation={organisation}
          person={target.person}
          action={target.action}
          units={units}
          everyone={people}
          onClose={() => setTarget(null)}
        />
      ) : null}
      {downloading ? (
        <DownloadDialog
          isOpen
          onClose={() => setDownloading(false)}
          organisation={organisation}
          shownCount={shownTotal}
          loadShown={async () => rowsOf((await everyoneMatching(session, listQuery)).map((member) => personOf(member, me)))}
          picked={rowsOf(selected)}
        />
      ) : null}
    </ConsolePage>
  );
}
