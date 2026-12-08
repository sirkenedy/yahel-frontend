import { useMutation } from '@tanstack/react-query';
import type { Building } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowNotice } from '@yahel/ui';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf, resourcesLeft } from './failures';
import { resourcesMessages } from './messages';
import { closeUnless } from './parts';
import { useRefreshResources } from './queries';

const m = resourcesMessages.deleteBuilding;

/** Deleting an empty building. If the server finds resources in it after all, the dialog becomes Can't delete. */
export function DeleteBuildingDialog({ session, tenantId, building, onClose, onBlocked }: { session: AdminSession; tenantId: string; building: Pick<Building, '_id' | 'name'>; onClose: () => void; onBlocked: (resources: number) => void }) {
  const refresh = useRefreshResources(tenantId);
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.buildings.remove(building._id),
    onSuccess: async () => {
      notify(m.done(building.name));
      onClose();
      await refresh();
    },
    onError: (error) => {
      const left = resourcesLeft(error);
      if (left !== null) {
        onBlocked(left);
        void refresh();
      }
    },
  });
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      onOpenChange={closeUnless(remove.isPending, onClose)}
      icon="trash"
      tone="danger"
      title={m.title(building.name)}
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
      <p className="res-dialog-text">{m.body}</p>
      {remove.isError && resourcesLeft(remove.error) === null ? <FlowNotice tone="danger">{failureOf(remove.error)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** A building with resources in it can't be deleted: it says how many, and offers to show them. */
export function CantDeleteBuildingDialog({ building, resources, onClose, onShow }: { building: Pick<Building, 'name'>; resources: number; onClose: () => void; onShow: () => void }) {
  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      icon="lock"
      tone="warning"
      title={m.blockedTitle(building.name)}
      lede={m.blockedLede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" icon="door" onPress={onShow}>
            {m.showResources}
          </FlowButton>
          <FlowButton variant="primary" onPress={onClose}>
            {resourcesMessages.ok}
          </FlowButton>
        </>
      }
    >
      <p className="res-dialog-text">{m.blockedBody(resources, building.name)}</p>
    </ConsoleDialog>
  );
}
