import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { BookingMaxDuration, ResourceBooker, ResourceDetails, ResourceFeature } from '@yahel/api-client';
import { BulkBar, BulkButton, Choice, ChoiceGroup, ConsoleCard, ConsoleDialog, ConsoleColumns, ConsolePage, ConsolePlaceholder, FlowButton, FlowChip, FlowChips, FlowIcon, FlowLink, FlowNotice, SelectBox, ToggleChip } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useId, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { accessOf, everyoneInside, groupBooker, groupIdsOf, inputsOf, outsideOf, withInside, withoutOutside, withoutRefused } from './bookers';
import type { BookingAccess } from './bookers';
import { bookersRefusalOf, failureOf, isGone } from './failures';
import type { BookersRefusal } from './failures';
import { resourcesMessages } from './messages';
import { KindTile, RefusedNotice, Tag } from './parts';
import { bookerGroupsQuery, domainsQuery, featuresQuery, resourceQuery, roomSettingsQuery, useRefreshResources } from './queries';
import { DeleteResourceDialog, EditResourceDialog, OutsideDialog } from './resource-dialogs';
import { FeaturesField } from './resource-form';
import './resources.css';

const m = resourcesMessages.page;

export interface ResourceSearch {
  /** Just added: tagged New. */
  fresh?: boolean;
  /** Opened from a row's Edit details. */
  edit?: boolean;
}

export interface ResourcePageProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  resourceId: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  search: ResourceSearch;
  onSearch: (next: ResourceSearch) => void;
}

/** A resource's page: its details, features, who can book it and for how long, outside bookers and booking details. */
export function ResourcePage(props: ResourcePageProps) {
  const { session, tenantId, slot, resourceId, crumbs, crumbsLabel } = props;
  const resource = useQuery(resourceQuery(session, tenantId, resourceId));
  const back = { href: `/u/${slot}/resources`, label: resourcesMessages.back };
  if (!resource.data) {
    const gone = isGone(resource.error);
    return (
      <ConsolePage back={back} crumbs={crumbs} crumbsLabel={crumbsLabel} title={gone ? m.gone : resourcesMessages.title}>
        {resource.isPending ? (
          <div role="status" aria-label={m.loading} className="ws-skeleton console__placeholder" />
        ) : gone ? (
          <ConsolePlaceholder icon="door" title={m.gone} action={<FlowLink href={back.href} variant="quiet">{m.toList}</FlowLink>}>
            {m.goneBody}
          </ConsolePlaceholder>
        ) : (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void resource.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
            {m.failed}
          </FlowNotice>
        )}
      </ConsolePage>
    );
  }
  return <ResourceLoaded {...props} resource={resource.data} back={back} />;
}

type Open = 'edit' | 'outside' | 'delete' | null;

function ResourceLoaded({ session, tenantId, organisation, slot, resource, crumbs, crumbsLabel, back, search, onSearch }: ResourcePageProps & { resource: ResourceDetails; back: { href: string; label: string } }) {
  const navigate = useNavigate();
  const domains = useQuery(domainsQuery(session, tenantId));
  const [open, setOpen] = useState<Open>(search.edit ? 'edit' : null);
  const calendarWhy = useId();
  const close = () => {
    if (open === 'edit' && search.edit) onSearch({ ...search, edit: undefined });
    setOpen(null);
  };
  const where = [resource.location.building?.name, resource.location.floor?.name, resource.location.section].filter(Boolean).join(' · ') || m.noPlace;
  const none = (value: string | null | undefined) => ({ value: value || m.none, empty: !value });

  return (
    <ConsolePage
      back={back}
      crumbs={[...crumbs, { label: resource.name }]}
      crumbsLabel={crumbsLabel}
      headCard
      leading={<KindTile kind={resource.category} size="large" />}
      title={resource.name}
      titleAction={search.fresh ? <Tag tone="new">{resourcesMessages.newTag}</Tag> : undefined}
      lede={
        <span className="res-head">
          <span className="res-head__where">{[resource.type || resourcesMessages.kindWord[resource.category], where].join(' · ')}</span>
          <span className="res-head__pills">
            <span className="res-pill" data-tone="info">
              {resource.capacity ? m.capacity(resource.capacity) : m.equipment}
            </span>
            <Tag>{typeof resource.upcomingBookings === 'number' ? m.upcoming(resource.upcomingBookings) : m.upcomingLater}</Tag>
          </span>
        </span>
      }
      wide
      headExtra={
        <div className="res-head__actions" role="toolbar" aria-label={m.actions}>
          <FlowButton variant="primary" size="small" icon="pencil" onPress={() => setOpen('edit')}>
            {m.editDetails}
          </FlowButton>
          <FlowButton variant="quiet" size="small" icon="external" isDisabled aria-describedby={calendarWhy}>
            {m.openCalendar}
          </FlowButton>
          <span id={calendarWhy} className="ws-console-hidden">
            {m.calendarLater}
          </span>
        </div>
      }
    >
      <div className="res-columns">
      <ConsoleColumns
        start={
          <>
            <ConsoleCard title={m.details}>
              <dl className="res-facts">
                {[
                  { label: m.facts.category, ...none(resourcesMessages.category[resource.category]) },
                  { label: m.facts.type, ...none(resource.type) },
                  { label: m.facts.building, ...none(resource.location.building?.name) },
                  { label: m.facts.floor, ...none([resource.location.floor?.name, resource.location.section].filter(Boolean).join(' · ')) },
                  { label: m.facts.capacity, ...none(resource.capacity ? (resource.category === 'equipment' ? m.count(resource.capacity) : m.people(resource.capacity)) : null) },
                  { label: m.facts.description, ...none(resource.description) },
                  { label: m.facts.note, ...none(resource.adminNote) },
                ].map((fact) => (
                  <div key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd data-empty={fact.empty || undefined}>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </ConsoleCard>
            <FeaturesCard session={session} tenantId={tenantId} slot={slot} resource={resource} />
            <WhoCard session={session} tenantId={tenantId} organisation={organisation} resource={resource} />
            <OutsideCard session={session} tenantId={tenantId} organisation={organisation} resource={resource} onAdd={() => setOpen('outside')} />
          </>
        }
        end={
          <>
            <BookingCard resource={resource} />
            <ConsoleCard title={m.usage}>
              {resource.usage ? (
                <p className="res-usage">
                  <span className="res-usage__value">{m.usageShare(resource.usage.bookedShare)}</span>
                  <span>{m.usageOf}</span>
                </p>
              ) : (
                <p className="res-quiet">{m.usageLater}</p>
              )}
            </ConsoleCard>
          </>
        }
      />
      </div>
      <section className="res-danger" aria-labelledby="res-danger-title">
        <span className="res-danger__text">
          <h2 id="res-danger-title" className="ws-console-section-title">
            {m.deleteTitle(resource.name)}
          </h2>
          <span className="res-quiet">{m.deleteAbout}</span>
        </span>
        <FlowButton variant="destructive" size="small" icon="trash" onPress={() => setOpen('delete')}>
          {m.deleteButton}
        </FlowButton>
      </section>
      {open === 'edit' ? <EditResourceDialog session={session} tenantId={tenantId} resource={resource} onClose={close} /> : null}
      {open === 'outside' ? (
        <OutsideDialog session={session} tenantId={tenantId} resource={resource} organisation={organisation} ownDomains={(domains.data ?? []).map((one) => one.domain)} onClose={close} />
      ) : null}
      {open === 'delete' ? (
        <DeleteResourceDialog session={session} tenantId={tenantId} resource={resource} upcoming={resource.upcomingBookings ?? null} onClose={close} onDeleted={() => void navigate({ to: '/u/$slot/resources', params: { slot } })} />
      ) : null}
    </ConsolePage>
  );
}

interface CardProps {
  session: AdminSession;
  tenantId: string;
  resource: ResourceDetails;
}

/** Puts a saved resource in the cache and marks the lists stale. */
function useSaved(session: AdminSession, tenantId: string, resourceId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshResources(tenantId);
  const key = resourceQuery(session, tenantId, resourceId).queryKey;
  return {
    key,
    queryClient,
    saved: async (resource: ResourceDetails) => {
      queryClient.setQueryData(key, resource);
      await refresh();
    },
  };
}

function FeaturesCard({ session, tenantId, slot, resource }: CardProps & { slot: string }) {
  const features = useQuery(featuresQuery(session, tenantId));
  const [editing, setEditing] = useState<string[] | null>(null);
  const { saved } = useSaved(session, tenantId, resource._id);
  const save = useMutation({
    mutationFn: (chosen: string[]) => session.admin.tenants.resources.update(resource._id, { features: chosen }),
    onSuccess: async (next, chosen) => {
      notify(m.featuresSaved(chosen.length));
      setEditing(null);
      await saved(next);
    },
  });
  const catalogue: ResourceFeature[] = features.data?.items ?? [];
  return (
    <ConsoleCard
      title={m.features}
      action={
        editing ? undefined : (
          <FlowButton variant="quiet" size="small" icon="pencil" onPress={() => setEditing(resource.features.map((one) => one._id))}>
            {m.editFeatures}
          </FlowButton>
        )
      }
    >
      {editing ? (
        <div className="res-form">
          <FeaturesField features={catalogue} chosen={editing} onChange={setEditing} isDisabled={save.isPending} />
          {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
          <div className="res-card-foot">
            <FlowLink variant="link" href={`/u/${slot}/resources?tab=features`}>
              {m.manageFeatures}
            </FlowLink>
            <span className="res-card-foot__buttons">
              <FlowButton variant="quiet" size="small" onPress={() => setEditing(null)} isDisabled={save.isPending}>
                {resourcesMessages.cancel}
              </FlowButton>
              <FlowButton variant="primary" size="small" onPress={() => save.mutate(editing)} isPending={save.isPending} pendingLabel={resourcesMessages.saving}>
                {resourcesMessages.save}
              </FlowButton>
            </span>
          </div>
        </div>
      ) : resource.features.length ? (
        <div className="res-tags">
          {resource.features.map((one) => (
            <Tag key={one._id}>{one.name}</Tag>
          ))}
        </div>
      ) : (
        <p className="res-quiet">{m.noFeaturesYet}</p>
      )}
    </ConsoleCard>
  );
}

const durations: readonly BookingMaxDuration[] = ['30m', '1h', '4h', 'all_day'];

/** What one save on the Who card changes: who can book (the whole list), or the longest booking. */
type BookersChange = { bookers: ResourceBooker[]; access: BookingAccess };
type BookingChange = BookersChange | { maxDuration: BookingMaxDuration | null };

/**
 * Who can book it and for how long. Each change is saved at once and shown before the server answers; a refusal puts it
 * back. Choosing "Only certain groups" takes away everyone in the organisation straight away, as it said it would, and
 * keeps the groups open to tick until one is.
 */
function WhoCard({ session, tenantId, organisation, resource }: CardProps & { organisation: string }) {
  const groups = useQuery(bookerGroupsQuery(session, tenantId));
  const settings = useQuery(roomSettingsQuery(session, tenantId));
  const longerWhy = useId();
  const [picking, setPicking] = useState(false);
  const [refused, setRefused] = useState<(BookersChange & { refusal: BookersRefusal }) | null>(null);
  const { key, queryClient, saved } = useSaved(session, tenantId, resource._id);
  const rules = useMutation({
    mutationFn: (change: BookingChange) =>
      session.admin.tenants.resources.update(resource._id, { booking: 'bookers' in change ? { bookers: inputsOf(change.bookers) } : { maxDuration: change.maxDuration } }),
    onMutate: async (change) => {
      setRefused(null);
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<ResourceDetails>(key);
      if (before) queryClient.setQueryData<ResourceDetails>(key, { ...before, booking: { ...before.booking, ...('bookers' in change ? { bookers: change.bookers } : { maxDuration: change.maxDuration }) } });
      return { before };
    },
    onError: (error, change, context) => {
      if (context?.before) queryClient.setQueryData(key, context.before);
      setPicking(false);
      const refusal = 'bookers' in change ? bookersRefusalOf(error) : null;
      if (refusal && 'bookers' in change) {
        setRefused({ ...change, refusal });
        if (refusal.groups.length) void groups.refetch();
      } else notify(failureOf(error), 'danger');
    },
    onSuccess: async (next, change) => {
      notify('bookers' in change ? m.whoSaved(change.access, resource.name, organisation, groupIdsOf(change.bookers).length) : change.maxDuration ? m.longestSaved(resource.name, resourcesMessages.maxDuration[change.maxDuration]) : m.longestDefault(resource.name));
      await saved(next);
    },
  });
  const booking = resource.booking;
  const current = accessOf(booking.bookers);
  const access: BookingAccess = picking && current !== 'everyone' ? 'selected' : current;
  const chosen = groupIdsOf(booking.bookers);
  const sendInside = (inside: ResourceBooker[], next: BookingAccess) => rules.mutate({ bookers: withInside(booking.bookers, inside), access: next });
  const choose = (next: BookingAccess) => {
    setPicking(next === 'selected');
    if (next === 'everyone') sendInside([everyoneInside], 'everyone');
    else if (next === 'selected' && current === 'everyone') sendInside([], 'selected');
    else if (next === 'no_one') sendInside([], 'no_one');
  };
  const groupChoices = groups.data?.items ?? [];
  const toggle = (groupId: string, on: boolean) => {
    setPicking(true);
    const inside = booking.bookers.filter((one) => one.type === 'group' && (on || one.group?._id !== groupId));
    const added = on ? groupChoices.find((one) => one._id === groupId) : undefined;
    sendInside(added ? [...inside, groupBooker(added)] : inside, 'selected');
  };
  const orgLimit = settings.data?.limits.maxDuration ?? null;
  const limit = booking.maxDuration ?? orgLimit;
  const tooLong = (duration: BookingMaxDuration) => orgLimit !== null && durations.indexOf(duration) > durations.indexOf(orgLimit);
  const options: BookingAccess[] = access === 'no_one' ? ['everyone', 'selected', 'no_one'] : ['everyone', 'selected'];
  const removeRefused = (one: NonNullable<typeof refused>) => {
    setPicking(one.access === 'selected');
    rules.mutate({ bookers: withoutRefused(one.bookers, one.refusal), access: one.access });
  };
  return (
    <ConsoleCard title={m.who}>
      <div className="res-form">
        {refused ? <RefusedNotice refusal={refused.refusal} bookers={refused.bookers} organisation={organisation} isPending={rules.isPending} onRemove={() => removeRefused(refused)} /> : null}
        <ChoiceGroup label={m.who} value={access} onChange={choose} isDisabled={rules.isPending}>
          {options.map((one) => {
            const words = m.whoOptions[one](organisation);
            return (
              <Choice key={one} value={one} detail={words.detail}>
                {words.label}
              </Choice>
            );
          })}
        </ChoiceGroup>
        {access === 'selected' ? (
          <>
            {groups.isError ? (
              <FlowNotice tone="danger" actions={<FlowButton onPress={() => void groups.refetch()}>{resourcesMessages.tryAgain}</FlowButton>}>
                {resourcesMessages.failedLoad}
              </FlowNotice>
            ) : !groups.data ? (
              <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton res-skeleton" />
            ) : groupChoices.length ? (
              <div className="res-toggles" role="group" aria-label={m.whoList}>
                {groupChoices.map((group) => (
                  <ToggleChip key={group._id} detail={m.group} isDisabled={rules.isPending} isSelected={chosen.includes(group._id)} onChange={(on) => toggle(group._id, on)}>
                    {group.name}
                  </ToggleChip>
                ))}
              </div>
            ) : (
              <p className="res-quiet">{m.whoNoChoices}</p>
            )}
            {!chosen.length ? (
              <p className="res-note" data-tone="warning">
                <FlowIcon name="warning" />
                <span>{m.whoNone}</span>
              </p>
            ) : null}
          </>
        ) : null}
        <div className="res-chipfield">
          <FlowChips label={m.longest} value={limit ?? ''} onChange={(next) => next && rules.mutate({ maxDuration: next === orgLimit && !booking.maxDuration ? null : next })} layout="segmented">
            {durations.map((duration) => (
              <FlowChip key={duration} value={duration} isDisabled={rules.isPending || tooLong(duration)} describedBy={tooLong(duration) ? longerWhy : undefined}>
                {resourcesMessages.maxDuration[duration]}
              </FlowChip>
            ))}
          </FlowChips>
          <span id={longerWhy} className="ws-console-hidden">
            {m.longerThanOrg}
          </span>
        </div>
      </div>
    </ConsoleCard>
  );
}

/** People and whole domains outside the organisation who may book it: ticked to remove several at once. */
function OutsideCard({ session, tenantId, organisation, resource, onAdd }: CardProps & { organisation: string; onAdd: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState<string[] | null>(null);
  const [refused, setRefused] = useState<{ bookers: ResourceBooker[]; values: string[]; refusal: BookersRefusal } | null>(null);
  const { saved, key, queryClient } = useSaved(session, tenantId, resource._id);
  const entries = outsideOf(resource.booking.bookers);
  const remove = useMutation({
    mutationFn: ({ bookers }: { bookers: ResourceBooker[]; values: string[] }) => session.admin.tenants.resources.update(resource._id, { booking: { bookers: inputsOf(bookers) } }),
    onMutate: () => setRefused(null),
    onSuccess: async (next, { values }) => {
      notify(values.length === 1 ? m.removedOne(values[0]!, resource.name) : m.removedMany(values.length, resource.name));
      setPicked(new Set());
      setConfirming(null);
      await saved(next);
    },
    onError: (error, { bookers, values }) => {
      const refusal = bookersRefusalOf(error);
      if (!refusal) return notify(failureOf(error), 'danger');
      setConfirming(null);
      setRefused({ bookers, values, refusal });
    },
  });
  const removeNow = (values: string[]) => {
    const now = queryClient.getQueryData<ResourceDetails>(key) ?? resource;
    remove.mutate({ bookers: withoutOutside(now.booking.bookers, values), values });
  };
  const all = entries.length > 0 && picked.size === entries.length;
  return (
    <ConsoleCard
      title={m.outside(organisation)}
      action={
        <FlowButton variant="quiet" size="small" icon="plus" onPress={onAdd}>
          {m.outsideAdd}
        </FlowButton>
      }
    >
      <p className="res-quiet">{m.outsideAbout(resource.name)}</p>
      {refused ? (
        <RefusedNotice
          refusal={refused.refusal}
          bookers={refused.bookers}
          organisation={organisation}
          isPending={remove.isPending}
          onRemove={() => remove.mutate({ bookers: withoutRefused(refused.bookers, refused.refusal), values: [...refused.values, ...refused.refusal.entries.map((entry) => entry.value)] })}
        />
      ) : null}
      {entries.length ? (
        <div className="res-outside">
          {picked.size ? (
            <BulkBar look="inline" label={m.outsideTable} count={m.selected(picked.size)} clearLabel={m.clearSelection} onClear={() => setPicked(new Set())}>
              <BulkButton icon="close" tone="danger" onPress={() => setConfirming([...picked])} isDisabled={remove.isPending}>
                {m.remove}
              </BulkButton>
            </BulkBar>
          ) : null}
          <div className="res-outside__head">
            <SelectBox label={m.selectAll} isSelected={all} isIndeterminate={picked.size > 0 && !all} onChange={(on) => setPicked(on ? new Set(entries.map((one) => one.value)) : new Set())} />
            <span>{m.who2}</span>
          </div>
          <ul className="res-outside__list" aria-label={m.outsideTable}>
            {entries.map((entry) => (
              <li key={entry.value} className="res-outside__row" data-picked={picked.has(entry.value) || undefined}>
                <SelectBox
                  label={m.select(entry.value)}
                  isSelected={picked.has(entry.value)}
                  onChange={(on) => {
                    const next = new Set(picked);
                    if (on) next.add(entry.value);
                    else next.delete(entry.value);
                    setPicked(next);
                  }}
                />
                <KindTile kind={entry.kind === 'domain' ? 'outside' : 'person'} />
                <span className="res-outside__text" data-sensitive>
                  <span className="res-outside__value">{entry.value}</span>
                  <span className="res-quiet">{entry.kind === 'domain' ? m.domainKind : m.personKind}</span>
                </span>
                <FlowButton variant="round" aria-label={m.removeOne(entry.value)} onPress={() => setConfirming([entry.value])} isDisabled={remove.isPending}>
                  <FlowIcon name="close" />
                </FlowButton>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="res-quiet">{m.outsideNone(organisation)}</p>
      )}
      {confirming ? (
        <ConsoleDialog
          actionSize="console"
          isOpen
          onOpenChange={(isOpen) => (isOpen || remove.isPending ? undefined : setConfirming(null))}
          icon="trash"
          tone="danger"
          title={m.removeTitle(confirming, resource.name)}
          lede={m.removeLede(resource.name)}
          closeLabel={resourcesMessages.close}
          actions={
            <>
              <FlowButton variant="quiet" onPress={() => setConfirming(null)} isDisabled={remove.isPending}>
                {resourcesMessages.cancel}
              </FlowButton>
              <FlowButton variant="danger" onPress={() => removeNow(confirming)} isPending={remove.isPending} pendingLabel={resourcesMessages.saving}>
                {m.remove}
              </FlowButton>
            </>
          }
        >
          <p className="res-dialog-text">{m.removeBody}</p>
        </ConsoleDialog>
      ) : null}
    </ConsoleCard>
  );
}

/** The booking address with Copy, the name Calendar shows and the resource's ID. */
function BookingCard({ resource }: { resource: ResourceDetails }) {
  const copy = () => {
    if (!navigator.clipboard) return notify(m.copyFailed, 'danger');
    navigator.clipboard.writeText(resource.email).then(
      () => notify(m.copied, 'info'),
      () => notify(m.copyFailed, 'danger'),
    );
  };
  return (
    <ConsoleCard title={m.booking}>
      <div className="res-booking">
        <div className="res-booking-line">
          <span className="res-booking-line__label">{m.address}</span>
          <span className="res-booking-line__value" data-sensitive>
            {resource.email}
          </span>
          <span>
            <FlowButton variant="quiet" size="small" icon="copy" onPress={copy}>
              {m.copy}
            </FlowButton>
          </span>
        </div>
        <div className="res-booking-line">
          <span className="res-booking-line__label">{m.calendarName}</span>
          <span className="res-booking-line__value">{resource.calendarName}</span>
        </div>
        <div className="res-booking-line">
          <span className="res-booking-line__label">{m.resourceId}</span>
          <span className="res-booking-line__value">{resource._id}</span>
        </div>
      </div>
    </ConsoleCard>
  );
}
