import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Building, BuildingLocations } from '@yahel/api-client';
import { ConsoleBanner, ConsoleMenu, ConsolePlaceholder, FlowButton, FlowIcon, FlowNotice, SearchField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { useDebouncedValue } from './use-debounced-value';
import { CantDeleteBuildingDialog, DeleteBuildingDialog } from './building-delete-dialogs';
import type { BuildingDialogMode } from './building-dialog';
import { resourcesMessages } from './messages';
import { floorCode } from './naming';
import { KindTile, TabBar } from './parts';
import { isMultiCountry, placeLine, regionsOf, timeZoneLabel } from './places';
import { allBuildingsQuery, buildingSearchQuery } from './queries';

const m = resourcesMessages.buildings;

interface BuildingsTabProps {
  session: AdminSession;
  tenantId: string;
  tree: BuildingLocations;
  onAdd: () => void;
  onEdit: (building: Building, mode: BuildingDialogMode) => void;
  onUpload: () => void;
  onDownload: () => void;
  onShowResources: (buildingId: string) => void;
}

type Open = { kind: 'delete'; building: Building } | { kind: 'blocked'; building: Building; resources: number };

/** The Buildings tab: every building with its location, floors, time zone and resources; grouped by country and state when there are more than six. */
export function BuildingsTab({ session, tenantId, tree, onAdd, onEdit, onUpload, onDownload, onShowResources }: BuildingsTabProps) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Open | null>(null);
  const search = useDebouncedValue(q.trim(), 300);
  const all = useQuery(allBuildingsQuery(session, tenantId));
  const found = useInfiniteQuery({ ...buildingSearchQuery(session, tenantId, { search }), enabled: Boolean(search), placeholderData: keepPreviousData });
  const many = tree.buildingCount > 6;
  const multi = isMultiCountry(tree);
  const searching = Boolean(search);
  const buildings = searching ? (found.data?.pages ?? []).flatMap((page) => page.items) : (all.data?.items ?? []);
  const missing = (all.data?.items ?? []).filter((one) => !one.location);
  const missingCount = all.data?.missingAddressCount ?? missing.length;
  const askDelete = (building: Building) => setOpen(building.resourceCount ? { kind: 'blocked', building, resources: building.resourceCount } : { kind: 'delete', building });

  const row = (building: Building, inGroup: boolean) => {
    const place = placeLine(building.location, multi && !inGroup);
    const zone = building.timeZoneLabel ?? (building.timeZone ? timeZoneLabel(building.timeZone) : null);
    return (
      <li key={building._id} className="res-brow">
        <span className="res-brow__name">
          <KindTile kind="building" />
          <span className="res-brow__titles">
            <span className="res-brow__title">{building.name}</span>
            <span className="res-brow__code">{building.code}</span>
            <span className="res-brow__phone">{[(inGroup ? building.location?.city : place) ?? m.noAddress, m.resources(building.resourceCount)].join(' · ')}</span>
          </span>
        </span>
        <span className="res-brow__location">
          {building.location ? (
            <>
              <span>{inGroup ? building.location.city : place}</span>
              {building.location.street ? <span className="res-quiet">{[building.location.street, building.location.area].filter(Boolean).join(', ')}</span> : null}
            </>
          ) : (
            <button type="button" className="res-noaddress" onClick={() => onEdit(building, 'address')}>
              <FlowIcon name="warning" />
              {m.addAddress}
              <span className="ws-console-hidden">, {building.name}</span>
            </button>
          )}
        </span>
        <span className="res-brow__floors">
          {building.floors.map((floor) => (
            <span key={floor._id} className="res-tag" data-tone="floor" title={floor.name}>
              <span aria-hidden="true">{floorCode(floor.name)}</span>
              <span className="ws-console-hidden">{floor.name}</span>
            </span>
          ))}
        </span>
        <span className="res-brow__zone">{zone ?? '—'}</span>
        <span className="res-brow__count">
          <button type="button" className="res-count" aria-label={m.showResources(building.resourceCount, building.name)} onClick={() => onShowResources(building._id)}>
            {building.resourceCount}
          </button>
        </span>
        <span className="res-brow__actions">
          <ConsoleMenu
            look="row"
            label={m.actions(building.name)}
            heading={building.name}
            items={[
              { id: 'show', label: m.menu.show, icon: 'door' },
              { id: 'edit', label: m.menu.edit, icon: 'pencil' },
              { id: 'address', label: m.menu.address, icon: 'pin' },
              { id: 'delete', label: m.menu.delete, icon: 'trash' },
            ]}
            onAction={(id) => {
              if (id === 'show') onShowResources(building._id);
              else if (id === 'edit') onEdit(building, 'edit');
              else if (id === 'address') onEdit(building, 'address');
              else askDelete(building);
            }}
          />
        </span>
      </li>
    );
  };

  const byId = new Map((all.data?.items ?? []).map((one) => [one._id, one]));
  let lastCountry: string | null = null;
  const loading = searching ? !found.data && found.isPending : !all.data;
  const failed = searching ? found.isError && !found.data : all.isError && !all.data;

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
        primary={{ label: m.add, onPress: onAdd }}
      />
      {missingCount > 0 ? (
        <ConsoleBanner
          tone="warning"
          icon="warning"
          title={missingCount === 1 && missing[0] ? m.missingOne(missing[0].name) : m.missingMany(missingCount)}
          action={
            missing[0] ? (
              <FlowButton variant="quiet" size="small" icon="pin" onPress={() => onEdit(missing[0]!, 'address')}>
                {m.addAddress}
              </FlowButton>
            ) : undefined
          }
        >
          {m.missingBody(missingCount)}
        </ConsoleBanner>
      ) : null}
      {many ? <SearchField label={m.search} placeholder={m.searchPlaceholder} value={q} onChange={setQ} /> : null}
      {failed ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void (searching ? found.refetch() : all.refetch())}>{resourcesMessages.tryAgain}</FlowButton>}>
          {resourcesMessages.failedLoad}
        </FlowNotice>
      ) : loading ? (
        <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
      ) : !buildings.length ? (
        searching ? (
          <div className="res-table res-table__none">
            <span>{m.noMatch(search)}</span>
          </div>
        ) : (
          <ConsolePlaceholder icon="building" align="center" title={m.noneYetTitle}>
            {m.noneYet}
          </ConsolePlaceholder>
        )
      ) : (
        <div className="res-table">
          <div className="res-table__head res-brow" aria-hidden="true">
            <span>{m.columns.building}</span>
            <span>{m.columns.location}</span>
            <span>{m.columns.floors}</span>
            <span>{m.columns.timeZone}</span>
            <span>{m.columns.resources}</span>
            <span />
          </div>
          {many && !searching ? (
            regionsOf(tree).map((region) => {
              const rows = region.buildings.map((one) => byId.get(one._id)).filter((one): one is Building => Boolean(one));
              if (!rows.length) return null;
              const countryHead = multi && region.country && region.country !== lastCountry ? region.countryName : null;
              if (region.country) lastCountry = region.country;
              const id = `res-bg-${region.key}`;
              return (
                <section key={region.key} className="res-group" aria-labelledby={id}>
                  {countryHead ? <div className="res-group__country">{countryHead}</div> : null}
                  <div className="res-group__head">
                    <KindTile kind="place" />
                    <span className="res-group__titles">
                      <h3 id={id} className="res-group__name">
                        {region.stateName ?? region.countryName ?? m.noAddress}
                      </h3>
                      <span className="res-quiet">{m.groupLine(rows.length, region.resourceCount)}</span>
                    </span>
                  </div>
                  <ul className="res-table__rows" aria-label={region.stateName ?? region.countryName ?? m.noAddress}>
                    {rows.map((one) => row(one, Boolean(region.state)))}
                  </ul>
                </section>
              );
            })
          ) : (
            <ul className="res-table__rows" aria-label={m.table}>
              {buildings.map((one) => row(one, false))}
            </ul>
          )}
        </div>
      )}
      {searching && found.hasNextPage ? (
        <div className="res-more">
          <FlowButton variant="quiet" onPress={() => void found.fetchNextPage()} isPending={found.isFetchingNextPage} pendingLabel={resourcesMessages.loadingMore}>
            {resourcesMessages.showMore}
          </FlowButton>
        </div>
      ) : null}
      {open?.kind === 'delete' ? (
        <DeleteBuildingDialog session={session} tenantId={tenantId} building={open.building} onClose={() => setOpen(null)} onBlocked={(resources) => setOpen({ kind: 'blocked', building: open.building, resources })} />
      ) : null}
      {open?.kind === 'blocked' ? (
        <CantDeleteBuildingDialog
          building={open.building}
          resources={open.resources}
          onClose={() => setOpen(null)}
          onShow={() => {
            setOpen(null);
            onShowResources(open.building._id);
          }}
        />
      ) : null}
    </div>
  );
}
