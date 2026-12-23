import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import { AccountDialog, FlowTextField } from '@yahel/ui';
import { useState } from 'react';
import { say } from '../../toasts';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText } from '../page';
import { securityKey } from '../queries';
import { isTooMany, passkeyNameOf } from '../security';
import { passkeysMessages as p } from './messages';

const NAME_MAX = 20;

export interface RenameDialogProps {
  passkey: { credentialId: string; name: string };
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Board 59: a passkey's name, 1 to 20 characters. No "Confirm it's you", as the design has it. Give it a new `key` each
 * time it opens, so it starts from the passkey's name.
 */
export function RenameDialog({ passkey, isOpen, onClose }: RenameDialogProps) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState(passkey.name);
  const [tried, setTried] = useState(false);
  const rename = useMutation({
    mutationFn: (name: string) => security.passkeys.rename(passkey.credentialId, name),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
      onClose();
      say(p.renamed);
    },
  });
  const refused = isApiError(rename.error) && rename.error.status === 422;
  const empty = tried && passkeyNameOf(typed) === null;
  return (
    <AccountDialog
      isOpen={isOpen}
      onClose={onClose}
      tone="primary"
      title={p.renameTitle}
      closeLabel={m.close}
      cancelLabel={m.cancel}
      confirmLabel={m.save}
      pendingLabel={p.saving}
      isPending={rename.isPending}
      error={refused ? null : failureText(rename.error, isTooMany)}
      retryLabel={m.tryAgain}
      onConfirm={() => {
        setTried(true);
        const name = passkeyNameOf(typed);
        if (name) rename.mutate(name);
      }}
      fields={
        <FlowTextField
          label={p.nameLabel}
          value={typed}
          onChange={(value) => {
            setTyped(value.slice(0, NAME_MAX));
            if (rename.isError) rename.reset();
          }}
          maxLength={NAME_MAX}
          autoComplete="off"
          help={p.nameCount(typed.length)}
          error={empty || refused ? p.nameEmpty : undefined}
        />
      }
    >
      <p>{p.renameText}</p>
    </AccountDialog>
  );
}
