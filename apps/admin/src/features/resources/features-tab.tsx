import { useMutation, useQuery } from '@tanstack/react-query';
import type { ResourceFeature, ResourceFeatureType } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsoleDialog, ConsoleMenu, ConsolePager, ConsolePlaceholder, FlowButton, FlowChip, FlowChips, FlowNotice, FlowTextField, SearchField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { codeOf, failureOf } from './failures';
import { resourcesMessages } from './messages';
import { LIMITS } from './naming';
import { FEATURE_CHIPS_UP_TO } from './resource-form';
import { closeUnless, KindTile, TabBar } from './parts';
import { featuresQuery, useRefreshResources } from './queries';

const m = resourcesMessages.features;
const types: readonly ResourceFeatureType[] = ['video_conferencing', 'telephony', 'other'];
const t = m.tools;
const PAGE = 10;

export type FeatureSort = 'name' | 'most' | 'least';
export type FeatureFilter = ResourceFeatureType | 'all' | 'unused';
const sorts: readonly FeatureSort[] = ['name', 'most', 'least'];
const filters: readonly FeatureFilter[] = ['all', ...types, 'unused'];

const inFilter = (feature: ResourceFeature, filter: FeatureFilter) => (filter === 'all' ? true : filter === 'unused' ? feature.usedBy === 0 : feature.type === filter);

/**
 * The Features tab's list as it is shown: searched by name or type, filtered by a type or "Not used", sorted A to Z or
 * by use (ties A to Z), one page of ten. Done in the browser over the whole list, which the tab already loads.
 */
export function featuresShown(features: readonly ResourceFeature[], search: string, filter: FeatureFilter, sort: FeatureSort) {
  const q = search.trim().toLowerCase();
  const found = features.filter((one) => inFilter(one, filter) && (!q || one.name.toLowerCase().includes(q) || resourcesMessages.featureType[one.type].toLowerCase().includes(q)));
  const byName = (a: ResourceFeature, b: ResourceFeature) => a.name.localeCompare(b.name);
  return found.sort(sort === 'name' ? byName : (a, b) => (sort === 'most' ? b.usedBy - a.usedBy : a.usedBy - b.usedBy) || byName(a, b));
}

/** How many features each filter chip holds, counted over every feature whatever the search. */
export const filterCounts = (features: readonly ResourceFeature[]) => Object.fromEntries(filters.map((filter) => [filter, features.filter((one) => inFilter(one, filter)).length])) as Record<FeatureFilter, number>;

interface FeaturesTabProps {
  session: AdminSession;
  tenantId: string;
  onAdd: () => void;
  onEdit: (feature: ResourceFeature) => void;
}

/** The Features tab: the organisation's one list of what rooms have, each with how many resources use it. */
export function FeaturesTab({ session, tenantId, onAdd, onEdit }: FeaturesTabProps) {
  const features = useQuery(featuresQuery(session, tenantId));
  const [deleting, setDeleting] = useState<ResourceFeature | null>(null);
  return (
    <div className="res-tab">
      <TabBar intro={m.intro} primary={{ label: m.add, onPress: onAdd }} />
      {!features.data ? (
        features.isError ? (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void features.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
            {resourcesMessages.failedLoad}
          </FlowNotice>
        ) : (
          <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton console__placeholder" />
        )
      ) : !features.data.items.length ? (
        <ConsolePlaceholder icon="tag" align="center" title={m.noneYetTitle}>
          {m.noneYet}
        </ConsolePlaceholder>
      ) : (
        <FeatureList features={features.data.items} onEdit={onEdit} onDelete={setDeleting} />
      )}
      {deleting ? <DeleteFeatureDialog session={session} tenantId={tenantId} feature={deleting} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}

/** The table, with a search, a sort, type filters and pages once the list is long. */
function FeatureList({ features, onEdit, onDelete }: { features: ResourceFeature[]; onEdit: (feature: ResourceFeature) => void; onDelete: (feature: ResourceFeature) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FeatureFilter>('all');
  const [sort, setSort] = useState<FeatureSort>('name');
  const [page, setPage] = useState(1);
  const long = features.length > FEATURE_CHIPS_UP_TO;
  const all = long ? featuresShown(features, search, filter, sort) : features;
  // A deletion can empty the last page: show the last one there is.
  const current = Math.min(page, Math.max(1, Math.ceil(all.length / PAGE)));
  const shown = long ? all.slice((current - 1) * PAGE, current * PAGE) : all;
  const counts = filterCounts(features);
  const fresh = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };
  return (
    <>
      {long ? (
        <div className="res-tools res-ftools">
          <div className="res-tools__line">
            <span className="res-tools__search">
              <SearchField label={t.search} placeholder={t.search} value={search} onChange={fresh(setSearch)} />
            </span>
            <span className="res-fsort">
              <span className="res-fsort__label" aria-hidden="true">
                {t.sort}
              </span>
              <FlowChips label={t.sort} isLabelHidden value={sort} onChange={fresh(setSort)} layout="segmented">
                {sorts.map((one) => (
                  <FlowChip key={one} value={one}>
                    {t.sorts[one]}
                  </FlowChip>
                ))}
              </FlowChips>
            </span>
          </div>
          <div className="res-fchips">
            <FlowChips label={t.filter} isLabelHidden value={filter} onChange={fresh(setFilter)} layout="filter">
              {filters.map((one) => (
                <FlowChip key={one} value={one} badge={String(counts[one])}>
                  {one === 'all' ? t.all : one === 'unused' ? t.unused : resourcesMessages.featureType[one]}
                </FlowChip>
              ))}
            </FlowChips>
          </div>
        </div>
      ) : null}
      {!all.length ? (
        <div className="res-table">
          <div className="res-table__none">
            <span>{search.trim() ? t.noMatch(search.trim()) : t.noneHere}</span>
            <FlowButton
              variant="quiet"
              size="small"
              onPress={() => {
                setSearch('');
                setFilter('all');
                setPage(1);
              }}
            >
              {t.clear}
            </FlowButton>
          </div>
        </div>
      ) : (
        <div className="res-table">
          <div className="res-table__head res-frow" aria-hidden="true">
            <span>{m.columns.feature}</span>
            <span>{m.columns.type}</span>
            <span>{m.columns.usedBy}</span>
            <span />
          </div>
          <ul className="res-table__rows" aria-label={m.table}>
            {shown.map((feature) => (
              <li key={feature._id} className="res-frow">
                <span className="res-frow__name">
                  <KindTile kind="feature" />
                  <span className="res-brow__titles">
                    <span className="res-brow__title">{feature.name}</span>
                    <span className="res-brow__phone">{`${resourcesMessages.featureType[feature.type]} · ${m.usedBy(feature.usedBy)}`}</span>
                  </span>
                </span>
                <span className="res-frow__cell">{resourcesMessages.featureType[feature.type]}</span>
                <span className="res-frow__cell">{m.usedBy(feature.usedBy)}</span>
                <span className="res-brow__actions">
                  <ConsoleMenu
                    look="row"
                    label={m.actions(feature.name)}
                    items={[
                      { id: 'edit', label: m.menu.edit, icon: 'pencil' },
                      { id: 'delete', label: m.menu.delete, icon: 'trash', tone: 'danger' },
                    ]}
                    onAction={(id) => (id === 'edit' ? onEdit(feature) : onDelete(feature))}
                  />
                </span>
              </li>
            ))}
          </ul>
          {long ? <ConsolePager page={current} pageSize={PAGE} total={all.length} onPage={setPage} label={t.pages} rangeLabel={t.range} previousLabel={t.previous} nextLabel={t.next} previousName={t.previousPage} nextName={t.nextPage} /> : null}
        </div>
      )}
    </>
  );
}

/** Adding a feature, or renaming one and changing its type. */
export function FeatureDialog({ session, tenantId, feature, onClose }: { session: AdminSession; tenantId: string; feature: ResourceFeature | null; onClose: () => void }) {
  const d = m.dialog;
  const refresh = useRefreshResources(tenantId);
  const [name, setName] = useState(feature?.name ?? '');
  const [type, setType] = useState<ResourceFeatureType>(feature?.type ?? 'other');
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => (feature ? session.admin.tenants.resourceFeatures.update(feature._id, { name: name.trim(), type }) : session.admin.tenants.resourceFeatures.create({ name: name.trim(), type })),
    onSuccess: async (saved) => {
      notify(feature ? d.saved : d.added(saved.name));
      onClose();
      await refresh();
    },
    onError: (failure) => {
      if (codeOf(failure) === 'RESOURCE_FEATURE_NAME_TAKEN' || codeOf(failure) === 'DUPLICATE_RECORD') setError(d.nameTaken(name.trim()));
    },
  });
  const submit = () => {
    if (save.isPending) return;
    if (!name.trim()) return setError(d.nameMissing);
    save.mutate();
  };
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      role="dialog"
      size="md"
      onOpenChange={closeUnless(save.isPending, onClose)}
      icon="tag"
      title={feature ? d.editTitle : d.addTitle}
      lede={d.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={save.isPending} pendingLabel={resourcesMessages.saving}>
            {feature ? resourcesMessages.save : d.addSubmit}
          </FlowButton>
        </>
      }
    >
      <form
        className="res-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FlowTextField
          label={d.name}
          placeholder={d.namePlaceholder}
          value={name}
          onChange={(next) => {
            setName(next.slice(0, LIMITS.featureName));
            setError(null);
            save.reset();
          }}
          maxLength={LIMITS.featureName}
          error={error ?? undefined}
          autoComplete="off"
          isDisabled={save.isPending}
        />
        <ChoiceGroup label={d.type} value={type} onChange={setType} isDisabled={save.isPending}>
          {types.map((one) => (
            <Choice key={one} value={one} detail={resourcesMessages.featureTypeDetail[one]}>
              {resourcesMessages.featureType[one]}
            </Choice>
          ))}
        </ChoiceGroup>
        {save.isError && !error ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
      </form>
    </ConsoleDialog>
  );
}

/** Deleting a feature, saying how many resources it comes off. */
function DeleteFeatureDialog({ session, tenantId, feature, onClose }: { session: AdminSession; tenantId: string; feature: ResourceFeature; onClose: () => void }) {
  const d = m.delete;
  const refresh = useRefreshResources(tenantId);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.resourceFeatures.remove(feature._id),
    onSuccess: async () => {
      notify(d.done(feature.name));
      onClose();
      await refresh();
    },
  });
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      onOpenChange={closeUnless(remove.isPending, onClose)}
      icon="trash"
      tone="danger"
      title={d.title(feature.name)}
      lede={d.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={resourcesMessages.saving}>
            {d.submit}
          </FlowButton>
        </>
      }
    >
      <p className="res-dialog-text">{feature.usedBy ? d.used(feature.usedBy) : d.unused}</p>
      {remove.isError ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}
