import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Building, BuildingLocations, ResourceFeature } from '@yahel/api-client';
import { ConsolePage, ConsolePlaceholder, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { codeOf, failureOf } from './failures';
import { resourcesMessages } from './messages';
import { bookingAddressOf } from './naming';
import { KindTile, Tag } from './parts';
import { allBuildingsQuery, domainsQuery, featuresQuery, locationsQuery, useRefreshResources } from './queries';
import { CapacityField, CategoryChoice, createBodyOf, draftCalendarName, draftErrors, emptyDraft, FeatureToggles, NameFields, PlaceFields, TextFields } from './resource-form';
import type { DraftErrors, ResourceDraft } from './resource-form';
import './resources.css';

const m = resourcesMessages.create;
const p = resourcesMessages.preview;

export interface CreateResourcePageProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  /** The building to start in, as the list was filtered. */
  building?: string;
}

/** Add a resource: the form, with a live preview of how people see it in Calendar. */
export function CreateResourcePage({ session, tenantId, slot, crumbs, crumbsLabel, building }: CreateResourcePageProps) {
  const tree = useQuery(locationsQuery(session, tenantId));
  const buildings = useQuery(allBuildingsQuery(session, tenantId));
  const features = useQuery(featuresQuery(session, tenantId));
  const listHref = `/u/${slot}/resources`;
  const back = { href: listHref, label: resourcesMessages.back };
  const page = (children: ReactNode) => (
    <ConsolePage wide back={back} crumbs={[...crumbs, { label: m.title }]} crumbsLabel={crumbsLabel} title={m.title} lede={m.lede} ledeLook="prose">
      {children}
    </ConsolePage>
  );
  if (!tree.data || !buildings.data || !features.data) {
    const failed = tree.isError || buildings.isError || features.isError;
    return page(
      failed ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void Promise.all([tree.refetch(), buildings.refetch(), features.refetch()])}>{resourcesMessages.tryAgain}</FlowButton>}>
          {resourcesMessages.failedLoad}
        </FlowNotice>
      ) : (
        <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
      ),
    );
  }
  if (!buildings.data.items.length) {
    return page(
      <ConsolePlaceholder icon="building" title={m.noBuildings} action={<FlowLink variant="primary" icon="plus" href={`${listHref}?tab=buildings&open=building`}>{m.addBuilding}</FlowLink>}>
        {null}
      </ConsolePlaceholder>,
    );
  }
  const start = buildings.data.items.find((one) => one._id === building) ?? buildings.data.items[0]!;
  return page(<CreateForm session={session} tenantId={tenantId} slot={slot} tree={tree.data} buildings={buildings.data.items} features={features.data} start={start} />);
}

interface CreateFormProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
  tree: BuildingLocations;
  buildings: Building[];
  features: ResourceFeature[];
  start: Building;
}

function CreateForm({ session, tenantId, slot, tree, buildings, features, start }: CreateFormProps) {
  const navigate = useNavigate();
  const refresh = useRefreshResources(tenantId);
  const domains = useQuery(domainsQuery(session, tenantId));
  const [draft, setDraft] = useState<ResourceDraft>(() => emptyDraft(start));
  const [errors, setErrors] = useState<DraftErrors>({});
  const building = buildings.find((one) => one._id === draft.building) ?? null;
  const create = useMutation({
    mutationFn: () => session.admin.tenants.resources.create(createBodyOf(draft)),
    onSuccess: async (made) => {
      notify(m.done(made.name));
      await refresh();
      void navigate({ to: '/u/$slot/resources/$resourceId', params: { slot, resourceId: made._id }, search: { fresh: true } });
    },
    onError: (error) => {
      const code = codeOf(error);
      if (code === 'RESOURCE_NAME_TAKEN' || code === 'DUPLICATE_RECORD') setErrors({ name: m.nameTaken(building?.name ?? '', draft.name.trim()) });
      else if (code === 'RESOURCE_CAPACITY_REQUIRED') setErrors({ capacity: m.capacityMissing });
      else if (code === 'FLOOR_NOT_FOUND') setErrors({ floor: m.floorGone });
    },
  });
  const change = (patch: Partial<ResourceDraft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    setErrors((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !(key in patch) && !(key === 'floor' && 'building' in patch))));
    create.reset();
  };
  const submit = () => {
    if (create.isPending) return;
    const found = draftErrors(draft, building);
    setErrors(found);
    if (!Object.keys(found).length) create.mutate();
  };
  const fieldError = ['RESOURCE_NAME_TAKEN', 'DUPLICATE_RECORD', 'RESOURCE_CAPACITY_REQUIRED', 'FLOOR_NOT_FOUND'].includes(codeOf(create.error) ?? '');
  const primary = domains.data?.find((one) => one.isPrimary)?.domain ?? null;
  const floor = building?.floors.find((one) => one._id === draft.floor) ?? null;
  const chosen = features.filter((one) => draft.features.includes(one._id));
  const address = bookingAddressOf(draft.name, building?.code ?? null, primary);
  const busy = create.isPending;
  const sections = [
    {
      id: 'what',
      title: m.whatItIs,
      body: (
        <>
          <CategoryChoice draft={draft} onChange={change} isDisabled={busy} />
          <NameFields draft={draft} onChange={change} errors={errors} isDisabled={busy} />
        </>
      ),
    },
    { id: 'where', title: m.whereItIs, body: <PlaceFields draft={draft} onChange={change} errors={errors} tree={tree} buildings={buildings} isDisabled={busy} /> },
    {
      id: 'offers',
      title: m.whatItOffers,
      body: (
        <>
          <CapacityField draft={draft} onChange={change} errors={errors} isDisabled={busy} />
          <div className="res-chipfield">
            <span className="res-field-label">
              {m.features} <span className="res-field-note">· {resourcesMessages.optional}</span>
            </span>
            <FeatureToggles features={features} chosen={draft.features} onChange={(next) => change({ features: next })} isDisabled={busy} />
          </div>
        </>
      ),
    },
    { id: 'see', title: m.whatPeopleSee, body: <TextFields draft={draft} onChange={change} isDisabled={busy} /> },
  ];
  return (
    <>
      <div className="res-create">
        <form
          className="res-create__form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          {sections.map((section) => (
            <section key={section.id} className="res-create__section" aria-labelledby={`res-create-${section.id}`}>
              <h2 id={`res-create-${section.id}`} className="res-create__heading">
                {section.title}
              </h2>
              {section.body}
            </section>
          ))}
        </form>
        <aside className="res-preview" aria-label={p.label}>
          <span className="res-preview__title">{p.title}</span>
          <div className="res-preview__card">
            <div className="res-preview__head">
              <KindTile kind={draft.category} />
              <span className="res-preview__names">
                <span className="res-preview__name">{draft.name.trim() || p.placeholderName}</span>
                <span className="res-preview__where">{building ? [building.name, floor?.name, draft.section.trim()].filter(Boolean).join(' · ') : p.pickBuilding}</span>
              </span>
            </div>
            <div className="res-preview__tags">
              <Tag>{draft.category === 'meeting_space' ? p.capacity(Number.parseInt(draft.capacity, 10) || null) : draft.type.trim() || resourcesMessages.kindWord.equipment}</Tag>
              {chosen.map((one) => (
                <Tag key={one._id}>{one.name}</Tag>
              ))}
            </div>
            <span className="res-preview__description">{draft.description.trim() || p.placeholderDescription}</span>
          </div>
          <div className="res-booking-line">
            <span className="res-booking-line__label">{p.calendarName}</span>
            <span className="res-booking-line__value">{draftCalendarName(draft, building)}</span>
          </div>
          <div className="res-booking-line">
            <span className="res-booking-line__label">{p.address}</span>
            <span className="res-booking-line__value" data-sensitive>
              {address ?? p.noDomain}
            </span>
          </div>
          <span className="res-quiet">{p.explain}</span>
        </aside>
      </div>
      {create.isError && !fieldError ? <FlowNotice tone="danger">{failureOf(create.error)}</FlowNotice> : null}
      {Object.keys(errors).length > 1 ? <p className="res-form-problem" role="alert">{m.fixFields}</p> : null}
      <div className="res-create__foot">
        <FlowLink variant="quiet" href={`/u/${slot}/resources`}>
          {resourcesMessages.cancel}
        </FlowLink>
        <FlowButton variant="primary" onPress={submit} isPending={busy} pendingLabel={m.pending}>
          {m.submit}
        </FlowButton>
      </div>
    </>
  );
}
