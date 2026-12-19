import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient, PasskeyItem } from '@yahel/api-client';
import { passkeyRegistrationOf } from '@yahel/api-client';
import { browserPasskeyEnvironment, createPasskey } from '@yahel/auth';
import { AccountCard, AccountDialog, AccountEmpty, AccountItem, AccountNote, AccountPage, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useEffect, useState } from 'react';
import { say } from '../toasts';
import { dayOf, relativeDay } from '../linked-apps/linked-apps';
import { useWithConfirm } from './confirm';
import type { Person } from './confirm';
import { securityMessages as m } from './messages';
import { passkeysQuery, securityKey } from './queries';
import { isConfirmCancelled } from './security';
import { LoadFailed, Loading } from './states';

export interface PasskeysPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  person: Person;
  backHref: string;
  pageTitle: (title: string) => string;
}

const nameOf = (passkey: PasskeyItem) => passkey.deviceName ?? m.passkeys.unnamed;

/** Passkeys (boards 31 and 32): the account's passkeys, creating one on this device and removing one. */
export function PasskeysPage({ api, account, locale, person, backHref, pageTitle }: PasskeysPageProps) {
  const p = m.passkeys;
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const passkeys = useQuery(passkeysQuery(api, account));
  const [removing, setRemoving] = useState<PasskeyItem | null>(null);
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    document.title = pageTitle(p.title);
  }, [pageTitle, p.title]);
  const environment = browserPasskeyEnvironment();
  const supported = environment.supported && environment.credentials !== undefined;
  const settle = () => queryClient.invalidateQueries({ queryKey: securityKey(account) });

  const create = useMutation({
    mutationFn: async () => {
      const registration = passkeyRegistrationOf(api);
      const options = await withConfirm(() => registration.beginForAccount());
      const made = await createPasskey(options, { address: person.email, name: person.name }, environment);
      if (made.status !== 'created') return false;
      await registration.finish(made.challengeToken, made.attestation);
      return true;
    },
    onSuccess: async (created) => {
      if (!created) return;
      await settle();
      say(p.added);
    },
  });
  const remove = useMutation({
    mutationFn: (passkey: PasskeyItem) => withConfirm(() => api.auth.passkeys.remove(passkey.credentialId)),
    onSuccess: async () => {
      await settle();
      setRemoving(null);
      setRefocus((count) => count + 1);
      say(p.removed);
    },
    onError: (error) => {
      if (isConfirmCancelled(error)) remove.reset();
    },
  });
  const createFailed = create.isError && !isConfirmCancelled(create.error);
  const now = new Date();

  return (
    <AccountPage title={p.title} lede={p.lede} back={{ href: backHref, label: m.back }} focusKey={refocus}>
      <AccountNote>{p.note}</AccountNote>
      {passkeys.data ? (
        passkeys.data.length ? (
          <AccountCard title={p.listTitle}>
            {passkeys.data.map((passkey) => (
              <AccountItem
                key={passkey.credentialId}
                icon="passkey"
                title={nameOf(passkey)}
                detail={p.created(dayOf(passkey.createdAt, locale), passkey.lastUsedAt ? relativeDay(passkey.lastUsedAt, now, locale) : null)}
                action={
                  <FlowButton
                    variant="round"
                    aria-label={p.remove(nameOf(passkey))}
                    onPress={() => {
                      remove.reset();
                      setRemoving(passkey);
                    }}
                  >
                    <FlowIcon name="trash" />
                  </FlowButton>
                }
              />
            ))}
          </AccountCard>
        ) : (
          <AccountEmpty icon="passkey" title={p.noneTitle}>
            {p.noneLede}
          </AccountEmpty>
        )
      ) : passkeys.isPending ? (
        <Loading />
      ) : (
        <LoadFailed onRetry={() => void passkeys.refetch()} />
      )}
      {!supported ? <FlowNotice tone="warning">{p.unsupported}</FlowNotice> : null}
      {createFailed ? <FlowNotice tone="danger">{p.createFailed}</FlowNotice> : null}
      {passkeys.data && supported ? (
        <div className="ws-acct-actions">
          <FlowButton variant="primary" icon="plus" isPending={create.isPending} pendingLabel={p.creating} onPress={() => create.mutate()}>
            {p.create}
          </FlowButton>
        </div>
      ) : null}
      <AccountDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        title={p.removeTitle}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={p.removeConfirm}
        pendingLabel={p.removing}
        isPending={remove.isPending}
        error={remove.isError ? m.failed : null}
        retryLabel={m.tryAgain}
        onConfirm={() => removing && remove.mutate(removing)}
      >
        {removing ? p.removeText(nameOf(removing)) : null}
      </AccountDialog>
    </AccountPage>
  );
}
