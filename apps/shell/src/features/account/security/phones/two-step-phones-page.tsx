import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { SecuritySummary, TwoStepPhone } from '@yahel/api-client';
import { AccountCard, AccountCardSection, AccountDialog, AccountIconButton, AccountIntro, AccountItem, FlowButton, FlowLink, FlowNotice } from '@yahel/ui';
import { useState } from 'react';
import { say } from '../../toasts';
import { useConfirmFirst, useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { failureText, Loaded, SecurityScreen } from '../page';
import { securityKey, summaryQuery } from '../queries';
import { isLastStep, isTooMany, readyFromOf } from '../security';
import { phonesMessages as p } from './messages';
import { PhoneDialog } from './phone-dialog';

const hasCode = (error: unknown, code: string) => isApiError(error) && error.code === code;
const failureOf = (error: unknown) => failureText(error, isTooMany);

/** 2-Step Verification phones (boards 72 to 76): the number used first, the others, adding one and the 2-Step switch. */
export function TwoStepPhonesPage() {
  const { security, account, path } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  return (
    <SecurityScreen title={p.title} back={path('two-step')}>
      <Loaded query={summary}>{(data) => <Phones summary={data} />}</Loaded>
    </SecurityScreen>
  );
}

function Phones({ summary }: { summary: SecuritySummary }) {
  const { security, account } = useSecurity();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const { on } = summary.twoStep;
  const adding = useConfirmFirst('phone-add', { secondStep: on });
  const phones = summary.twoStep.phones;
  return (
    <>
      {phones.length ? <PhoneList summary={summary} onAdd={adding.ask} isLeaving={adding.isLeaving} /> : <NoPhones onAdd={adding.ask} isLeaving={adding.isLeaving} />}
      {adding.error ? <FlowNotice tone="danger">{isTooMany(adding.error) ? m.tooMany : m.confirmFailed}</FlowNotice> : null}
      {adding.isOpen ? (
        <PhoneDialog
          {...p.dialog}
          onClose={adding.close}
          save={(phone) => security.twoStep.phones.add(phone)}
          onSaved={async (shown) => {
            adding.close();
            await refresh();
            say(p.added(shown));
          }}
          onConfirmAgain={adding.again}
          refusalOf={(error) => (hasCode(error, 'TWO_STEP_PHONE_ALREADY_ADDED') ? p.exists : hasCode(error, 'TWO_STEP_PHONE_LIMIT_REACHED') ? p.limit : null)}
        />
      ) : null}
    </>
  );
}

function NoPhones({ onAdd, isLeaving }: { onAdd: () => void; isLeaving: boolean }) {
  return (
    <AccountIntro illustration="phone">
      <p>{p.lede}</p>
      <div>
        <FlowButton icon="plus" isPending={isLeaving} pendingLabel={m.confirming} onPress={onAdd}>
          {p.addPhone}
        </FlowButton>
      </div>
    </AccountIntro>
  );
}

function PhoneList({ summary, onAdd, isLeaving }: { summary: SecuritySummary; onAdd: () => void; isLeaving: boolean }) {
  const { security, account, path, locale } = useSecurity();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const { on, phones } = summary.twoStep;
  const [removing, setRemoving] = useState<TwoStepPhone | null>(null);
  const numberOf = (id: string) => phones.find((phone) => phone.id === id)?.phone ?? '';

  const turnOn = useGuardedChange({
    change: 'two-step-on',
    run: () => security.twoStep.on(),
    onSuccess: async () => {
      await refresh();
      say(p.turnedOn);
    },
  });
  const remove = useGuardedChange<string>({
    change: 'phone-remove',
    secondStep: on,
    run: (id) => security.twoStep.phones.remove(id),
    onSuccess: async (_, id) => {
      const phone = phones.find((one) => one.id === id);
      setRemoving(null);
      await refresh();
      say(phone && isLastStep(summary, phone) ? p.removedAndOff : p.removed);
    },
  });
  const makeFirst = useGuardedChange<string>({
    change: 'phone-first',
    secondStep: on,
    run: (id) => security.twoStep.phones.makeFirst(id),
    onSuccess: async (_, id) => {
      await refresh();
      say(p.nowFirst(numberOf(id)));
    },
  });

  const first = phones.find((phone) => phone.first) ?? phones[0];
  const others = phones.filter((phone) => phone !== first);
  const busy = remove.isPending || makeFirst.isPending;
  const row = (phone: TwoStepPhone, canBeFirst: boolean) => (
    <AccountItem
      key={phone.id}
      icon="phone"
      title={phone.phone}
      detail={p.byText}
      note={phone.usable ? undefined : { icon: 'check-circle', text: p.readyFrom(readyFromOf(phone.usableAt, locale)) }}
      action={
        <>
          {canBeFirst ? <AccountIconButton icon="arrow-up" label={p.useFirst(phone.phone)} isDisabled={busy} onPress={() => makeFirst.send(phone.id)} /> : null}
          <AccountIconButton icon="trash" label={p.remove(phone.phone)} isDisabled={busy} onPress={() => (remove.reset(), setRemoving(phone))} />
        </>
      }
    />
  );
  const turnOnFailure = turnOn.error ? (hasCode(turnOn.error, 'TWO_STEP_NEEDS_A_STEP') ? p.notReadyYet : failureOf(turnOn.error)) : null;
  // A change that ran by itself on the way back from confirming has no dialog to tell its failure in.
  const pageFailure = failureOf(makeFirst.error) ?? (removing ? null : failureOf(remove.error));

  return (
    <>
      {on ? null : (
        <AccountCard>
          <AccountItem
            icon="shield"
            title={p.turnOnTitle}
            detail={p.turnOnText}
            action={
              <FlowButton variant="primary" size="small" isPending={turnOn.isPending} pendingLabel={p.turningOn} onPress={() => turnOn.send(undefined)}>
                {p.turnOn}
              </FlowButton>
            }
          />
          {turnOnFailure ? <FlowNotice tone="danger">{turnOnFailure}</FlowNotice> : null}
        </AccountCard>
      )}
      <p>
        {p.listLede}{' '}
        <FlowLink href={path('recovery-phone')} size="pill">
          {p.manageRecovery}
        </FlowLink>
      </p>
      {pageFailure ? <FlowNotice tone="danger">{pageFailure}</FlowNotice> : null}
      <AccountCard>
        {first ? <AccountCardSection title={p.firstTitle}>{row(first, false)}</AccountCardSection> : null}
        {others.length ? <AccountCardSection title={p.othersTitle}>{others.map((phone) => row(phone, true))}</AccountCardSection> : null}
        <div className="ws-acct-actions" data-start>
          <FlowButton icon="plus" isPending={isLeaving} pendingLabel={m.confirming} onPress={onAdd}>
            {p.addBackup}
          </FlowButton>
        </div>
      </AccountCard>
      <AccountDialog
        isOpen={removing !== null}
        onClose={() => setRemoving(null)}
        title={p.removeTitle(removing?.phone ?? '')}
        closeLabel={m.close}
        cancelLabel={m.cancel}
        confirmLabel={m.remove}
        pendingLabel={p.removing}
        isPending={remove.isPending}
        error={failureOf(remove.error)}
        retryLabel={m.tryAgain}
        onConfirm={() => removing && remove.send(removing.id)}
      >
        <p>{p.removeText}</p>
        {removing && isLastStep(summary, removing) ? <FlowNotice tone="warning">{p.lastStep}</FlowNotice> : null}
      </AccountDialog>
    </>
  );
}
