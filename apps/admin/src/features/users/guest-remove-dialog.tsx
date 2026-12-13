import { ConsoleDialog, FlowButton } from '@yahel/ui';
import { guestsMessages } from './messages';

const m = guestsMessages.remove;

export interface GuestRemoveDialogProps {
  /** The first guest's name, for one; the count says how many. */
  name: string;
  count: number;
  organisation: string;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Remove guests, one or several: what they lose, that their own email isn't touched, and that they can be invited again. */
export function GuestRemoveDialog({ name, count, organisation, isPending, onConfirm, onCancel }: GuestRemoveDialogProps) {
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || isPending ? undefined : onCancel())}
      title={m.title(name, count)}
      lede={m.lede(organisation)}
      icon="trash"
      tone="danger"
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onCancel} isDisabled={isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" isPending={isPending} pendingLabel={m.working} onPress={() => (isPending ? undefined : onConfirm())}>
            {m.confirm(count)}
          </FlowButton>
        </>
      }
    >
      <p>{m.body(count, organisation)}</p>
    </ConsoleDialog>
  );
}
