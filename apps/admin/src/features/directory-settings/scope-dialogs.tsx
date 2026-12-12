import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DirectorySettingKey, PolicyInheritPreview, PolicyUnitMark, WorkspaceGroup } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { ChangeList, ConfirmDialog } from './dialogs';
import { failureOf } from './failures';
import { directorySettingsMessages } from './messages';
import { directorySettingsKey, inheritPreviewQuery, removePreviewQuery, settingMethods } from './queries';
import { switchChangeRows } from './settings';
import type { ChangeRow, SwitchKey } from './settings';

const m = directorySettingsMessages;

interface Base {
  session: AdminSession;
  tenantId: string;
  onClose: () => void;
}

/** "Use <parent>'s setting for <unit>?": what following the direct parent again changes, then it applies at once. */
export function InheritDialog<Key extends DirectorySettingKey>({ session, tenantId, settingKey, unit, rowsOf, onClose, onDone }: Base & { settingKey: Key; unit: PolicyUnitMark & { parent: NonNullable<PolicyUnitMark['parent']> }; rowsOf: (preview: PolicyInheritPreview<Key>) => ChangeRow[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const preview = useQuery(inheritPreviewQuery(session, tenantId, settingKey, unit.unitId));
  const inherit = useMutation({
    mutationFn: () => settingMethods(session, settingKey).inherit(unit.unitId),
    onSuccess: async () => {
      notify(m.inherit.done(unit.name, unit.parent.name));
      onDone();
      onClose();
      await queryClient.invalidateQueries({ queryKey: directorySettingsKey(tenantId) });
    },
  });
  const rows = preview.data ? rowsOf(preview.data) : [];
  return (
    <ConfirmDialog
      title={m.inherit.title(unit.parent.name, unit.name)}
      confirmLabel={m.inherit.confirm(unit.parent.name)}
      isPending={inherit.isPending}
      isConfirmDisabled={!preview.data}
      problem={inherit.isError ? failureOf(inherit.error) : preview.isError ? failureOf(preview.error) : null}
      onConfirm={() => inherit.mutate()}
      onClose={onClose}
    >
      {preview.data ? (
        <>
          <p className="ds-dialog-text">{m.inherit.text(unit.name, unit.parent.name, preview.data.subUnitCount > 0, rows.length > 0)}</p>
          <ChangeList rows={rows} />
          {rows.length ? null : <p className="ds-dialog-text">{m.inherit.same}</p>}
        </>
      ) : preview.isError ? null : (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton ds-skeleton--small" />
      )}
    </ConfirmDialog>
  );
}

/** "Remove <group>'s setting?": how many members, and per switch how many people get something else; then it comes off the list. */
export function RemoveGroupDialog({ session, tenantId, settingKey, group, onClose, onDone }: Base & { settingKey: SwitchKey; group: { _id: string; name: string }; onDone: () => void }) {
  const queryClient = useQueryClient();
  const preview = useQuery(removePreviewQuery(session, tenantId, settingKey, group._id));
  const remove = useMutation({
    mutationFn: () => settingMethods(session, settingKey).removeGroup(group._id),
    onSuccess: async () => {
      notify(m.unset.done(group.name));
      onDone();
      onClose();
      await queryClient.invalidateQueries({ queryKey: directorySettingsKey(tenantId) });
    },
  });
  const rows = preview.data ? switchChangeRows(settingKey, preview.data.changes).map((row, index) => ({ ...row, label: m.unset.change(row.label, preview.data.changes[index]?.people ?? 0) })) : [];
  return (
    <ConfirmDialog
      title={m.unset.title(group.name)}
      confirmLabel={m.unset.confirm}
      tone="danger"
      isPending={remove.isPending}
      isConfirmDisabled={!preview.data}
      problem={remove.isError ? failureOf(remove.error) : preview.isError ? failureOf(preview.error) : null}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    >
      {preview.data ? (
        <>
          <p className="ds-dialog-text">{m.unset.text(group.name, preview.data.memberCount, rows.length > 0)}</p>
          <ChangeList rows={rows} look="boxes" />
        </>
      ) : preview.isError ? null : (
        <div role="status" aria-label={m.loading} className="ws-skeleton ds-skeleton ds-skeleton--small" />
      )}
    </ConfirmDialog>
  );
}

/** "Make <group> a security group?": its members stay, outside members aren't allowed, and it can't be undone. */
export function MakeSecurityDialog({ session, tenantId, group, onClose }: Base & { group: WorkspaceGroup }) {
  const queryClient = useQueryClient();
  const make = useMutation({
    mutationFn: () => session.admin.tenants.groups.update(group._id, { labels: [...new Set([...group.labels, 'security' as const])] }),
    onSuccess: async () => {
      notify(m.groups.made(group.name));
      onClose();
      await queryClient.invalidateQueries({ queryKey: [...directorySettingsKey(tenantId), 'group-search'] });
    },
  });
  return (
    <ConfirmDialog title={m.groups.makeTitle(group.name)} confirmLabel={m.groups.makeConfirm} isPending={make.isPending} problem={make.isError ? failureOf(make.error) : null} onConfirm={() => make.mutate()} onClose={onClose}>
      <p className="ds-dialog-text">{m.groups.makeText}</p>
    </ConfirmDialog>
  );
}
