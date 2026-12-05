import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isUnitNotEmpty } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { AdminSession } from '../../shared/admin-session';
import type { Unit } from '../../shared/units';
import { notify } from '../../toast';
import { unitsMessages as m } from './messages';
import { refreshUnits } from './queries';
import { isStale, refusalOf } from './refusals';
import type { UnitContents } from './unit-tree';

export interface DeleteUnitDialogProps {
  session: AdminSession;
  tenantId: string;
  unit: Unit;
  onClose: () => void;
  /** The server found the unit isn't empty: what it still has, to say why it can't go. */
  onBlocked: (contents: UnitContents) => void;
}

/** Deleting an empty unit, confirmed first. The server decides whether it is empty, and says what is left when it isn't. */
export function DeleteUnitDialog({ session, tenantId, unit, onClose, onBlocked }: DeleteUnitDialogProps) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => session.admin.tenants.units.remove(unit._id),
    onSuccess: async () => {
      notify(m.remove.done(unit.name));
      onClose();
      await refreshUnits(queryClient, tenantId);
    },
    onError: (failure) => {
      if (isStale(failure, 'delete')) void refreshUnits(queryClient, tenantId);
      if (!isUnitNotEmpty(failure)) return;
      onBlocked({ people: failure.details.people ?? 0, subUnits: failure.details.subUnits ?? [] });
      void refreshUnits(queryClient, tenantId);
    },
  });
  const failure = remove.isError && !isUnitNotEmpty(remove.error) ? refusalOf(remove.error, 'delete') : null;

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || remove.isPending ? undefined : onClose())}
      icon="trash"
      tone="danger"
      title={m.remove.title(unit.name)}
      lede={m.remove.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" isPending={remove.isPending} pendingLabel={m.remove.pending} onPress={() => (remove.isPending ? undefined : remove.mutate())}>
            {m.remove.submit}
          </FlowButton>
        </>
      }
    >
      <div className="units-form">
        <p className="units-text">{m.remove.body(unit.name)}</p>
        {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      </div>
    </ConsoleDialog>
  );
}

export interface CantDeleteDialogProps {
  unit: Unit;
  contents: UnitContents;
  onClose: () => void;
  /** Opens the unit's people, to move them out from here. */
  onMovePeople: () => void;
}

/** Why a unit can't be deleted yet: the people and sub-units still in it, with a way to move the people. */
export function CantDeleteDialog({ unit, contents, onClose, onMovePeople }: CantDeleteDialogProps) {
  const subUnits = contents.subUnits.length;
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open ? undefined : onClose())}
      icon="lock"
      tone="warning"
      title={m.blocked.title(unit.name)}
      lede={m.blocked.lede}
      closeLabel={m.close}
      actions={
        <FlowButton variant="primary" onPress={onClose}>
          {m.ok}
        </FlowButton>
      }
    >
      <ul className="units-blocked">
        {contents.people > 0 ? (
          <li className="units-blocked__item">
            <span className="units-points__icon" aria-hidden="true">
              <FlowIcon name="people" />
            </span>
            <span className="units-blocked__text">
              <strong>{m.blocked.people(contents.people)}</strong>
              <span>{m.blocked.peopleHow}</span>
            </span>
            <FlowButton variant="quiet" size="small" icon="folder-move" onPress={onMovePeople}>
              {m.blocked.movePeople}
            </FlowButton>
          </li>
        ) : null}
        {subUnits > 0 ? (
          <li className="units-blocked__item">
            <span className="units-points__icon" aria-hidden="true">
              <FlowIcon name="folder" />
            </span>
            <span className="units-blocked__text">
              <strong>{m.blocked.subUnits(subUnits, contents.subUnits.map((one) => one.name))}</strong>
              <span>{m.blocked.subUnitsHow(subUnits)}</span>
            </span>
          </li>
        ) : null}
      </ul>
    </ConsoleDialog>
  );
}
