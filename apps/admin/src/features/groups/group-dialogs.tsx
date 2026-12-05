import { useMutation } from '@tanstack/react-query';
import type { WorkspaceGroup } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowNotice, FlowTextField } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf } from './feedback';
import { isSecurity } from './group-facts';
import { groupsMessages as m } from './messages';
import { useRefreshGroups } from './queries';

interface GroupDialogProps {
  session: AdminSession;
  tenantId: string;
  group: WorkspaceGroup;
  onClose: () => void;
}

const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Renaming a group, and its description; the address stays. */
export function RenameDialog({ session, tenantId, group, onClose }: GroupDialogProps) {
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? '');
  const [nameError, setNameError] = useState<string>();
  const refresh = useRefreshGroups(tenantId);
  const save = useMutation({
    mutationFn: () => session.admin.tenants.groups.update(group._id, { name: name.trim(), description: description.trim() }),
    onSuccess: async (saved) => {
      notify(saved.name === group.name ? m.rename.described : m.rename.renamed(saved.name, saved.email));
      onClose();
      await refresh();
    },
  });
  const submit = () => {
    if (!name.trim()) return setNameError(m.create.errors.name);
    if (!save.isPending) save.mutate();
  };
  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      icon="pencil"
      title={m.rename.title}
      lede={m.rename.lede(group.email)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isPending={save.isPending} pendingLabel={m.saving} onPress={submit}>
            {m.save}
          </FlowButton>
        </>
      }
    >
      <form
        className="groups-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FlowTextField
          label={m.rename.name}
          value={name}
          onChange={(next) => {
            setName(next);
            setNameError(undefined);
          }}
          maxLength={NAME_MAX}
          error={nameError}
        />
        <FlowTextField label={m.rename.description} labelNote={m.rename.optional} value={description} onChange={setDescription} maxLength={DESCRIPTION_MAX} />
        {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
      </form>
    </ConsoleDialog>
  );
}

/** Deleting a group: what stops working, then the one red button. */
export function DeleteDialog({ session, tenantId, group, onClose, onDeleted }: GroupDialogProps & { onDeleted?: () => void }) {
  const refresh = useRefreshGroups(tenantId);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.groups.remove(group._id),
    onSuccess: async () => {
      notify(m.delete.done(group.name));
      onClose();
      onDeleted?.();
      await refresh();
    },
  });
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || remove.isPending ? undefined : onClose())}
      icon="trash"
      tone="danger"
      title={m.delete.title(group.name)}
      lede={m.delete.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" isPending={remove.isPending} pendingLabel={m.working} onPress={() => remove.mutate()}>
            {m.delete.confirm}
          </FlowButton>
        </>
      }
    >
      <p className="groups-dialog-text">{m.delete.body(group.email, isSecurity(group))}</p>
      {remove.isError ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** Adding the Security label, or why it can't be added yet. */
export function MakeSecurityDialog({ session, tenantId, group, organisation, externalCount, onClose, onReview }: GroupDialogProps & { organisation: string; externalCount: number; onReview: (where: 'members' | 'access') => void }) {
  const refresh = useRefreshGroups(tenantId);
  const save = useMutation({
    mutationFn: () => session.admin.tenants.groups.update(group._id, { labels: [...new Set([...group.labels, 'security' as const])] }),
    onSuccess: async () => {
      notify(m.security.done(group.name));
      onClose();
      await refresh();
    },
  });
  const blocked = externalCount > 0 ? m.security.blockedMembers(group.name, externalCount) : group.allowExternalMembers ? m.security.blockedSetting : null;
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      icon="shield-outline"
      title={m.security.title(group.name)}
      lede={m.security.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          {blocked ? (
            <FlowButton
              variant="primary"
              onPress={() => {
                onClose();
                onReview(externalCount > 0 ? 'members' : 'access');
              }}
            >
              {m.security.review}
            </FlowButton>
          ) : (
            <FlowButton variant="primary" isPending={save.isPending} pendingLabel={m.working} onPress={() => save.mutate()}>
              {m.security.confirm}
            </FlowButton>
          )}
        </>
      }
    >
      <ul className="groups-bullets">
        {m.security.points(organisation).map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      {blocked ? (
        <FlowNotice tone="warning" title={m.security.blockedTitle}>
          {blocked}
        </FlowNotice>
      ) : null}
      {save.isError ? <FlowNotice tone="danger">{failureOf(save.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

