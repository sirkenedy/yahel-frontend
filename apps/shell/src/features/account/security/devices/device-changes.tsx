import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AccountDevice } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { AccountDialog } from '@yahel/ui';
import { say } from '../../toasts';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { securityKey } from '../queries';
import { isTooMany } from '../security';
import { deviceNameOf } from './devices';
import { devicesMessages as d } from './messages';

/** The device can't vouch for itself: "Yes, it was me" is refused from the device that signed in. */
export const isOwnDevice = (error: unknown) => isApiError(error) && error.code === 'SECURITY_EVENT_OWN_DEVICE';

/**
 * Signs a device out after "Confirm it's you" (`device-sign-out`, targeting its client id) and says so. `nameOf` names
 * the device once it settles, from what the page has read; `onSignedOut` hears it done.
 */
export function useSignOutDevice(nameOf: (clientId: string) => string, onSignedOut?: (clientId: string) => void) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const change = useGuardedChange<string>({
    change: 'device-sign-out',
    run: (clientId) => security.devices.signOut(clientId),
    onSuccess: (_, clientId) => {
      say(d.signOut.done(nameOf(clientId)));
      onSignedOut?.(clientId);
      void queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
    },
  });
  return { ...change, failure: failureText(change.error, isTooMany) };
}

/** "Yes, it was me" for a device: no confirm, as it only takes a question away. */
export function useRecogniseDevice(onRecognised?: (device: AccountDevice) => void) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const recognise = useMutation({
    mutationFn: (device: AccountDevice) => security.devices.recognise(device.clientId),
    onSuccess: async (_, device) => {
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
      onRecognised?.(device);
    },
  });
  const failure = recognise.error ? (isOwnDevice(recognise.error) ? d.device.ownDevice : failureText(recognise.error, isTooMany)) : null;
  return { ...recognise, failure };
}

export interface SignOutDeviceDialogProps {
  device: Pick<AccountDevice, 'deviceName'> | null;
  onClose: () => void;
  isPending: boolean;
  error: string | null;
  onConfirm: () => void;
}

/** "Sign out of Windows PC?": the prototype's question before a device is signed out. */
export function SignOutDeviceDialog({ device, onClose, isPending, error, onConfirm }: SignOutDeviceDialogProps) {
  return (
    <AccountDialog
      isOpen={device !== null}
      onClose={onClose}
      title={d.signOut.title(device ? deviceNameOf(device) : '')}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={d.signOut.confirm}
      pendingLabel={d.signOut.pending}
      isPending={isPending}
      error={error}
      retryLabel={m.tryAgain}
      onConfirm={onConfirm}
    >
      <p>{d.signOut.text}</p>
    </AccountDialog>
  );
}
