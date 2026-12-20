import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient, PasskeyCreationOptions, PasskeyItem } from '@yahel/api-client';
import { isApiError, passkeyRegistrationOf } from '@yahel/api-client';
import { CHALLENGE_FRESH_FOR, browserPasskeyEnvironment, createPasskey, isConfirmRequired } from '@yahel/auth';
import { AccountCard, AccountDialog, AccountEmpty, AccountItem, AccountNote, AccountPage, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { say } from '../toasts';
import { dayOf, relativeDay } from '../linked-apps/linked-apps';
import { useWithConfirm } from './confirm';
import type { Person } from './confirm';
import { securityMessages as m } from './messages';
import { passkeysQuery, securityKey, summaryQuery } from './queries';
import { isConfirmCancelled } from './security';
import { LoadFailed, Loading, useOnePress } from './states';

const p = m.passkeys;

export interface PasskeysPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  person: Person;
  backHref: string;
  pageTitle: (title: string) => string;
}

/** Each passkey's name: its device's, else "Passkey", numbered when more than one has none, so each can be told apart. */
function namesOf(passkeys: readonly PasskeyItem[]) {
  const many = passkeys.filter((passkey) => !passkey.deviceName).length > 1;
  let unnamed = 0;
  return new Map(passkeys.map((passkey) => [passkey.credentialId, passkey.deviceName ?? (many ? p.numbered((unnamed += 1)) : p.unnamed)]));
}

/** The last sign-in method of an account without a password: the server keeps it (409). */
const isLastSignIn = (error: unknown) => isApiError(error) && error.code === 'PASSKEY_LAST_SIGN_IN_METHOD';

/** What a press of "Create a passkey" came to. `confirmed` and `again`: no challenge was ready, so one is now, for the next press. */
type Created = 'created' | 'cancelled' | 'confirmed' | 'again';

/**
 * Creating a passkey on this device. The browser's prompt opens inside the press, with a challenge fetched ahead (when
 * the page opens, and again after each use): some browsers allow it nowhere else. When the server wants "Confirm it's
 * you" first, the press asks for it, then fetches a challenge for the next press.
 */
function usePasskeyCreation(api: ApiClient, account: string, person: Person) {
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const environment = useMemo(() => browserPasskeyEnvironment(), []);
  const supported = environment.supported && environment.credentials !== undefined;
  const registration = useMemo(() => passkeyRegistrationOf(api), [api]);
  const challenge = useRef<{ options: Promise<PasskeyCreationOptions>; at: number } | null>(null);
  const prepare = useCallback(() => {
    const options = registration.beginForAccount();
    options.catch(() => undefined);
    challenge.current = { options, at: Date.now() };
    return options;
  }, [registration]);
  useEffect(() => {
    if (supported) void prepare();
  }, [supported, prepare]);
  const press = useOnePress();
  const create = useMutation({
    mutationFn: async (): Promise<Created> => {
      const ahead = challenge.current && Date.now() - challenge.current.at < CHALLENGE_FRESH_FOR ? challenge.current.options : null;
      challenge.current = null;
      let options: PasskeyCreationOptions;
      try {
        if (!ahead) throw new Error('No challenge fetched ahead');
        options = await ahead;
      } catch (error) {
        let confirmed = isConfirmRequired(error);
        await withConfirm(() =>
          prepare().catch((failure: unknown) => {
            confirmed ||= isConfirmRequired(failure);
            throw failure;
          }),
        );
        return confirmed ? 'confirmed' : 'again';
      }
      try {
        const made = await createPasskey(options, { address: person.email, name: person.name }, environment);
        if (made.status !== 'created') return 'cancelled';
        await registration.finish(made.challengeToken, made.attestation);
        await queryClient.invalidateQueries({ queryKey: securityKey(account) });
        return 'created';
      } finally {
        void prepare();
      }
    },
    onSuccess: (created) => {
      if (created === 'created') say(p.added);
    },
  });
  const failed = create.isError && !isConfirmCancelled(create.error);
  const ready = create.data === 'confirmed' ? p.createReady : create.data === 'again' ? p.createAgain : null;
  return { supported, failed, ready, isPending: create.isPending, create: () => press(() => create.mutateAsync()) };
}

/** Passkeys (boards 31 and 32): the account's passkeys, creating one on this device and removing one. */
export function PasskeysPage({ api, account, locale, person, backHref, pageTitle }: PasskeysPageProps) {
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const summary = useQuery(summaryQuery(api, account));
  const passkeys = useQuery(passkeysQuery(api, account));
  const [removing, setRemoving] = useState<PasskeyItem | null>(null);
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    document.title = pageTitle(p.title);
  }, [pageTitle]);
  const creation = usePasskeyCreation(api, account, person);
  const hasPassword = summary.data?.password.set;
  const remove = useMutation({
    mutationFn: (passkey: PasskeyItem) => withConfirm(() => api.auth.passkeys.remove(passkey.credentialId)),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      setRemoving(null);
      setRefocus((count) => count + 1);
      say(hasPassword ? p.removedWithPassword : p.removed);
    },
    onError: (error) => {
      if (isConfirmCancelled(error)) remove.reset();
    },
  });
  const now = new Date();
  const list = passkeys.data ?? [];
  const names = namesOf(list);
  const nameOf = (passkey: PasskeyItem) => names.get(passkey.credentialId) ?? p.unnamed;
  // An account without a password signs in with its passkeys: the last one stays until there is another way in.
  const keepLast = hasPassword === false && list.length === 1;
  // With no authenticator app, the last passkey is the second step: removing it turns 2-Step Verification off.
  const turnsOffTwoStep = list.length === 1 && summary.data?.twoStep.on === true && !summary.data.twoStep.methods.includes('totp');

  return (
    <AccountPage title={p.title} lede={p.lede} back={{ href: backHref, label: m.back }} focusKey={refocus}>
      {summary.data ? <AccountNote>{hasPassword ? p.note : p.noteNoPassword}</AccountNote> : null}
      {passkeys.data ? (
        list.length ? (
          <AccountCard title={p.listTitle}>
            {list.map((passkey) => (
              <AccountItem
                key={passkey.credentialId}
                icon="passkey"
                title={nameOf(passkey)}
                detail={keepLast ? `${p.created(dayOf(passkey.createdAt, locale, now), passkey.lastUsedAt ? relativeDay(passkey.lastUsedAt, now, locale) : null)} · ${p.lastOne}` : p.created(dayOf(passkey.createdAt, locale, now), passkey.lastUsedAt ? relativeDay(passkey.lastUsedAt, now, locale) : null)}
                action={
                  <FlowButton
                    variant="round"
                    aria-label={p.remove(nameOf(passkey))}
                    isDisabled={keepLast}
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
      {!creation.supported ? <FlowNotice tone="warning">{p.unsupported}</FlowNotice> : null}
      {creation.failed ? <FlowNotice tone="danger">{p.createFailed}</FlowNotice> : null}
      {creation.ready ? <FlowNotice tone="info">{creation.ready}</FlowNotice> : null}
      {passkeys.data && creation.supported ? (
        <div className="ws-acct-actions">
          <FlowButton variant="primary" icon="plus" isPending={creation.isPending} pendingLabel={p.creating} onPress={creation.create}>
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
        error={!remove.isError ? null : isLastSignIn(remove.error) ? p.lastRefused : m.failed}
        retryLabel={m.tryAgain}
        onConfirm={() => removing && remove.mutate(removing)}
      >
        {removing ? (
          <>
            <p>{p.removeText(nameOf(removing))}</p>
            {turnsOffTwoStep ? <p>{p.turnsOffTwoStep}</p> : null}
          </>
        ) : null}
      </AccountDialog>
    </AccountPage>
  );
}
