import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { SecuritySummary } from '@yahel/api-client';
import { AccountCard, AccountDialog, AccountGroup, AccountIntro, AccountItem, AccountRow, AccountRows, FlowButton, FlowIcon, FlowLink, FlowLinkCard, FlowNotice } from '@yahel/ui';
import type { FlowIconName } from '@yahel/ui';
import { useState } from 'react';
import { dayOf } from '../../linked-apps/linked-apps';
import { say } from '../../toasts';
import { useGuardedChange } from '../confirm';
import { useSecurity } from '../context';
import { securityMessages as m } from '../messages';
import { Loaded, SecurityScreen } from '../page';
import { securityKey, summaryQuery } from '../queries';
import type { SecurityPage } from '../security';
import { isTooMany } from '../security';
import { twoStepMessages as t } from './messages';

const isRequiredByOrganisation = (error: unknown) => isApiError(error) && error.code === 'TWO_STEP_REQUIRED_BY_ORGANISATION';
const failureOf = (error: unknown) => (!error ? null : isRequiredByOrganisation(error) ? t.requiredByOrganisation : isTooMany(error) ? m.tooMany : m.failed);

/** 2-Step Verification (boards 46 to 50): its switch and the second steps behind it, each with its own page. */
export function TwoStepPage() {
  const { security, account, path } = useSecurity();
  const summary = useQuery(summaryQuery(security, account));
  return (
    <SecurityScreen title={t.title} back={path()}>
      <Loaded query={summary}>{(data) => <Hub summary={data} />}</Loaded>
    </SecurityScreen>
  );
}

function Hub({ summary }: { summary: SecuritySummary }) {
  const { security, account, locale } = useSecurity();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'need' | 'now-on' | 'off' | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: securityKey(account) }, { cancelRefetch: false });
  const turnOn = useGuardedChange({
    change: 'two-step-on',
    run: () => security.twoStep.on(),
    onSuccess: async () => {
      await refresh();
      setDialog('now-on');
    },
  });
  const turnOff = useGuardedChange({
    change: 'two-step-off',
    secondStep: true,
    run: () => security.twoStep.off(),
    onSuccess: async () => {
      setDialog(null);
      await refresh();
      say(t.turnedOff);
    },
  });
  const { twoStep } = summary;
  return (
    <>
      {twoStep.on ? (
        <AccountCard>
          <AccountItem
            icon="shield-check"
            iconTone="success"
            title={t.onTitle}
            detail={t.onSince(twoStep.onSince ? sinceDay(twoStep.onSince, locale) : t.today)}
            action={
              <FlowButton variant="destructive" size="small" onPress={() => setDialog('off')}>
                {t.turnOff}
              </FlowButton>
            }
          />
        </AccountCard>
      ) : (
        <AccountIntro illustration="shield">
          <p>{t.intro}</p>
          <p>{t.trusted}</p>
        </AccountIntro>
      )}
      {!dialog && failureOf(turnOff.error) ? <FlowNotice tone="danger">{failureOf(turnOff.error)}</FlowNotice> : null}
      <SecondSteps summary={summary} />
      {twoStep.on ? null : (
        <div className="ws-acct-actions" data-start>
          {turnOn.error ? <FlowNotice tone="danger">{failureOf(turnOn.error)}</FlowNotice> : null}
          <FlowButton variant="primary" icon="shield" isPending={turnOn.isPending} pendingLabel={t.turningOn} onPress={() => (twoStep.methods.length ? turnOn.send(undefined) : setDialog('need'))}>
            {t.turnOn}
          </FlowButton>
        </div>
      )}
      <NeedAStep isOpen={dialog === 'need'} onClose={() => setDialog(null)} />
      <NowOn isOpen={dialog === 'now-on'} hasCodes={summary.backupCodes.left > 0} onClose={() => setDialog(null)} />
      <AccountDialog
        isOpen={dialog === 'off'}
        onClose={() => {
          setDialog(null);
          turnOff.reset();
        }}
        title={t.offTitle}
        closeLabel={m.close}
        cancelLabel={t.keepOn}
        confirmLabel={t.turnOff}
        pendingLabel={t.turningOff}
        isPending={turnOff.isPending}
        error={failureOf(turnOff.error)}
        retryLabel={m.tryAgain}
        onConfirm={() => turnOff.send(undefined)}
      >
        <p>{t.offText}</p>
      </AccountDialog>
    </>
  );
}

/** "On since today", or the day it was turned on. */
const sinceDay = (iso: string, locale: string | null) => {
  const day = dayOf(iso, locale, new Date());
  return dayOf(new Date().toISOString(), locale, new Date()) === day ? t.today : day;
};

function SecondSteps({ summary }: { summary: SecuritySummary }) {
  const { path } = useSecurity();
  const { twoStep, passkeys, backupCodes } = summary;
  const firstPhone = twoStep.phones.find((phone) => phone.first) ?? twoStep.phones[0];
  const hasApp = twoStep.methods.includes('totp');
  const rows: { page: SecurityPage; icon: FlowIconName; title: string; detail: string; set: boolean }[] = [
    { page: 'passkeys', icon: 'passkey', title: t.passkeys, detail: passkeys.count ? t.passkeyCount(passkeys.count) : t.addPasskey, set: passkeys.count > 0 },
    // There is no Yahel phone app yet, so no phone gets prompts: the page explains, and is never "set".
    { page: 'two-step/prompt', icon: 'phone-check', title: t.prompt, detail: t.promptNone, set: true },
    { page: 'two-step/authenticator', icon: 'qr', title: t.authenticator, detail: hasApp ? t.authenticatorOn : t.addAuthenticator, set: hasApp },
    { page: 'two-step/phones', icon: 'phone-message', title: t.phones, detail: firstPhone ? t.phoneList(firstPhone.phone, twoStep.phones.length - 1) : t.addPhone, set: Boolean(firstPhone) },
    { page: 'two-step/backup-codes', icon: 'codes', title: t.backupCodes, detail: backupCodes.left ? t.codesLeft(backupCodes.left) : t.getBackupCodes, set: backupCodes.left > 0 },
  ];
  return (
    <AccountGroup title={t.stepsTitle} lede={t.stepsLede}>
      <AccountRows label={t.stepsTitle}>
        {rows.map((row) => (
          <AccountRow key={row.page} href={path(row.page)} tile={<FlowIcon name={row.icon} />} title={row.title} detail={row.detail} trailing={row.set ? 'chevron' : 'add'} />
        ))}
      </AccountRows>
    </AccountGroup>
  );
}

/** Board 47: turning on needs a second step; each choice opens its page. */
function NeedAStep({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { path } = useSecurity();
  const choices: { page: SecurityPage; icon: FlowIconName; title: string; text: string }[] = [
    { page: 'passkeys', icon: 'passkey', ...t.needPasskey },
    { page: 'two-step/authenticator', icon: 'qr', ...t.needAuthenticator },
    { page: 'two-step/phones', icon: 'phone-message', ...t.needPhone },
  ];
  return (
    <AccountDialog isOpen={isOpen} onClose={onClose} title={t.needTitle} closeLabel={m.close} confirmLabel={t.notNow} tone="quiet" onConfirm={onClose}>
      <p>{t.needText}</p>
      <div className="ws-acct-choices">
        {choices.map((choice) => (
          <FlowLinkCard key={choice.page} href={path(choice.page)} icon={<FlowIcon name={choice.icon} />} title={choice.title}>
            {choice.text}
          </FlowLinkCard>
        ))}
      </div>
    </AccountDialog>
  );
}

/** Board 49: it is on now; backup codes are suggested when there are none. */
function NowOn({ isOpen, hasCodes, onClose }: { isOpen: boolean; hasCodes: boolean; onClose: () => void }) {
  const { path } = useSecurity();
  return (
    <AccountDialog isOpen={isOpen} onClose={onClose} tone="primary" title={t.nowOnTitle} closeLabel={m.close} confirmLabel={m.done} onConfirm={onClose}
      secondary={
        hasCodes ? null : (
          <FlowLink href={path('two-step/backup-codes')} variant="quiet">
            {t.getBackupCodes}
          </FlowLink>
        )
      }
    >
      <p>{t.nowOnText}</p>
      {hasCodes ? null : <p>{t.nowOnCodes}</p>}
    </AccountDialog>
  );
}
