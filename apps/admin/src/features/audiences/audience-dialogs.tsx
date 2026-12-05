import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AudienceMember, TargetAudience, TargetAudienceApp } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleDialog, FlowButton, FlowNotice, PeoplePicker } from '@yahel/ui';
import type { PeoplePickerOption } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { notify } from '../../toast';
import { AudienceFields, AudienceNote, useNameTaken } from './audience-fields';
import type { AudienceDraft } from './audience-fields';
import { appsInUse, failureOf, isNameTaken } from './failures';
import { audiencesMessages } from './messages';
import { PICKER_PAGE, pickerGroupsQuery, pickerPeopleQuery } from './queries';

const m = audiencesMessages;
/** The most addresses the backend takes in one request (`AddMembersDto`). */
export const ADD_LIMIT = 50;
const SEARCH_PAUSE = 300;

interface AudienceDialogProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  audience: TargetAudience;
  onClose: () => void;
}

/** Fetches every audience read again after a change, without cancelling one already on its way. */
export function useRefreshAudiences(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ['audiences', tenantId] }, { cancelRefetch: false });
}

const closeUnlessBusy = (busy: boolean, onClose: () => void) => (open: boolean) => (open || busy ? undefined : onClose());

/** Renaming an audience or changing what it says about itself. */
export function EditAudienceDialog({ session, tenantId, organisation, audience, onClose }: AudienceDialogProps) {
  const [draft, setDraft] = useState<AudienceDraft>({ name: audience.name, description: audience.description ?? '' });
  const [empty, setEmpty] = useState(false);
  const refresh = useRefreshAudiences(tenantId);
  const taken = useNameTaken(session, tenantId, draft.name, audience.name);
  const save = useMutation({
    mutationFn: () => session.admin.tenants.audiences.update(audience._id, { name: draft.name.trim(), description: draft.description.trim() }),
    onSuccess: async () => {
      await refresh();
      notify(m.edit.saved);
      onClose();
    },
  });
  const nameError = empty && !draft.name.trim() ? m.form.nameNeeded : taken || isNameTaken(save.error) ? m.form.nameTaken(draft.name.trim()) : null;
  const submit = () => {
    if (!draft.name.trim()) return setEmpty(true);
    save.mutate();
  };

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnlessBusy(save.isPending, onClose)}
      role="dialog"
      size="md"
      icon="pencil"
      title={m.edit.title(audience.name)}
      lede={m.edit.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={submit} isPending={save.isPending} pendingLabel={m.edit.saving} isDisabled={taken}>
            {m.edit.save}
          </FlowButton>
        </>
      }
    >
      <div className="aud-form">
        <AudienceNote>{m.form.outsiders(organisation)}</AudienceNote>
        <AudienceFields
          draft={draft}
          onChange={(next) => {
            setDraft(next);
            if (save.isError) save.reset();
          }}
          nameError={nameError}
          isDisabled={save.isPending}
        />
        {save.isError && !isNameTaken(save.error) ? <FlowNotice tone="danger">{failureOf(save.error, organisation)}</FlowNotice> : null}
      </div>
    </ConsoleDialog>
  );
}

/** Says why an audience can't be deleted yet: the apps whose sharing still suggests it. */
export function InUseDialog({ name, apps, onClose, onShow }: { name: string; apps: readonly TargetAudienceApp[]; onClose: () => void; onShow: () => void }) {
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      icon="warning"
      tone="warning"
      title={m.inUse.title(name)}
      lede={m.inUse.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onShow}>
            {m.inUse.show}
          </FlowButton>
          <FlowButton variant="primary" onPress={onClose}>
            {m.inUse.ok}
          </FlowButton>
        </>
      }
    >
      <p>{m.inUse.body(name, apps)}</p>
    </ConsoleDialog>
  );
}

export interface DeleteAudienceDialogProps extends AudienceDialogProps {
  /** The apps that still suggest it, when known: the dialog then says so instead of asking. */
  usedIn: readonly TargetAudienceApp[];
  onDeleted: () => void;
  /** Takes the administrator to the audience's Where it's suggested, to turn it off there. */
  onShowApps: () => void;
}

/** Deleting an audience, or, while an app still suggests it, why it can't be deleted yet. */
export function DeleteAudienceDialog({ session, tenantId, organisation, audience, usedIn, onClose, onDeleted, onShowApps }: DeleteAudienceDialogProps) {
  const queryClient = useQueryClient();
  const refresh = useRefreshAudiences(tenantId);
  const [refusedFor, setRefusedFor] = useState<TargetAudienceApp[] | null>(null);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.audiences.remove(audience._id),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ['audiences', tenantId, 'audience', audience._id] });
      await refresh();
      notify(m.remove.deleted(audience.name));
      onDeleted();
    },
    onError: (error) => {
      const apps = appsInUse(error);
      if (apps) {
        setRefusedFor(apps);
        void refresh();
      }
    },
  });

  const apps = refusedFor ?? (usedIn.length ? [...usedIn] : null);
  if (apps) return <InUseDialog name={audience.name} apps={apps} onClose={onClose} onShow={onShowApps} />;

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnlessBusy(remove.isPending, onClose)}
      icon="trash"
      tone="danger"
      title={m.remove.title(audience.name)}
      lede={m.remove.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" onPress={() => remove.mutate()} isPending={remove.isPending} pendingLabel={m.remove.deleting}>
            {m.remove.confirm}
          </FlowButton>
        </>
      }
    >
      <p>{m.remove.body(audience.name)}</p>
      {remove.isError && !appsInUse(remove.error) ? <FlowNotice tone="danger">{failureOf(remove.error, organisation)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** What typing has settled on, once it has paused. */
function useSettled(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_PAUSE);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

/** Adding people in the organisation, or whole groups, to an audience. Guests and people already in it are never offered. */
export function AddMembersDialog({ session, tenantId, organisation, audience, members, onClose }: AudienceDialogProps & { members: readonly AudienceMember[] }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PeoplePickerOption[]>([]);
  const search = useSettled(query.trim());
  const people = useQuery({ ...pickerPeopleQuery(session, tenantId, search), placeholderData: keepPreviousData });
  const groups = useQuery({ ...pickerGroupsQuery(session, tenantId, search), placeholderData: keepPreviousData });
  const refresh = useRefreshAudiences(tenantId);

  const inAudience = new Set(members.map((member) => member.email.toLowerCase()));
  const found: PeoplePickerOption[] = [
    ...(people.data?.items ?? []).flatMap((one) => (one.person?.email ? [{ id: `user:${one._id}`, name: one.person.displayName || one.person.email, detail: one.person.email, kind: 'person' as const }] : [])),
    ...(groups.data?.items ?? []).map((one) => ({ id: `group:${one._id}`, name: one.name, detail: one.email, kind: 'group' as const })),
  ];
  const fresh = found.filter((option) => !inAudience.has((option.detail ?? '').toLowerCase()));
  const options = fresh.slice(0, PICKER_PAGE);
  const total = (people.data?.meta.total ?? 0) + (groups.data?.meta.total ?? 0) - (found.length - fresh.length);
  const tooMany = selected.length > ADD_LIMIT;

  const add = useMutation({
    mutationFn: () => session.admin.tenants.audiences.members.add(audience._id, selected.map((one) => one.detail ?? '')),
    onSuccess: async (result) => {
      await refresh();
      notify(m.add.added(result.added.length,audience.name));
      onClose();
    },
  });
  const loading = (people.isFetching || groups.isFetching) && !options.length;

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={closeUnlessBusy(add.isPending, onClose)}
      role="dialog"
      size="lg"
      icon="person-add"
      title={m.add.title(audience.name)}
      lede={m.add.lede(organisation)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={add.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={() => add.mutate()} isDisabled={!selected.length || tooMany} isPending={add.isPending} pendingLabel={m.add.adding}>
            {m.add.cta(selected.length)}
          </FlowButton>
        </>
      }
    >
      <div className="aud-form">
        <PeoplePicker
          label={m.add.search}
          placeholder={m.add.placeholder}
          query={query}
          onQueryChange={setQuery}
          options={options}
          isLoading={loading}
          selected={selected}
          onChange={(next) => {
            setSelected(next);
            if (add.isError) add.reset();
          }}
          chosenLabel={m.add.chosen}
          listLabel={m.add.list}
          removeLabel={m.add.remove}
          groupTag={m.add.group}
          emptyText={search ? m.add.noMatch(search) : m.add.nobody}
          loadingText={m.add.loading}
          footnote={total > options.length ? m.add.shown(options.length, total) : undefined}
        />
        {selected.some((one) => one.kind === 'group') ? <AudienceNote>{m.page.groupsChange}</AudienceNote> : null}
        {tooMany ? <FlowNotice tone="danger">{m.add.tooMany(ADD_LIMIT)}</FlowNotice> : null}
        {add.isError ? <FlowNotice tone="danger">{failureOf(add.error, organisation)}</FlowNotice> : null}
      </div>
    </ConsoleDialog>
  );
}
