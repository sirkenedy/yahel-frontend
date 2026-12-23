import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { RecoveryMethods } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountIconButton, AccountIntro, AccountItem, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { say } from '../../toasts';
import { useConfirmFirst, useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText, Loaded, SecurityScreen } from '../page';
import { PhoneDialog } from '../phones/phone-dialog';
import { recoveryQuery, securityKey } from '../queries';
import { addedWhen, isTooMany } from '../security';
import { recoveryPhoneMessages as r } from './messages';

/**
 * Recovery phone (boards 16 to 18): the number, changed or added through the phone dialog after "Confirm it's you" and
 * saved straight away with no texted code (owner's decision), or removed.
 */
export function RecoveryPhonePage() {
  const { security, account, path } = useSecurity();
  const recovery = useQuery(recoveryQuery(security, account));
  return (
    <SecurityScreen title={r.title} back={path()}>
      <Loaded query={recovery}>{(data) => <RecoveryPhone phone={data.phone} />}</Loaded>
    </SecurityScreen>
  );
}

function RecoveryPhone({ phone }: { phone: RecoveryMethods['phone'] }) {
  const { security, account, path, locale } = useSecurity();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const editing = useConfirmFirst('recovery-phone');
  const [askingToRemove, setAskingToRemove] = useState(false);
  const remove = useGuardedChange({
    change: 'recovery-phone-remove',
    run: () => security.recovery.removePhone(),
    onSuccess: async () => {
      setAskingToRemove(false);
      await refresh();
      say(r.removedToast);
    },
  });
  const isSet = phone.configured && Boolean(phone.value);
  const confirmFailure = editing.error ? (isTooMany(editing.error) ? m.tooMany : m.confirmFailed) : null;
  const removeFailure = failureText(remove.error, isTooMany);

  return (
    <>
      <AccountIntro illustration="phone">
        <p>{r.lede}</p>
        {isSet ? null : (
          <div>
            <FlowButton icon="plus" isPending={editing.isLeaving} pendingLabel={m.confirming} onPress={editing.ask}>
              {r.add}
            </FlowButton>
          </div>
        )}
      </AccountIntro>
      {confirmFailure ? <FlowNotice tone="danger">{confirmFailure}</FlowNotice> : null}
      {!askingToRemove && removeFailure ? <FlowNotice tone="danger">{removeFailure}</FlowNotice> : null}
      {isSet ? (
        <>
          <AccountCard title={r.yours}>
            <AccountItem
              icon="phone"
              title={phone.value}
              detail={phone.lastUpdatedAt ? r.added(addedWhen(phone.lastUpdatedAt, new Date(), locale)) : undefined}
              action={
                <>
                  <AccountIconButton icon="pencil" label={r.change} isDisabled={editing.isLeaving || remove.isPending} onPress={editing.ask} />
                  <AccountIconButton icon="trash" label={r.remove} isDisabled={editing.isLeaving || remove.isPending} onPress={() => (remove.reset(), setAskingToRemove(true))} />
                </>
              }
            />
          </AccountCard>
          <p className="ws-acct-note">
            {r.alsoTwoStep}{' '}
            <FlowLink href={path('two-step/phones')} size="pill">
              {r.addAsTwoStep}
            </FlowLink>
          </p>
        </>
      ) : null}
      {editing.isOpen ? (
        <PhoneDialog
          title={isSet ? r.updateTitle : r.addTitle}
          intro={r.intro}
          note={r.note}
          confirmText={r.confirmText}
          onClose={editing.close}
          save={(number) => security.recovery.setPhone(number)}
          onSaved={async () => {
            editing.close();
            await refresh();
            say(isSet ? r.updatedToast : r.addedToast);
          }}
          onConfirmAgain={editing.again}
        />
      ) : null}
      <AccountDialog
        isOpen={askingToRemove}
        onClose={() => setAskingToRemove(false)}
        title={r.removeTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={m.remove}
        pendingLabel={r.removing}
        isPending={remove.isPending}
        error={removeFailure}
        retryLabel={m.tryAgain}
        onConfirm={() => remove.send(undefined)}
      >
        <p>{r.removeText}</p>
      </AccountDialog>
    </>
  );
}
