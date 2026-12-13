import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CustomDirectory, PolicyUnitNode, VisibilityValue } from '@yahel/api-client';
import { isDirectoryInUse } from '@yahel/api-client';
import { Choice, ChoiceGroup, ConsolePage, FlowButton, FlowIcon, FlowNotice, PickList, SaveBar } from '@yahel/ui';
import { useEffect, useRef, useState } from 'react';
import { notify } from '../../toast';
import { GuestsTile, UnitsPanel } from './applies-to';
import { BlockedDialog, ConfirmDialog, LeaveDialog } from './dialogs';
import { DirectoryForm } from './directory-form';
import type { DirectoryDraft } from './directory-form';
import { failureOf, loadFailureOf } from './failures';
import { directorySettingsMessages } from './messages';
import type { DirectorySettingsPageProps } from './overview-page';
import { directoriesQuery, directorySettingsKey, overviewQuery, settingMethods, unitQuery, unitsQuery } from './queries';
import { InheritDialog } from './scope-dialogs';
import { ScopeLayout } from './scope-layout';
import { CardAction, CardHead, CardNote } from './setting-card';
import { canUseParent, DIRECTORY_NAME_LIMIT, DIRECTORY_SEARCH_FROM, findDirectories, groupNames, sameVisibility, unitTag, usedByText, visibilityIntro, visibilityWord, willGetOwn } from './settings';
import { useLeaveGuard } from './use-leave-guard';
import './directory-settings.css';

const m = directorySettingsMessages;
const v = m.visibility;

export interface VisibilityPageProps extends DirectorySettingsPageProps {
  search: { unit?: string };
  onSearch: (search: { unit?: string }) => void;
}

type Dialog = { kind: 'inherit' } | { kind: 'turn-on' } | { kind: 'delete'; directory: CustomDirectory } | { kind: 'blocked'; directory: CustomDirectory; units: string[] } | null;

/**
 * Visibility: who people in each unit can find. No one, everyone, or only the members of a custom directory's groups.
 * The choice waits for Save; creating, editing and deleting a directory, and turning contact sharing on, apply at once.
 */
export function VisibilityPage({ session, tenantId, organisation, slot, crumbs, crumbsLabel, search, onSearch }: VisibilityPageProps) {
  const queryClient = useQueryClient();
  const units = useQuery(unitsQuery(session, tenantId, 'visibility'));
  const overview = useQuery(overviewQuery(session, tenantId));
  const directories = useQuery(directoriesQuery(session, tenantId));
  const root = units.data?.find((unit) => unit.isRoot) ?? null;
  const unitId = search.unit && units.data?.some((unit) => unit._id === search.unit) ? search.unit : (root?._id ?? null);
  const unit = useQuery({ ...unitQuery(session, tenantId, 'visibility', unitId ?? ''), enabled: Boolean(unitId) });
  const unitData = unit.data && unit.data.unit._id === unitId ? unit.data : null;
  const saved = unitData?.value ?? null;

  const [draftState, setDraftState] = useState<{ unitId: string; value: VisibilityValue } | null>(null);
  const draft = draftState && draftState.unitId === unitId ? draftState.value : null;
  const shown = draft ?? saved;
  const dirty = Boolean(saved && draft && !sameVisibility(saved, draft));
  const invalid = shown?.mode === 'custom' && !shown.directory;
  const [listOpen, setListOpen] = useState(false);
  const [listQuery, setListQuery] = useState('');
  const [form, setForm] = useState<DirectoryDraft | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const box = useRef<HTMLDivElement>(null);
  const reset = () => {
    setDraftState(null);
    setForm(null);
    setListOpen(false);
    setListQuery('');
  };
  const leave = useLeaveGuard(dirty || Boolean(form), reset);
  const all = directories.data ?? [];
  const setDraft = (value: VisibilityValue) => {
    if (!unitId || !saved) return;
    setDraftState(sameVisibility(value, saved) ? null : { unitId, value });
  };
  // Choosing a custom directory opens its list (or the form) right under the choice; keep it in view.
  const reveal = () =>
    requestAnimationFrame(() => {
      const element = box.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      if (rect.top < 80 || rect.bottom > window.innerHeight - 40) element.scrollIntoView({ block: rect.height > window.innerHeight - 160 ? 'start' : 'center' });
    });
  useEffect(() => {
    if (listOpen || form) reveal();
  }, [listOpen, form]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: directorySettingsKey(tenantId) });
  const save = useMutation({
    mutationFn: (value: VisibilityValue) => settingMethods(session, 'visibility').setUnit(unitId ?? '', value),
    onSuccess: async (answer) => {
      notify(m.savedFor(answer.unit.name));
      queryClient.setQueryData(unitQuery(session, tenantId, 'visibility', answer.unit._id).queryKey, answer);
      reset();
      await refresh();
    },
    onError: (error) => notify(failureOf(error), 'danger'),
  });
  const turnOn = useMutation({
    mutationFn: () => session.admin.tenants.directorySettings.updateSharing({ contactSharing: true }),
    onSuccess: async (sharing) => {
      notify(v.turnedOn(organisation));
      queryClient.setQueryData(overviewQuery(session, tenantId).queryKey, (old) => (old ? { ...old, sharing } : old));
      setDialog(null);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (directory: CustomDirectory) => session.admin.tenants.customDirectories.remove(directory._id),
    onSuccess: async (_, directory) => {
      notify(m.remove.done(directory.name));
      setDialog(null);
      if (draft?.directory === directory._id && unitId) setDraftState({ unitId, value: { mode: 'custom', directory: null } });
      queryClient.setQueryData(directoriesQuery(session, tenantId).queryKey, (old) => old?.filter((one) => one._id !== directory._id));
      await refresh();
    },
    onError: (error, directory) => {
      if (isDirectoryInUse(error)) setDialog({ kind: 'blocked', directory, units: Array.isArray(error.details.units) ? error.details.units.map((one) => one.name) : directory.usedBy.map((one) => one.name) });
    },
  });

  const current: PolicyUnitNode | null = unitData?.unit ?? (units.data ?? []).find((one) => one._id === unitId) ?? null;
  const selected = shown?.mode === 'custom' && shown.directory ? (all.find((one) => one._id === shown.directory) ?? null) : null;
  const options = findDirectories(all, listQuery);
  const pickMode = (mode: VisibilityValue['mode']) => {
    if (!saved || !shown) return;
    if (mode !== 'custom') {
      setDraft({ mode, directory: null });
      setListOpen(false);
      setForm(null);
      return;
    }
    if (shown.mode === 'custom') return;
    const next: VisibilityValue = { mode: 'custom', directory: saved.mode === 'custom' ? (saved.directory ?? null) : null };
    setDraft(next);
    setListQuery('');
    if (!next.directory) {
      if (all.length) setListOpen(true);
      else setForm({ id: null, name: '', groups: [] });
    }
  };
  const words = m.scoped.visibility;
  const failed = units.isError || overview.isError || directories.isError || unit.isError;
  const failure = loadFailureOf(units.error, overview.error, directories.error, unit.error);

  let card = null;
  if (current && shown && saved) {
    const parent = current.parent;
    const tag = unitTag(current, organisation);
    card = (
      <div className="ds-card ds-setting-card" data-busy={save.isPending || undefined}>
        <CardHead
          title={current.name}
          tags={[tag]}
          intro={visibilityIntro(current, organisation, saved?.mode)}
          action={parent && canUseParent(current) ? <CardAction icon="undo" onPress={() => leave.guard(() => setDialog({ kind: 'inherit' }))}>{m.card.useParent(parent.name)}</CardAction> : undefined}
        />
        {overview.data && !overview.data.sharing.contactSharing ? (
          <CardNote tone="warning" icon="warning" title={v.sharingOffTitle} action={{ label: v.turnOn, onPress: () => setDialog({ kind: 'turn-on' }) }}>
            {v.sharingOffText(organisation)}
          </CardNote>
        ) : null}
        <div className="ds-modes">
          <span className="ds-label" aria-hidden="true">
            {v.whoTheyFind}
          </span>
          <ChoiceGroup label={v.whoTheyFind} value={shown.mode} onChange={pickMode}>
            {v.modes(current.name, organisation).map((mode) => (
              <Choice key={mode.value} value={mode.value} detail={mode.about}>
                {mode.label}
              </Choice>
            ))}
          </ChoiceGroup>
          {shown.mode === 'custom' ? (
            <div className="ds-dirbox" ref={box}>
              {form ? (
                <DirectoryForm
                  key={form.id ?? 'new'}
                  session={session}
                  tenantId={tenantId}
                  start={form}
                  directories={all}
                  onCancel={() => {
                    setForm(null);
                    if (invalid && all.length) setListOpen(true);
                  }}
                  onSaved={(directory) => {
                    setForm(null);
                    queryClient.setQueryData(directoriesQuery(session, tenantId).queryKey, (old) => [...(old ?? []).filter((one) => one._id !== directory._id), directory].sort((a, b) => a.name.localeCompare(b.name)));
                    if (form.id) notify(m.form.updated(directory.name));
                    else {
                      notify(m.form.created(directory.name));
                      setDraft({ mode: 'custom', directory: directory._id });
                    }
                    void refresh();
                  }}
                />
              ) : (
                <>
                  <PickList
                    label={v.directory}
                    placeholder={v.chooseDirectory}
                    selected={selected ? { id: selected._id, name: selected.name, detail: groupNames(selected) } : null}
                    isOpen={listOpen}
                    onOpenChange={(open) => {
                      setListOpen(open);
                      setListQuery('');
                    }}
                    options={options.map((one) => ({ id: one._id, name: one.name, detail: groupNames(one), note: usedByText(one) }))}
                    onSelect={(id) => {
                      setDraft({ mode: 'custom', directory: id });
                      setListOpen(false);
                      setListQuery('');
                    }}
                    listLabel={v.directories}
                    search={all.length > DIRECTORY_SEARCH_FROM ? { label: v.searchDirectories, placeholder: v.searchCount(all.length), value: listQuery, onChange: setListQuery } : undefined}
                    noMatch={listQuery.trim() && !options.length ? v.noMatch(listQuery.trim()) : null}
                    action={{
                      label: listQuery.trim() && !options.length ? v.createNamed(listQuery.trim().slice(0, DIRECTORY_NAME_LIMIT)) : v.createNew,
                      onPress: () => {
                        setForm({ id: null, name: listQuery.trim() && !options.length ? listQuery.trim().slice(0, DIRECTORY_NAME_LIMIT) : '', groups: [] });
                        setListOpen(false);
                        setListQuery('');
                      },
                    }}
                  />
                  {selected && !listOpen ? (
                    <div className="ds-dirmeta">
                      {usedByText(selected) ? <span className="ds-dirmeta__used">{usedByText(selected)}</span> : null}
                      <span className="ds-dirmeta__actions">
                        <button type="button" className="ds-inline" onClick={() => setForm({ id: selected._id, name: selected.name, groups: [...selected.groups] })}>
                          {v.editDirectory}
                        </button>
                        <button type="button" className="ds-inline" data-danger aria-label={v.deleteDirectoryLabel(selected.name)} onClick={() => setDialog({ kind: 'delete', directory: selected })}>
                          {v.deleteDirectory}
                        </button>
                      </span>
                    </div>
                  ) : null}
                  {invalid && !listOpen ? (
                    <p className="ds-need" role="alert">
                      <FlowIcon name="info" />
                      <span>{v.needDirectory}</span>
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <ConsolePage crumbs={crumbs} crumbsLabel={crumbsLabel} back={{ href: `/u/${slot}/directory-settings`, label: m.back }} title={words.title} lede={words.lede}>
      {failed ? (
        <FlowNotice tone="danger" actions={<FlowButton onPress={() => void queryClient.refetchQueries({ queryKey: directorySettingsKey(tenantId), type: 'active' })}>{m.tryAgain}</FlowButton>}>
          {failure}
        </FlowNotice>
      ) : !units.data ? (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />
      ) : (
        <ScopeLayout
          panel={<UnitsPanel units={units.data} selected={unitId} organisation={organisation} onPick={(id) => {
                setSheetOpen(false);
                onSearch({ unit: id });
              }} />}
          current={current?.name ?? ''}
          kind={m.appliesTo.kindUnit}
          leading={current ? <GuestsTile unit={current} /> : null}
          isSheetOpen={sheetOpen}
          onSheetOpenChange={setSheetOpen}
        >
          {card ?? <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton" />}
          {dirty && !invalid && shown && current ? (
            <SaveBar
              label={m.save.label}
              status={[m.save.count(1), ...(willGetOwn(current) ? [m.save.willOwn(current.name)] : [])].join(' · ')}
              isSaving={save.isPending}
              savingLabel={m.save.saving}
              discardLabel={m.save.discard}
              saveLabel={willGetOwn(current) ? m.save.saveFor(current.name) : m.save.save}
              onDiscard={reset}
              onSave={() => (save.isPending ? undefined : save.mutate(shown))}
            />
          ) : null}
        </ScopeLayout>
      )}
      <LeaveDialog isOpen={leave.isAsking} text={m.leave.visibility(current?.name ?? '')} onKeep={leave.keep} onDiscard={leave.discard} />
      {dialog?.kind === 'inherit' && current?.parent ? (
        <InheritDialog
          session={session}
          tenantId={tenantId}
          settingKey="visibility"
          unit={{ ...current, parent: current.parent }}
          rowsOf={(preview) => (sameVisibility(preview.value, preview.parentValue) ? [] : [{ label: m.inherit.whoTheyFind, from: visibilityWord(preview.value, all, organisation), to: visibilityWord(preview.parentValue, all, organisation) }])}
          onClose={() => setDialog(null)}
          onDone={reset}
        />
      ) : null}
      {dialog?.kind === 'turn-on' ? (
        <ConfirmDialog title={v.turnOnTitle(organisation)} confirmLabel={v.turnOnConfirm} isPending={turnOn.isPending} problem={turnOn.isError ? failureOf(turnOn.error) : null} onConfirm={() => turnOn.mutate()} onClose={() => setDialog(null)}>
          <p className="ds-dialog-text">{v.turnOnText}</p>
        </ConfirmDialog>
      ) : null}
      {dialog?.kind === 'delete' ? (
        dialog.directory.usedBy.length ? (
          <BlockedDialog title={m.remove.blockedTitle(dialog.directory.name)} text={m.remove.blockedText(dialog.directory.usedBy.map((one) => one.name))} onClose={() => setDialog(null)} />
        ) : (
          <ConfirmDialog
            title={m.remove.title(dialog.directory.name)}
            confirmLabel={m.remove.confirm}
            tone="danger"
            isPending={remove.isPending}
            problem={remove.isError && !isDirectoryInUse(remove.error) ? failureOf(remove.error) : null}
            onConfirm={() => remove.mutate(dialog.directory)}
            onClose={() => setDialog(null)}
          >
            <p className="ds-dialog-text">{m.remove.text}</p>
          </ConfirmDialog>
        )
      ) : null}
      {dialog?.kind === 'blocked' ? <BlockedDialog title={m.remove.blockedTitle(dialog.directory.name)} text={m.remove.blockedText(dialog.units)} onClose={() => setDialog(null)} /> : null}
    </ConsolePage>
  );
}
