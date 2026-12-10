import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Resource, ResourceDetails } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice, FlowTextArea } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { withOutside, inputsOf, outsideOf } from './bookers';
import type { OutsideBooker } from './bookers';
import { failureOf, refusedEntries } from './failures';
import type { RefusedReason } from './failures';
import { resourcesMessages } from './messages';
import { LIMITS } from './naming';
import { closeUnless } from './parts';
import { allBuildingsQuery, locationsQuery, resourceQuery, useRefreshResources } from './queries';
import { CapacityField, draftCalendarName, draftErrors, draftOf, fieldErrorsOf, NameFields, PlaceFields, TextFields, updateBodyOf } from './resource-form';
import type { DraftErrors, ResourceDraft } from './resource-form';

interface DialogBase {
  session: AdminSession;
  tenantId: string;
  onClose: () => void;
}

/** Deleting a resource: the prototype's words (the board draws the user delete dialog by mistake). */
export function DeleteResourceDialog({ session, tenantId, resource, upcoming, onClose, onDeleted }: DialogBase & { resource: Pick<Resource, '_id' | 'name'>; upcoming?: number | null; onDeleted?: () => void }) {
  const m = resourcesMessages.deleteResource;
  const refresh = useRefreshResources(tenantId);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.resources.remove(resource._id),
    onSuccess: async () => {
      notify(m.done(resource.name));
      onClose();
      onDeleted?.();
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
      title={m.title(resource.name)}
      lede={m.lede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={m.pending}>
            {m.submit}
          </FlowButton>
        </>
      }
    >
      <p className="res-dialog-text">{upcoming ? m.upcoming(resource.name, upcoming) : m.body}</p>
      {remove.isError ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** Editing a resource's details from its page, as a dialog (board 11). Only what changed is sent; the booking address never changes. */
export function EditResourceDialog({ session, tenantId, resource, onClose }: DialogBase & { resource: ResourceDetails }) {
  const m = resourcesMessages.edit;
  const queryClient = useQueryClient();
  const refresh = useRefreshResources(tenantId);
  const tree = useQuery(locationsQuery(session, tenantId));
  const buildings = useQuery(allBuildingsQuery(session, tenantId));
  const before = draftOf(resource);
  const [draft, setDraft] = useState<ResourceDraft>(before);
  const [errors, setErrors] = useState<DraftErrors>({});
  const building = buildings.data?.items.find((one) => one._id === draft.building) ?? null;
  const save = useMutation({
    mutationFn: () => session.admin.tenants.resources.update(resource._id, updateBodyOf(before, draft)),
    onSuccess: async (saved) => {
      queryClient.setQueryData(resourceQuery(session, tenantId, resource._id).queryKey, saved);
      notify(m.done);
      onClose();
      await refresh();
    },
    onError: (error) => setErrors(fieldErrorsOf(error, building?.name ?? null, draft.name.trim())),
  });
  const change = (patch: Partial<ResourceDraft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    setErrors({});
    save.reset();
  };
  const submit = () => {
    if (save.isPending) return;
    const found = draftErrors(draft, building);
    if (Object.keys(found).length) return setErrors(found);
    if (!Object.keys(updateBodyOf(before, draft)).length) {
      notify(m.nothing, 'info');
      return onClose();
    }
    save.mutate();
  };
  const fieldError = Object.keys(fieldErrorsOf(save.error, null, '')).length > 0;
  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      size="lg"
      icon="pencil"
      onOpenChange={closeUnless(save.isPending, onClose)}
      title={m.title(resource.name)}
      lede={m.lede}
      closeLabel={resourcesMessages.close}
      actionSize="console"
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={save.isPending} pendingLabel={resourcesMessages.saving}>
            {resourcesMessages.save}
          </FlowButton>
        </>
      }
    >
      {!tree.data || !buildings.data ? (
        tree.isError || buildings.isError ? (
          <FlowNotice tone="danger" actions={<FlowButton onPress={() => void Promise.all([tree.refetch(), buildings.refetch()])}>{resourcesMessages.tryAgain}</FlowButton>}>
            {resourcesMessages.failedLoad}
          </FlowNotice>
        ) : (
          <div role="status" aria-label={resourcesMessages.loading} className="ws-skeleton res-skeleton" />
        )
      ) : (
        <div className="res-form">
          {save.isError && !fieldError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
          <NameFields draft={draft} onChange={change} errors={errors} isDisabled={save.isPending} suggestions={false} />
          <PlaceFields draft={draft} onChange={change} errors={errors} tree={tree.data} buildings={buildings.data.items} isDisabled={save.isPending} />
          <CapacityField draft={draft} onChange={change} errors={errors} isDisabled={save.isPending} />
          <TextFields draft={draft} onChange={change} isDisabled={save.isPending} noteAlways descriptionPlaceholder={false} />
          <div className="res-booking-line res-booking-line--box">
            <span className="res-booking-line__label">{m.newName}</span>
            <span className="res-booking-line__value">{draftCalendarName(draft, building)}</span>
          </div>
        </div>
      )}
    </ConsoleDialog>
  );
}

const PERSON = /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export interface OutsideEntry {
  value: string;
  kind: OutsideBooker['kind'] | 'bad';
  why: 'domain' | 'person' | 'bad' | 'inside' | 'already';
}

/**
 * The entries typed into "Add people or domains", each read as a person, a whole domain, or neither. An entry at one of
 * the organisation's own domains, or one already on the list, is not added.
 */
export function readOutside(text: string, existing: readonly OutsideBooker[], ownDomains: readonly string[]): OutsideEntry[] {
  const seen = new Set<string>();
  return text
    .split(/[\s,;]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part && !seen.has(part) && seen.add(part))
    .map((value): OutsideEntry => {
      const kind = PERSON.test(value) ? 'person' : DOMAIN.test(value) ? 'domain' : 'bad';
      if (kind === 'bad') return { value, kind, why: 'bad' };
      const domain = kind === 'person' ? value.split('@')[1]! : value;
      if (ownDomains.some((own) => domain === own || domain.endsWith(`.${own}`))) return { value, kind, why: 'inside' };
      if (existing.some((one) => one.value.toLowerCase() === value)) return { value, kind, why: 'already' };
      return { value, kind, why: kind };
    });
}

/**
 * Letting people or whole domains outside the organisation book a resource. Each entry is read as it is typed; the server
 * reads them again, and if it refuses any it adds none and names them, so they are marked here and the rest can be added.
 */
export function OutsideDialog({ session, tenantId, resource, organisation, ownDomains, onClose }: DialogBase & { resource: ResourceDetails; organisation: string; ownDomains: readonly string[] }) {
  const m = resourcesMessages.outsideDialog;
  const queryClient = useQueryClient();
  const refresh = useRefreshResources(tenantId);
  const [text, setText] = useState('');
  const [refused, setRefused] = useState<ReadonlyMap<string, RefusedReason>>(new Map());
  const entries = readOutside(text, outsideOf(resource.booking.bookers), ownDomains);
  const ready = entries.filter((entry) => (entry.why === 'person' || entry.why === 'domain') && !refused.has(entry.value));
  const add = useMutation({
    mutationFn: () => session.admin.tenants.resources.update(resource._id, { booking: { bookers: inputsOf(withOutside(resource.booking.bookers, ready.map((entry) => ({ kind: entry.why as OutsideBooker['kind'], value: entry.value })))) } }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(resourceQuery(session, tenantId, resource._id).queryKey, saved);
      notify(m.done(ready.length, resource.name, entries.length - ready.length));
      onClose();
      await refresh();
    },
    onError: (error) => {
      const named = refusedEntries(error);
      if (named.length) setRefused(new Map([...refused, ...named.map((one) => [one.value, one.reason] as const)]));
    },
  });
  const why = (entry: OutsideEntry) => {
    const reason = refused.get(entry.value);
    if (reason) return m.refusedWhy[reason](organisation);
    return entry.why === 'domain' ? m.domain(entry.value) : entry.why === 'person' ? m.person : entry.why === 'inside' ? m.inside(organisation) : entry.why === 'already' ? m.already : m.bad;
  };
  const refusedNow = refusedEntries(add.error).length > 0;
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      role="dialog"
      size="md"
      onOpenChange={closeUnless(add.isPending, onClose)}
      icon="globe"
      title={m.title}
      lede={m.lede(resource.name)}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={add.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={() => add.mutate()} isDisabled={!ready.length} isPending={add.isPending} pendingLabel={m.pending}>
            {m.submit(ready.length)}
          </FlowButton>
        </>
      }
    >
      <div className="res-form">
        <FlowTextArea label={m.label} placeholder={m.placeholder} help={m.help} rows={3} value={text} onChange={(next) => {
            setText(next.slice(0, LIMITS.outsideText));
            add.reset();
          }} maxLength={LIMITS.outsideText} isDisabled={add.isPending} />
        {entries.length ? (
          <ul className="res-outside-preview" aria-label={m.preview}>
            {entries.map((entry) => {
              const ok = (entry.why === 'person' || entry.why === 'domain') && !refused.has(entry.value);
              return (
                <li key={entry.value} data-bad={!ok || undefined}>
                  <FlowIcon name={ok ? 'check' : 'alert'} />
                  <span className="res-outside-preview__value">{entry.value}</span>
                  <span className="res-outside-preview__why">{why(entry)}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {add.isError ? <FlowNotice tone="danger">{refusedNow ? m.refusedNotice : failureOf(add.error)}</FlowNotice> : null}
      </div>
    </ConsoleDialog>
  );
}

