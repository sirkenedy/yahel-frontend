import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PolicyGroup, PolicyUnitNode, WorkspaceGroup } from '@yahel/api-client';
import { ConsolePage, FlowButton, FlowNotice, SaveBar } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import { GroupsPanel, GuestsTile, ScopeTabs, UnitsPanel, UsersPanel } from './applies-to';
import type { ScopeTab } from './applies-to';
import { LeaveDialog } from './dialogs';
import { failureOf, loadFailureOf } from './failures';
import { directorySettingsMessages } from './messages';
import type { DirectorySettingsPageProps } from './overview-page';
import { directorySettingsKey, groupsQuery, overviewQuery, settingKey as keyOf, settingMethods, unitQuery, unitsQuery, userQuery } from './queries';
import { InheritDialog, MakeSecurityDialog, RemoveGroupDialog } from './scope-dialogs';
import { ScopeLayout } from './scope-layout';
import { CardAction, CardHead, CardNote, EmptyCard, SwitchSections, WhyTrace } from './setting-card';
import type { CardTag } from './setting-card';
import { canUseParent, changedFields, saveStatus, sectionsOf, sourceName, switchChangeRows, toggled, traceRows, unitIntro, unitTag, willGetOwn } from './settings';
import type { ScopeSearch, SwitchKey, SwitchValue } from './settings';
import { useLeaveGuard } from './use-leave-guard';
import './directory-settings.css';

const m = directorySettingsMessages;

export interface SwitchSettingPageProps extends DirectorySettingsPageProps {
  settingKey: SwitchKey;
  search: ScopeSearch;
  onSearch: (search: ScopeSearch) => void;
}

type Dialog = { kind: 'inherit' } | { kind: 'remove'; group: { _id: string; name: string } } | { kind: 'make'; group: WorkspaceGroup } | null;

/**
 * Profile editing and Directory contents: pick a unit, a security group or a person in "Applies to", and see or change
 * what applies there. Switches are drafts until saved; adding, reordering and removing groups apply at once.
 */
export function SwitchSettingPage({ settingKey, session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: SwitchSettingPageProps) {
  const queryClient = useQueryClient();
  const words = settingKey === 'contents' ? m.scoped.contents : m.scoped.profile;
  const units = useQuery(unitsQuery(session, tenantId, settingKey));
  const overview = useQuery(overviewQuery(session, tenantId));
  const groups = useQuery(groupsQuery(session, tenantId, settingKey));
  const tab: ScopeTab = search.tab ?? 'units';
  const root = units.data?.find((unit) => unit.isRoot) ?? null;
  const unitId = search.unit && units.data?.some((unit) => unit._id === search.unit) ? search.unit : (root?._id ?? null);
  const unit = useQuery({ ...unitQuery(session, tenantId, settingKey, unitId ?? ''), enabled: tab === 'units' && Boolean(unitId) });
  const user = useQuery({ ...userQuery(session, tenantId, settingKey, search.user ?? ''), enabled: tab === 'users' && Boolean(search.user) });
  const list = groups.data ?? [];
  const group = tab === 'groups' ? (list.find((one) => one.group._id === search.group) ?? null) : null;
  const top = overview.data ? (settingKey === 'contents' ? overview.data.contents.value : overview.data.profileEditing.value) : null;

  const scope = tab === 'units' ? `units:${unitId}` : tab === 'groups' ? `groups:${group?.group._id}` : `users:${search.user}`;
  const [draftState, setDraftState] = useState<{ scope: string; value: SwitchValue } | null>(null);
  const draft = draftState?.scope === scope ? draftState.value : null;
  const unitData = unit.data && unit.data.unit._id === unitId ? unit.data : null;
  const saved: SwitchValue | null = tab === 'units' ? (unitData?.value ?? null) : tab === 'groups' ? (group ? (group.value ?? top) : null) : (user.data?.value ?? null);
  const changes = saved ? changedFields(saved, draft) : [];
  const leave = useLeaveGuard(changes.length > 0, () => setDraftState(null));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const dirty = changes.length > 0;
  /** Moves to another unit, group, person or tab. Picking one closes the sheet; switching tab keeps it open, unless the unsaved-changes question will show. */
  const go = (next: ScopeSearch, closeSheet = true) => {
    if (closeSheet || dirty) setSheetOpen(false);
    onSearch(next);
  };
  /** Runs an action that would drop the draft once it is discarded; on a phone the sheet closes so the question can be seen. */
  const guarded = (run: () => void) => {
    if (dirty) setSheetOpen(false);
    leave.guard(run);
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: directorySettingsKey(tenantId) });
  const save = useMutation({
    mutationFn: async ({ value }: { value: SwitchValue; name: string }) => {
      const methods = settingMethods(session, settingKey);
      if (tab === 'groups' && group) return { group: await methods.setGroup(group.group._id, value as never) };
      return { unit: await methods.setUnit(unitId ?? '', value as never) };
    },
    onSuccess: async (answer, { name }) => {
      notify(m.savedFor(name));
      if (answer.unit) queryClient.setQueryData(unitQuery(session, tenantId, settingKey, answer.unit.unit._id).queryKey, answer.unit);
      if (answer.group) queryClient.setQueryData(groupsQuery(session, tenantId, settingKey).queryKey, (old) => old?.map((one) => (one.group._id === answer.group.group._id ? answer.group : one)));
      setDraftState(null);
      await refresh();
    },
    onError: (error) => notify(failureOf(error), 'danger'),
  });
  const add = useMutation({
    mutationFn: (picked: WorkspaceGroup) => settingMethods(session, settingKey).addGroup(picked._id),
    onSuccess: async (added) => {
      notify(m.groups.added(added.group.name, added.priority));
      queryClient.setQueryData(groupsQuery(session, tenantId, settingKey).queryKey, (old) => [...(old ?? []).filter((one) => one.group._id !== added.group._id), added]);
      go({ ...search, tab: 'groups', group: added.group._id });
      await refresh();
    },
    onError: (error) => notify(failureOf(error), 'danger'),
  });
  const reorder = useMutation({
    mutationFn: (order: PolicyGroup<SwitchKey>[]) => settingMethods(session, settingKey).reorderGroups(order.map((one) => one.group._id)),
    onMutate: async (order) => {
      const key = groupsQuery(session, tenantId, settingKey).queryKey;
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData(key);
      queryClient.setQueryData(key, order.map((one, index) => ({ ...one, priority: index + 1 })) as never);
      return { before };
    },
    onError: (error, _order, context) => {
      queryClient.setQueryData(groupsQuery(session, tenantId, settingKey).queryKey, context?.before);
      notify(failureOf(error), 'danger');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyOf(tenantId, settingKey) }),
  });
  const move = (from: number, to: number) => {
    const order = [...list];
    const [moved] = order.splice(from, 1);
    if (!moved) return;
    order.splice(to, 0, moved);
    notify(m.groups.moved(moved.group.name, to + 1));
    reorder.mutate(order);
  };

  const unitById = new Map((units.data ?? []).map((one) => [one._id, one]));
  const currentUnit: PolicyUnitNode | null = unitData?.unit ?? (unitId ? (unitById.get(unitId) ?? null) : null);
  const guestsId = (units.data ?? []).find((one) => one.isGuest)?._id;
  const contents = settingKey === 'contents';

  const panel = (
    <div className="ds-panel-stack">
      <ScopeTabs tab={tab} onTab={(next) => go({ ...search, tab: next }, false)} />
      {tab === 'units' ? (
        <UnitsPanel units={units.data ?? []} selected={unitId} organisation={organisation} onPick={(id) => go({ ...search, tab: 'units', unit: id })} />
      ) : tab === 'groups' ? (
        <GroupsPanel
          session={session}
          tenantId={tenantId}
          items={list.map((one) => ({ id: one.group._id, name: one.group.name, detail: one.hasSetting ? m.appliesTo.set : m.appliesTo.notSet }))}
          currentId={group?.group._id ?? null}
          inList={new Set(list.map((one) => one.group._id))}
          onPick={(id) => go({ ...search, tab: 'groups', group: id })}
          onAdd={(picked) => guarded(() => add.mutate(picked))}
          onMakeSecurity={(picked) => setDialog({ kind: 'make', group: picked })}
          onMove={move}
          onRemove={(id) => {
            const target = list.find((one) => one.group._id === id);
            if (target) guarded(() => setDialog({ kind: 'remove', group: target.group }));
          }}
        />
      ) : (
        <UsersPanel
          session={session}
          tenantId={tenantId}
          picked={search.user && user.data ? { name: user.data.member.displayName ?? user.data.member.email ?? m.appliesTo.formerMember, unit: user.data.member.unit?.name ?? '' } : null}
          onPick={(memberId) => go({ ...search, tab: 'users', user: memberId })}
          onClear={() => go({ ...search, tab: 'users', user: undefined })}
        />
      )}
    </div>
  );

  let card;
  let emptyCard = false;
  let current: string;
  let kind = m.appliesTo.kindUnit;
  let saveLabel = m.save.save;
  let savedName = '';
  let willOwn: string | null = null;
  let notSetGroup = false;
  const sections = (value: SwitchValue, readOnly: boolean) => (
    <SwitchSections
      contents={contents}
      readOnly={readOnly}
      sections={sectionsOf(settingKey).map((section) => ({
        name: section.name,
        items: section.items.map((item) => ({ field: item.key, label: item.label, about: item.about, on: Boolean((value as unknown as Record<string, boolean>)[item.key]), changed: changes.includes(item.key) })),
      }))}
      onToggle={(field) => saved && setDraftState({ scope, value: toggled(saved, draft, field) ?? saved })}
    />
  );
  if (tab === 'units') {
    current = currentUnit?.name ?? '';
    savedName = current;
    if (currentUnit && saved) {
      const tag = unitTag(currentUnit, organisation);
      const parent = currentUnit.parent;
      willOwn = willGetOwn(currentUnit) ? currentUnit.name : null;
      if (willOwn) saveLabel = m.save.saveFor(willOwn);
      card = (
        <>
          <CardHead
            title={currentUnit.name}
            tags={[tag]}
            intro={unitIntro(settingKey, currentUnit, organisation)}
            action={parent && canUseParent(currentUnit) ? <CardAction icon="undo" onPress={() => guarded(() => setDialog({ kind: 'inherit' }))}>{m.card.useParent(parent.name)}</CardAction> : undefined}
          />
          {contents && currentUnit.isRoot && guestsId ? <CardNote tone="info" icon="info" action={{ label: m.card.openGuests, onPress: () => go({ ...search, tab: 'units', unit: guestsId }) }}>{m.card.guestsNote}</CardNote> : null}
          {sections(draft ?? saved, false)}
        </>
      );
    }
  } else if (tab === 'groups') {
    kind = m.appliesTo.kindGroup;
    current = group?.group.name ?? m.appliesTo.chooseGroup;
    emptyCard = Boolean(groups.data) && !group;
    if (!list.length && groups.data) card = <EmptyCard title={m.card.noGroups} text={m.card.noGroupsText} />;
    else if (!group && groups.data) card = <EmptyCard title={m.card.pickGroup} text={m.card.pickGroupText} />;
    else if (group && saved) {
      savedName = group.group.name;
      notSetGroup = !group.hasSetting;
      const tags: CardTag[] = [{ text: m.card.priorityOf(group.priority, list.length), tone: 'info' }, ...(group.hasSetting ? [] : [{ text: m.card.notSet, tone: 'warning' as const }])];
      card = (
        <>
          <CardHead
            title={group.group.name}
            tags={tags}
            intro={group.hasSetting ? m.card.introGroup(list.length > 1) : m.card.introGroupNotSet(organisation)}
            action={<CardAction onPress={() => guarded(() => setDialog({ kind: 'remove', group: group.group }))}>{m.card.removeSetting}</CardAction>}
          />
          {sections(draft ?? saved, false)}
        </>
      );
    }
  } else {
    kind = m.appliesTo.kindUser;
    current = user.data && search.user ? (user.data.member.displayName ?? user.data.member.email ?? '') : m.appliesTo.findUser;
    emptyCard = !search.user;
    if (!search.user) card = <EmptyCard title={m.card.lookUp} text={contents ? m.card.lookUpContents : m.card.lookUpProfile} />;
    else if (user.data) {
      const name = user.data.member.displayName ?? user.data.member.email ?? '';
      const first = name.split(' ')[0] ?? name;
      card = (
        <>
          <CardHead
            title={name}
            tags={[
              { text: m.card.viewOnly, tone: 'neutral' },
              { text: m.card.from(sourceName(user.data.source, organisation, user.data.member.isGuest)), tone: 'info' },
            ]}
            intro={contents ? m.card.introUserContents(first) : m.card.introUserProfile(first)}
          />
          <WhyTrace rows={traceRows(user.data.trace, user.data.member.unit?._id ?? null, user.data.member.isGuest)} onOpen={(row) => go(row.type === 'group' ? { ...search, tab: 'groups', group: row.id } : { ...search, tab: 'units', unit: row.id })} />
          {sections(user.data.value, true)}
        </>
      );
    }
  }
  const failed = units.isError || overview.isError || groups.isError;
  // A unit or person that can't be read (removed meanwhile, say) fails only the card, not the page.
  const cardFailure = (tab === 'units' && unit.isError) || (tab === 'users' && user.isError) ? <FlowNotice tone="danger">{loadFailureOf(unit.error, user.error)}</FlowNotice> : null;
  const showBar = tab !== 'users' && Boolean(saved) && (changes.length > 0 || notSetGroup);

  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} back={{ href: `/u/${slot}/directory-settings`, label: m.back }} title={words.title} lede={words.lede}>
      {failed ? (
        <FlowNotice
          tone="danger"
          actions={
            <FlowButton
              onPress={() => {
                void queryClient.refetchQueries({ queryKey: directorySettingsKey(tenantId), type: 'active' });
              }}
            >
              {m.tryAgain}
            </FlowButton>
          }
        >
          {loadFailureOf(units.error, overview.error, groups.error)}
        </FlowNotice>
      ) : !units.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />
      ) : (
        <ScopeLayout panel={panel} current={current} kind={kind} leading={tab === 'units' && currentUnit ? <GuestsTile unit={currentUnit} /> : null} isSheetOpen={sheetOpen} onSheetOpenChange={setSheetOpen}>
          {cardFailure ?? (card ? emptyCard ? card : <div className="ds-card ds-setting-card" data-busy={save.isPending || undefined}>{card}</div> : <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />)}
          {showBar && saved ? (
            <SaveBar
              label={m.save.label}
              status={saveStatus(changes.length, willOwn, notSetGroup)}
              isSaving={save.isPending}
              savingLabel={m.save.saving}
              discardLabel={m.save.discard}
              saveLabel={saveLabel}
              onDiscard={() => setDraftState(null)}
              onSave={() => (save.isPending ? undefined : save.mutate({ value: draft ?? saved, name: savedName }))}
            />
          ) : null}
        </ScopeLayout>
      )}
      <LeaveDialog isOpen={leave.isAsking} text={m.leave.switches} onKeep={leave.keep} onDiscard={leave.discard} />
      {dialog?.kind === 'inherit' && currentUnit?.parent ? (
        <InheritDialog
          session={session}
          tenantId={tenantId}
          settingKey={settingKey}
          unit={{ ...currentUnit, parent: currentUnit.parent }}
          rowsOf={(preview) => switchChangeRows(settingKey, preview.changes)}
          onClose={() => setDialog(null)}
          onDone={() => setDraftState(null)}
        />
      ) : null}
      {dialog?.kind === 'remove' ? (
        <RemoveGroupDialog
          session={session}
          tenantId={tenantId}
          settingKey={settingKey}
          group={dialog.group}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDraftState(null);
            queryClient.setQueryData(groupsQuery(session, tenantId, settingKey).queryKey, (old) => old?.filter((one) => one.group._id !== dialog.group._id).map((one, index) => ({ ...one, priority: index + 1 })));
            if (search.group === dialog.group._id) go({ ...search, group: undefined });
          }}
        />
      ) : null}
      {dialog?.kind === 'make' ? <MakeSecurityDialog session={session} tenantId={tenantId} group={dialog.group} onClose={() => setDialog(null)} /> : null}
    </ConsolePage>
  );
}
