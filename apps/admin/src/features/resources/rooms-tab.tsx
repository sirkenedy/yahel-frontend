import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { BuildingLocations, Resource } from '@yahel/api-client';
import { ConsoleBanner, ConsoleMenu, ConsolePlaceholder, FlowButton, FlowChip, FlowChips, FlowIcon, FlowLink, FlowNotice, SearchField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { BuildingFilter } from './building-picker';
import { isFiltered, kinds, listQueryOf, noFilter, oneBuildingOf } from './filters';
import type { Kind, RoomsFilter } from './filters';
import { resourcesMessages } from './messages';
import { KindTile, TabBar, Tag } from './parts';
import { buildingsOf, isMultiCountry, noPlaces, placeLine } from './places';
import { buildingQuery, countsQuery, GROUPS_PAGE, PER_BUILDING, PER_BUILDING_SEARCHING, resourceGroupsQuery, resourcesListQuery } from './queries';
import { DeleteResourceDialog } from './resource-dialogs';
import { useDebouncedValue } from './use-debounced-value';

const m = resourcesMessages.rooms;

interface RoomsTabProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  tree: BuildingLocations;
  filter: RoomsFilter;
  onFilter: (next: RoomsFilter) => void;
  onAddBuilding: () => void;
  onAddResource: () => void;
  onUpload: () => void;
  onDownload: () => void;
}

const kindCount = (kind: Kind, counts: { all: number; meetingSpaces: number; equipment: number }) => (kind === 'all' ? counts.all : kind === 'rooms' ? counts.meetingSpaces : counts.equipment);

/**
 * Rooms and equipment: everything people book, searched and filtered on the server. Up to six buildings, a chip per
 * building; above six, the Building picker, and rooms grouped under their buildings (the first three, then Show all).
 */
export function RoomsTab({ session, tenantId, slot, tree, filter, onFilter, onAddBuilding, onAddResource, onUpload, onDownload }: RoomsTabProps) {
  const navigate = useNavigate();
  const [tip, setTip] = useState(true);
  const [deleting, setDeleting] = useState<Resource | null>(null);
  const search = useDebouncedValue(filter.q.trim(), 300);
  const many = tree.buildingCount > 6;
  const oneBuilding = oneBuildingOf(tree, filter.places);
  const grouped = many && !oneBuilding && !filter.others;
  const query = listQueryOf(filter, search, oneBuilding);
  const perBuilding = search ? PER_BUILDING_SEARCHING : PER_BUILDING;
  const counts = useQuery({ ...countsQuery(session, tenantId, query), placeholderData: keepPreviousData, enabled: tree.buildingCount > 0 });
  const flat = useInfiniteQuery({ ...resourcesListQuery(session, tenantId, query), enabled: tree.buildingCount > 0 && !grouped, placeholderData: keepPreviousData });
  const groups = useInfiniteQuery({ ...resourceGroupsQuery(session, tenantId, query, perBuilding), enabled: tree.buildingCount > 0 && grouped, placeholderData: keepPreviousData });
  const building = useQuery({ ...buildingQuery(session, tenantId, oneBuilding ?? ''), enabled: Boolean(oneBuilding) });
  const multi = isMultiCountry(tree);
  const set = (patch: Partial<RoomsFilter>) => onFilter({ ...filter, ...patch });
  const showBuilding = (id: string) => onFilter({ ...filter, places: { countries: [], states: [], buildings: [id] }, floor: null, others: false });
  const showOthers = () => onFilter({ ...filter, places: noPlaces, floor: null, others: true });

  if (!tree.buildingCount) {
    const s = m.start;
    return (
      <section className="res-start" aria-labelledby="res-start-title">
        <KindTile kind="building" size="large" />
        <h2 id="res-start-title" className="res-start__title">
          {s.title}
        </h2>
        <p className="res-quiet res-start__body">{s.body}</p>
        <ol className="res-start__steps">
          <li className="res-start__step" data-on>
            <span className="res-start__n" aria-hidden="true">
              1
            </span>
            <span className="res-start__text">
              <span className="res-start__name">{s.stepBuilding}</span>
              <span className="res-quiet">{s.stepBuildingDetail}</span>
            </span>
            <FlowButton variant="primary" size="small" icon="plus" onPress={onAddBuilding}>
              {s.stepBuilding}
            </FlowButton>
          </li>
          <li className="res-start__step">
            <span className="res-start__n" aria-hidden="true">
              2
            </span>
            <span className="res-start__text">
              <span className="res-start__name">{s.stepRooms}</span>
              <span className="res-quiet">{s.stepRoomsDetail}</span>
            </span>
          </li>
          <li className="res-start__step">
            <span className="res-start__n" aria-hidden="true">
              3
            </span>
            <span className="res-start__text">
              <span className="res-start__name">{s.stepFeatures}</span>
              <span className="res-quiet">{s.stepFeaturesDetail}</span>
            </span>
          </li>
        </ol>
        <FlowButton variant="link" onPress={onUpload}>
          {s.uploadAll}
        </FlowButton>
      </section>
    );
  }

  const inBuilding = grouped || Boolean(oneBuilding);
  const row = (resource: Resource, firstInGroup = false) => {
    const isRoom = resource.category === 'meeting_space';
    const where = [...(inBuilding ? [] : [resource.location.building?.name]), resource.location.floor?.name, resource.location.section].filter(Boolean).join(' · ');
    const names = resource.features.map((one) => one.name);
    return (
      <li key={resource._id} className="res-row" data-first={firstInGroup || undefined}>
        <span className="res-row__name">
          <KindTile kind={resource.category} />
          <span className="res-row__titles">
            <FlowLink variant="link" href={`/u/${slot}/resources/${resource._id}`}>
              {resource.name}
            </FlowLink>
            <span className="res-row__type">{resource.type || resourcesMessages.kindWord[resource.category]}</span>
            <span className="res-row__phone">{[where, isRoom && resource.capacity ? m.capacityLine(resource.capacity) : m.equipment].filter(Boolean).join(' · ')}</span>
          </span>
        </span>
        <span className="res-row__where">{where}</span>
        <span className="res-row__capacity">{isRoom && resource.capacity ? resource.capacity : '—'}</span>
        <span className="res-row__features">
          {names.length ? (
            <>
              {names.slice(0, 3).map((name) => (
                <Tag key={name}>{name}</Tag>
              ))}
              {names.length > 3 ? <Tag>{m.moreFeatures(names.length - 3)}</Tag> : null}
            </>
          ) : (
            <span className="res-quiet" aria-label={m.noFeatures}>
              —
            </span>
          )}
        </span>
        <span className="res-row__actions">
          <ConsoleMenu
            look="row"
            label={m.actions(resource.name)}
            heading={resource.name}
            items={[
              { id: 'open', label: m.menu.open, icon: 'external' },
              { id: 'edit', label: m.menu.edit, icon: 'pencil' },
              { id: 'delete', label: m.menu.delete, icon: 'trash' },
            ]}
            onAction={(id) => {
              if (id === 'delete') setDeleting(resource);
              else void navigate({ to: '/u/$slot/resources/$resourceId', params: { slot, resourceId: resource._id }, search: id === 'edit' ? { edit: true } : {} });
            }}
          />
        </span>
      </li>
    );
  };

  const list = grouped ? groups : flat;
  const groupItems = (groups.data?.pages ?? []).flatMap((page) => page.items);
  const flatItems = (flat.data?.pages ?? []).flatMap((page) => page.items);
  const shownBuildings = groupItems.length;
  const totalBuildings = grouped ? (groups.data?.pages.at(-1)?.meta.total ?? 0) : oneBuilding ? 1 : 0;
  const floorCounts = (counts.data?.byFloor ?? []).filter((one) => one.floorId !== 'null');
  const isEmpty = grouped ? !groupItems.length : !flatItems.length;
  const filtered = isFiltered(filter);
  const summary = !many ? null : filtered ? (counts.data ? (filter.others ? m.summaryOthers(counts.data.total) : m.summaryFiltered(counts.data.total, totalBuildings)) : null) : m.summaryAll(tree.resourceCount, tree.buildingCount, multi ? m.countries(tree.countries.length) : m.states(tree.countries.reduce((sum, one) => sum + one.states.filter((state) => state.state).length, 0)));
  const floors = building.data?.floors ?? [];

  return (
    <div className="res-tab">
      <TabBar
        intro={m.intro}
        more={{
          items: [
            { id: 'upload', label: m.upload, icon: 'upload' },
            { id: 'download', label: m.download, icon: 'download' },
          ],
          onAction: (id) => (id === 'upload' ? onUpload() : onDownload()),
        }}
        primary={{ label: m.add, onPress: onAddResource }}
      />
      {tip ? (
        <ConsoleBanner
          icon="calendar"
          title={m.tipTitle}
          action={
            <FlowButton variant="round" aria-label={m.hideTip} onPress={() => setTip(false)}>
              <FlowIcon name="close" />
            </FlowButton>
          }
        >
          {m.tip}
        </ConsoleBanner>
      ) : null}
      <div className="res-tools">
        <div className="res-tools__line">
          <span className="res-tools__search">
            <SearchField label={m.search} placeholder={m.searchPlaceholder} value={filter.q} onChange={(q) => set({ q })} />
          </span>
          <FlowChips label={m.kind} isLabelHidden value={filter.kind} onChange={(kind) => set({ kind })} layout="filter">
            {kinds.map((kind) => (
              <FlowChip key={kind} value={kind} badge={counts.data ? String(kindCount(kind, counts.data.byCategory)) : undefined}>
                {m.kinds[kind]}
              </FlowChip>
            ))}
          </FlowChips>
        </div>
        {many ? (
          <BuildingFilter tree={tree} places={filter.places} onChange={(places) => onFilter({ ...filter, places, floor: null, others: false })} />
        ) : (
          <FlowChips label={m.building} isLabelHidden value={filter.places.buildings[0] ?? 'all'} onChange={(id) => (id === 'all' ? onFilter({ ...filter, places: noPlaces, floor: null, others: false }) : showBuilding(id))} layout="filter">
            <FlowChip value="all" badge={String(tree.resourceCount)}>
              {m.allBuildings}
            </FlowChip>
            {buildingsOf(tree).map((one) => (
              <FlowChip key={one._id} value={one._id} badge={String(one.resourceCount)}>
                {one.name}
              </FlowChip>
            ))}
          </FlowChips>
        )}
        {filter.others ? (
          <span className="res-tags">
            <span className="res-chip">
              <span>{m.othersChip}</span>
              <button type="button" aria-label={m.othersClear} onClick={() => onFilter({ ...filter, others: false })}>
                <FlowIcon name="close" />
              </button>
            </span>
          </span>
        ) : null}
        {oneBuilding && floors.length ? (
          <div className="res-tools__floors">
            <FlowChips label={m.floor} isLabelHidden value={filter.floor ?? 'all'} onChange={(floor) => set({ floor: floor === 'all' ? null : floor })} layout="filter">
              <FlowChip value="all" badge={counts.data?.byFloor ? String(floorCounts.reduce((sum, one) => sum + one.count, 0)) : undefined}>
                {m.allFloors}
              </FlowChip>
              {floors.map((floor) => {
                const count = counts.data?.byFloor ? (floorCounts.find((one) => one.floorId === floor._id)?.count ?? 0) : undefined;
                return (
                  <FlowChip key={floor._id} value={floor._id} badge={count === undefined ? undefined : String(count)}>
                    {floor.name}
                  </FlowChip>
                );
              })}
            </FlowChips>
          </div>
        ) : null}
      </div>
      {summary ? (
        <p className="res-summary" role="status">
          {summary}
        </p>
      ) : null}
      {counts.isError ? <p className="ws-console-note">{m.countsFailed}</p> : null}
      {!list.data && list.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
          {resourcesMessages.failedLoad}
        </FlowNotice>
      ) : !list.data ? (
        <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
      ) : isEmpty && !filtered ? (
        <ConsolePlaceholder icon="door" align="center" title={m.noneYetTitle} action={<FlowButton variant="quiet" icon="plus" onPress={onAddResource}>{m.add}</FlowButton>}>
          {m.noneYet}
        </ConsolePlaceholder>
      ) : (
        <div className="res-table">
          <div className="res-table__head res-row" aria-hidden="true">
            <span>{m.columns.resource}</span>
            <span>{m.columns.where}</span>
            <span>{m.columns.capacity}</span>
            <span>{m.columns.features}</span>
            <span />
          </div>
          {isEmpty ? (
            <div className="res-table__none">
              <span>{search ? m.noMatch(search) : m.noneHere}</span>
              <FlowButton variant="quiet" size="small" onPress={() => onFilter(noFilter)}>
                {m.clearFilters}
              </FlowButton>
            </div>
          ) : grouped ? (
            groupItems.map((group) => {
              const others = group.building === null;
              const name = group.building?.name ?? m.others;
              const id = `res-rg-${group.building?._id ?? 'others'}`;
              const where = group.building ? [placeLine(group.building.location, multi), group.building.code].filter(Boolean).join(' · ') : m.othersWhere;
              return (
                <section key={group.building?._id ?? 'others'} className="res-group" aria-labelledby={id}>
                  <div className="res-group__head">
                    <KindTile kind={others ? 'equipment' : 'building'} />
                    <span className="res-group__titles">
                      <h3 id={id} className="res-group__name">
                        {name}
                      </h3>
                      <span className="res-quiet">{where}</span>
                    </span>
                    <span className="res-quiet res-group__count">{m.groupResults(group.total)}</span>
                  </div>
                  <ul className="res-table__rows" aria-label={name}>
                    {group.resources.map((resource, index) => row(resource, index === 0))}
                  </ul>
                  {group.total > group.resources.length ? (
                    <button type="button" className="res-group__all" onClick={() => (group.building ? showBuilding(group.building._id) : showOthers())}>
                      {m.showAllIn(group.total, name)}
                      <FlowIcon name="chevron-forward" />
                    </button>
                  ) : null}
                </section>
              );
            })
          ) : (
            <ul className="res-table__rows" aria-label={m.table}>
              {flatItems.map((resource) => row(resource))}
            </ul>
          )}
        </div>
      )}
      {list.isFetchNextPageError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void list.fetchNextPage()}>{resourcesMessages.tryAgain}</FlowButton>}>
          {m.moreFailed}
        </FlowNotice>
      ) : list.hasNextPage ? (
        <div className="res-more">
          <FlowButton variant="quiet" size="small" onPress={() => void list.fetchNextPage()} isPending={list.isFetchingNextPage} pendingLabel={resourcesMessages.loadingMore}>
            {grouped ? m.showMoreBuildings(Math.min(GROUPS_PAGE * 2, totalBuildings - shownBuildings)) : resourcesMessages.showMore}
          </FlowButton>
        </div>
      ) : null}
      {deleting ? <DeleteResourceDialog session={session} tenantId={tenantId} resource={deleting} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}
