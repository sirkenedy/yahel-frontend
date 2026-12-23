import { AccountChecks, AccountDialog } from '@yahel/ui';
import { useNavigate } from '@tanstack/react-router';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { activityMessages as a } from './messages';

/**
 * "See something you don’t recognise?" (board 69): what securing the account takes, then the checkup with its devices
 * open, as the prototype leads there; in the checkup itself, `onSecure` opens its devices in place.
 */
export function UnfamiliarDialog({ isOpen, onClose, onSecure }: { isOpen: boolean; onClose: () => void; onSecure?: () => void }) {
  const { path } = useSecurity();
  const navigate = useNavigate();
  return (
    <AccountDialog
      isOpen={isOpen}
      onClose={onClose}
      tone="primary"
      title={a.unfamiliar.title}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={a.unfamiliar.confirm}
      onConfirm={() => {
        if (!onSecure) return void navigate({ href: `${path('checkup')}?open=devices` });
        onClose();
        onSecure();
      }}
    >
      <p>{a.unfamiliar.text}</p>
      <AccountChecks items={a.unfamiliar.points} />
    </AccountDialog>
  );
}
