import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Building, ResourceFeature } from '@yahel/api-client';
import { ConsolePage, ConsolePanel, ConsoleTabs, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb, FlowIconName } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { BuildingDialog } from './building-dialog';
import type { BuildingDialogMode } from './building-dialog';
import { BuildingsTab } from './buildings-tab';
import { FeatureDialog, FeaturesTab } from './features-tab';
import { failureOf } from './failures';
import { filterOf, searchOf } from './filters';
import type { RoomsFilter, RoomsSearch } from './filters';
import { InsightsTab } from './insights-tab';
import { resourcesMessages } from './messages';
import type { SectionId } from './messages';
import { featuresQuery, locationsQuery } from './queries';
import { buildingsFile, resourcesFile, saveFile } from './resource-file';
import { RoomSettingsTab } from './room-settings-tab';
import { RoomsTab } from './rooms-tab';
import { UploadDialog } from './upload-dialog';
import './resources.css';

const m = resourcesMessages;

export const sectionIds = ['rooms', 'buildings', 'features', 'insights', 'settings'] as const satisfies readonly SectionId[];

/** What opens on arrival, so another page can lead straight to it: `?tab=buildings&open=building`. */
export const openables = ['building', 'upload-resources', 'upload-buildings', 'feature'] as const;
export type Openable = (typeof openables)[number];

export interface ResourcesSearch extends RoomsSearch {
  tab?: Exclude<SectionId, 'rooms'>;
  open?: Openable;
}

export interface ResourcesPageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  search: ResourcesSearch;
  onSearch: (next: ResourcesSearch) => void;
}

type Open =
  | { kind: 'building'; mode: BuildingDialogMode; building: Building | null }
  | { kind: 'upload'; what: 'resources' | 'buildings' }
  | { kind: 'feature'; feature: ResourceFeature | null }
  | { kind: 'sections' }
  | { kind: 'add' };

const openOf = (open: Openable | undefined): Open | null =>
  open === 'building' ? { kind: 'building', mode: 'add', building: null } : open === 'feature' ? { kind: 'feature', feature: null } : open ? { kind: 'upload', what: open === 'upload-buildings' ? 'buildings' : 'resources' } : null;

/** Directory › Buildings and resources: one page with five sections, as tabs on a wide screen and a switcher on a phone. */
export function ResourcesPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: ResourcesPageProps) {
  const navigate = useNavigate();
  const tree = useQuery(locationsQuery(session, tenantId));
  const features = useQuery(featuresQuery(session, tenantId));
  const [open, setOpen] = useState<Open | null>(() => openOf(search.open));
  const tab: SectionId = search.tab ?? 'rooms';
  const filter = filterOf(search);
  const close = () => {
    setOpen(null);
    if (search.open) onSearch({ ...search, open: undefined });
  };
  const go = (next: SectionId, patch: Partial<ResourcesSearch> = {}) => onSearch({ ...(next === 'rooms' ? search : {}), ...patch, tab: next === 'rooms' ? undefined : next, open: undefined });
  const setFilter = (next: RoomsFilter) => onSearch({ ...searchOf(next), tab: undefined });
  const showResources = (buildingId: string) => onSearch({ b: buildingId });
  const addResource = () => {
    if (tree.data && !tree.data.buildingCount) return setOpen({ kind: 'building', mode: 'add', building: null });
    void navigate({ to: '/u/$slot/resources/create', params: { slot }, search: { b: filter.places.buildings.length === 1 ? filter.places.buildings[0] : undefined } });
  };
  const download = async (what: 'resources' | 'buildings') => {
    const name = `${what}.csv`;
    try {
      if (what === 'resources') {
        const rows = await session.admin.tenants.resources.export();
        saveFile(name, resourcesFile(rows));
        notify(m.rooms.downloaded(name, rows.length), 'info');
      } else {
        const rows = await session.admin.tenants.buildings.export();
        saveFile(name, buildingsFile(rows));
        notify(m.buildings.downloaded(name, rows.length), 'info');
      }
    } catch (error) {
      notify(failureOf(error), 'danger');
    }
  };
  const counts: Partial<Record<SectionId, number>> = tree.data ? { rooms: tree.data.resourceCount, buildings: tree.data.buildingCount, ...(features.data ? { features: features.data.length } : {}) } : {};

  const content = (id: SectionId) => {
    if (!tree.data) {
      return tree.isError ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void tree.refetch()}>{m.tryAgain}</FlowButton>}>
          {m.failedLoad}
        </FlowNotice>
      ) : (
        <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
      );
    }
    switch (id) {
      case 'rooms':
        return (
          <RoomsTab
            session={session}
            tenantId={tenantId}
            slot={slot}
            tree={tree.data}
            filter={filter}
            onFilter={setFilter}
            onAddBuilding={() => {
              go('buildings');
              setOpen({ kind: 'building', mode: 'add', building: null });
            }}
            onAddResource={addResource}
            onUpload={() => setOpen({ kind: 'upload', what: 'resources' })}
            onDownload={() => void download('resources')}
          />
        );
      case 'buildings':
        return (
          <BuildingsTab
            session={session}
            tenantId={tenantId}
            tree={tree.data}
            onAdd={() => setOpen({ kind: 'building', mode: 'add', building: null })}
            onEdit={(building, mode) => setOpen({ kind: 'building', mode, building })}
            onUpload={() => setOpen({ kind: 'upload', what: 'buildings' })}
            onDownload={() => void download('buildings')}
            onShowResources={showResources}
          />
        );
      case 'features':
        return <FeaturesTab session={session} tenantId={tenantId} onAdd={() => setOpen({ kind: 'feature', feature: null })} onEdit={(feature) => setOpen({ kind: 'feature', feature })} />;
      case 'insights':
        return <InsightsTab />;
      default:
        return <RoomSettingsTab session={session} tenantId={tenantId} organisation={organisation} />;
    }
  };

  const sectionCount = (id: SectionId) => (counts[id] === undefined ? undefined : String(counts[id]));
  const addOptions: { id: string; icon: FlowIconName; label: string; detail: string; onPress: () => void }[] = [
    { id: 'resource', icon: 'door', label: m.add.resource, detail: tree.data?.buildingCount ? m.add.resourceDetail : m.add.resourceNeedsBuilding, onPress: addResource },
    {
      id: 'building',
      icon: 'building',
      label: m.add.building,
      detail: m.add.buildingDetail,
      onPress: () => {
        go('buildings');
        setOpen({ kind: 'building', mode: 'add', building: null });
      },
    },
    {
      id: 'feature',
      icon: 'tag',
      label: m.add.feature,
      detail: m.add.featureDetail,
      onPress: () => {
        go('features');
        setOpen({ kind: 'feature', feature: null });
      },
    },
  ];

  return (
    <ConsolePage wide crumbs={crumbs} crumbsLabel={crumbsLabel} title={m.title} lede={tree.data ? m.lede(tree.data.resourceCount, tree.data.buildingCount) : undefined}>
      <div className="res-page">
        <div className="res-switcher">
          <span id="res-switcher-label" className="ws-console-hidden">
            {m.sections.switcher}
          </span>
          <button type="button" className="res-switcher__button" aria-haspopup="dialog" aria-expanded={open?.kind === 'sections'} aria-labelledby="res-switcher-label res-switcher-value" onClick={() => setOpen({ kind: 'sections' })}>
            <span id="res-switcher-value" className="res-switcher__value">
              <span className="res-switcher__name">{m.sections[tab].label}</span>
              {sectionCount(tab) ? <span className="res-count-pill">{sectionCount(tab)}</span> : null}
            </span>
            <span className="res-switcher__more" aria-hidden="true">
              {m.sections.open}
            </span>
            <FlowIcon name="chevron-down" />
          </button>
        </div>
        <ConsoleTabs label={m.sections.label} selected={tab} onChange={(id) => go(id as SectionId)} tabs={sectionIds.map((id) => ({ id, label: m.sections[id].label, count: sectionCount(id), content: content(id) }))} />
        {tab !== 'settings' ? (
          <button type="button" className="res-fab" aria-label={m.add.button} aria-haspopup="dialog" aria-expanded={open?.kind === 'add'} onClick={() => setOpen({ kind: 'add' })}>
            <FlowIcon name="plus" />
          </button>
        ) : null}
      </div>

      <ConsolePanel isOpen={open?.kind === 'sections'} onOpenChange={(isOpen) => (isOpen ? undefined : setOpen(null))} title={m.title} closeLabel={m.close}>
        <nav aria-label={m.sections.open} className="res-sheet">
          {sectionIds.map((id) => (
            <button
              key={id}
              type="button"
              className="res-sheet__option"
              aria-current={id === tab ? 'true' : undefined}
              onClick={() => {
                setOpen(null);
                go(id);
              }}
            >
              <span className="res-sheet__text">
                <span className="res-sheet__name">{m.sections[id].label}</span>
                <span className="res-quiet">{m.sections[id].detail}</span>
              </span>
              {sectionCount(id) ? <span className="res-count-pill">{sectionCount(id)}</span> : null}
              <span className="res-sheet__tick" aria-hidden="true">
                <FlowIcon name="check" />
              </span>
            </button>
          ))}
        </nav>
      </ConsolePanel>
      <ConsolePanel isOpen={open?.kind === 'add'} onOpenChange={(isOpen) => (isOpen ? undefined : setOpen(null))} title={m.add.title} closeLabel={m.close}>
        <div className="res-sheet">
          {addOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className="res-sheet__option"
              onClick={() => {
                setOpen(null);
                option.onPress();
              }}
            >
              <span className="res-sheet__icon" aria-hidden="true">
                <FlowIcon name={option.icon} />
              </span>
              <span className="res-sheet__text">
                <span className="res-sheet__name">{option.label}</span>
                <span className="res-quiet">{option.detail}</span>
              </span>
              <FlowIcon name="chevron-forward" />
            </button>
          ))}
          <span className="res-sheet__section">{m.add.many}</span>
          <span className="res-sheet__buttons">
            <FlowButton
              variant="quiet"
              size="small"
              icon="upload"
              onPress={() => {
                go('rooms');
                setOpen({ kind: 'upload', what: 'resources' });
              }}
            >
              {m.add.uploadResources}
            </FlowButton>
            <FlowButton
              variant="quiet"
              size="small"
              icon="upload"
              onPress={() => {
                go('buildings');
                setOpen({ kind: 'upload', what: 'buildings' });
              }}
            >
              {m.add.uploadBuildings}
            </FlowButton>
          </span>
        </div>
      </ConsolePanel>

      {open?.kind === 'building' ? (
        <BuildingDialog
          session={session}
          tenantId={tenantId}
          mode={open.mode}
          building={open.building}
          isFirst={tree.data?.buildingCount === 0}
          onClose={close}
          onAdded={() => {
            if (tree.data?.buildingCount === 0) go('rooms');
          }}
        />
      ) : null}
      {open?.kind === 'upload' ? <UploadDialog session={session} tenantId={tenantId} kind={open.what} onClose={close} /> : null}
      {open?.kind === 'feature' ? <FeatureDialog session={session} tenantId={tenantId} feature={open.feature} onClose={close} /> : null}
    </ConsolePage>
  );
}
