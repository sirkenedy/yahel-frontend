import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiClient, SecurityContact } from '@yahel/api-client';
import { isApiError } from '@yahel/api-client';
import { AccountCard, AccountItem, AccountPage, FlowButton, FlowLink, FlowNotice, FlowSearchSelect, FlowTextField, moveFocus } from '@yahel/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { say } from '../toasts';
import { dayOf } from '../linked-apps/linked-apps';
import { useWithConfirm } from './confirm';
import { securityMessages as m } from './messages';
import { countriesQuery, securityKey, summaryQuery } from './queries';
import { browserRegion, displayNumber, internationalNumber, isConfirmCancelled, isTooMany, phoneCountries } from './security';
import { LoadFailed, Loading, useOnePress } from './states';

export interface RecoveryPageProps {
  api: ApiClient;
  account: string;
  locale: string | null;
  backHref: string;
  pageTitle: (title: string) => string;
}

/** The summary's recovery contacts, with the page's loading and failure around them. */
function WithSummary({ api, account, children }: { api: ApiClient; account: string; children: (summary: { email: SecurityContact; phone: SecurityContact }) => ReactNode }) {
  const summary = useQuery(summaryQuery(api, account));
  if (summary.data) return children({ email: summary.data.recoveryEmail, phone: summary.data.recoveryPhone });
  return summary.isPending ? <Loading /> : <LoadFailed onRetry={() => void summary.refetch()} />;
}

const failureOf = (error: unknown) => (isConfirmCancelled(error) ? null : isTooMany(error) ? m.tooMany : m.failed);

/** Recovery email (board 33): the address, a change, and the 7 days a new one waits before it can be used. */
export function RecoveryEmailPage({ api, account, locale, backHref, pageTitle }: RecoveryPageProps) {
  const e = m.recoveryEmail;
  useEffect(() => {
    document.title = pageTitle(e.title);
  }, [pageTitle, e.title]);
  return (
    <AccountPage title={e.title} lede={e.lede} back={{ href: backHref, label: m.back }}>
      <WithSummary api={api} account={account}>
        {({ email }) => <RecoveryEmail api={api} account={account} locale={locale} email={email} backHref={backHref} />}
      </WithSummary>
    </AccountPage>
  );
}

function RecoveryEmail({ api, account, locale, email, backHref }: { api: ApiClient; account: string; locale: string | null; email: SecurityContact; backHref: string }) {
  const e = m.recoveryEmail;
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) moveFocus(field.current);
  }, [editing]);
  const press = useOnePress();
  // The new address is the request's input: the request is dropped once done.
  const save = useMutation({
    gcTime: 0,
    mutationFn: (recoveryEmail: string) => withConfirm(() => api.me.recovery.updateEmail({ recoveryEmail })),
    onSuccess: async () => {
      save.reset();
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      setEditing(false);
      setValue('');
      say(e.staged);
    },
    onError: (error) => {
      if (isApiError(error) && (error.status === 400 || error.status === 422)) setProblem(e.badEmail);
    },
  });
  const pending = email.pending;
  const title = email.set && email.value ? email.value : (pending?.value ?? e.none);
  const detail = pending?.usableAt ? [email.set ? e.pendingFor(pending.value ?? '') : null, e.pending(dayOf(pending.usableAt, locale, new Date()))].filter(Boolean).join(' · ') : undefined;
  const failure = save.isError && !problem ? failureOf(save.error) : null;
  return (
    <>
      {editing ? (
        <form
          className="ws-acct-card"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const typed = value.trim();
            if (!/^\S+@\S+\.\S+$/.test(typed)) return setProblem(e.badEmail);
            press(() => save.mutateAsync(typed));
          }}
        >
          <FlowTextField
            label={e.newEmail}
            type="email"
            value={value}
            onChange={(typed) => {
              setValue(typed);
              setProblem(null);
              if (save.isError) save.reset();
            }}
            placeholder={e.placeholder}
            autoComplete="email"
            error={problem ?? undefined}
            inputRef={field}
          />
          {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
          <div className="ws-acct-actions">
            <FlowButton variant="quiet" onPress={() => (setEditing(false), save.reset(), setProblem(null))}>
              {m.cancel}
            </FlowButton>
            <FlowButton type="submit" variant="primary" isPending={save.isPending} pendingLabel={e.saving}>
              {e.save}
            </FlowButton>
          </div>
        </form>
      ) : (
        <AccountCard>
          <AccountItem
            icon="mail"
            title={title}
            detail={detail}
            action={
              <FlowButton variant="quiet" size="small" onPress={() => setEditing(true)}>
                {email.set || pending ? e.change : e.add}
              </FlowButton>
            }
          />
        </AccountCard>
      )}
      <div className="ws-acct-actions">
        <FlowLink href={backHref} variant="primary">
          {m.done}
        </FlowLink>
      </div>
    </>
  );
}

type PhoneStep = { step: 'view' } | { step: 'enter' } | { step: 'code'; sentTo: string };

/** Recovery phone (boards 16 and 17's pattern): the number, a change checked by a texted code, and its 7-day wait. */
export function RecoveryPhonePage({ api, account, locale, backHref, pageTitle }: RecoveryPageProps) {
  const p = m.recoveryPhone;
  useEffect(() => {
    document.title = pageTitle(p.title);
  }, [pageTitle, p.title]);
  const [step, setStep] = useState<PhoneStep>({ step: 'view' });
  return (
    <AccountPage title={p.title} lede={p.lede} back={{ href: backHref, label: m.back }} focusKey={step.step}>
      <WithSummary api={api} account={account}>
        {({ phone }) =>
          step.step === 'view' ? (
            <PhoneView phone={phone} locale={locale} backHref={backHref} onChange={() => setStep({ step: 'enter' })} onEnterCode={() => setStep({ step: 'code', sentTo: phone.pending?.value ?? '' })} />
          ) : step.step === 'enter' ? (
            <PhoneEnter api={api} account={account} locale={locale} onCancel={() => setStep({ step: 'view' })} onSent={(sentTo) => setStep({ step: 'code', sentTo })} />
          ) : (
            <PhoneCode api={api} account={account} sentTo={step.sentTo} onWrongNumber={() => setStep({ step: 'enter' })} onDone={() => setStep({ step: 'view' })} />
          )
        }
      </WithSummary>
    </AccountPage>
  );
}

function PhoneView({ phone, locale, backHref, onChange, onEnterCode }: { phone: SecurityContact; locale: string | null; backHref: string; onChange: () => void; onEnterCode: () => void }) {
  const p = m.recoveryPhone;
  const pending = phone.pending;
  const waiting = pending && pending.verified === false;
  return (
    <>
      <AccountCard>
        <AccountItem
          icon="phone"
          title={phone.set && phone.value ? phone.value : (pending?.value ?? p.none)}
          detail={waiting ? p.pendingCheck : pending?.usableAt ? p.pending(dayOf(pending.usableAt, locale, new Date())) : undefined}
          action={
            <FlowButton variant="quiet" size="small" onPress={onChange}>
              {phone.set || pending ? p.change : p.add}
            </FlowButton>
          }
        />
        {waiting ? (
          <div className="ws-acct-actions" data-start>
            <FlowButton variant="primary" size="small" onPress={onEnterCode}>
              {p.enterCode}
            </FlowButton>
          </div>
        ) : null}
      </AccountCard>
      <div className="ws-acct-actions">
        <FlowLink href={backHref} variant={waiting ? 'quiet' : 'primary'}>
          {m.done}
        </FlowLink>
      </div>
    </>
  );
}

function PhoneEnter({ api, account, locale, onCancel, onSent }: { api: ApiClient; account: string; locale: string | null; onCancel: () => void; onSent: (sentTo: string) => void }) {
  const p = m.recoveryPhone;
  const queryClient = useQueryClient();
  const withConfirm = useWithConfirm();
  const countries = useQuery(countriesQuery(api));
  const reader = locale ?? globalThis.navigator?.language ?? 'en';
  const listed = useMemo(() => {
    if (!countries.data) return [];
    const region = browserRegion(countries.data, { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: globalThis.navigator?.language });
    return phoneCountries(countries.data, reader, region);
  }, [countries.data, reader]);
  const [chosen, setChosen] = useState<string | null>(null);
  const iso = chosen ?? listed[0]?.iso ?? '';
  const country = listed.find((one) => one.iso === iso);
  const [number, setNumber] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const press = useOnePress();
  // The new number is the request's input: the request is dropped once done.
  const send = useMutation({
    gcTime: 0,
    mutationFn: (phone: string) => withConfirm(() => api.me.recovery.updatePhone({ phone })),
    onSuccess: async () => {
      send.reset();
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      onSent(displayNumber(country?.dial ?? '', number));
    },
    onError: (error) => {
      if (isApiError(error) && (error.status === 400 || error.status === 422)) setProblem(p.badNumber);
    },
  });
  const failure = send.isError && !problem ? failureOf(send.error) : null;
  if (!countries.data) return countries.isPending ? <Loading /> : <LoadFailed onRetry={() => void countries.refetch()} />;
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!country || number.replace(/\D/g, '').length < 6) return setProblem(p.badNumber);
        press(() => send.mutateAsync(internationalNumber(country.dial, number)));
      }}
    >
      <h2>{p.addTitle}</h2>
      <FlowSearchSelect
        label={p.country}
        items={listed.map((one) => ({ id: one.iso, label: one.name, leading: one.flag, detail: one.dial, display: `${one.name} (${one.dial})`, textValue: `${one.name} ${one.iso} ${one.dial}` }))}
        value={iso}
        onChange={(chosenIso) => {
          setChosen(chosenIso);
          if (send.isError) send.reset();
        }}
        placeholder={p.chooseCountry}
        searchLabel={p.searchCountry}
        searchPlaceholder={p.search}
        emptyText={p.noCountry}
      />
      <FlowTextField
        label={p.number}
        type="tel"
        value={number}
        onChange={(typed) => {
          setNumber(typed);
          setProblem(null);
          if (send.isError) send.reset();
        }}
        autoComplete="tel-national"
        help={p.numberHint}
        error={problem ?? undefined}
      />
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      <div className="ws-acct-actions">
        <FlowButton variant="quiet" onPress={onCancel}>
          {m.cancel}
        </FlowButton>
        <FlowButton type="submit" variant="primary" icon="send" isPending={send.isPending} pendingLabel={p.sending}>
          {p.sendCode}
        </FlowButton>
      </div>
    </form>
  );
}

function PhoneCode({ api, account, sentTo, onWrongNumber, onDone }: { api: ApiClient; account: string; sentTo: string; onWrongNumber: () => void; onDone: () => void }) {
  const p = m.recoveryPhone;
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const press = useOnePress();
  const verify = useMutation({
    gcTime: 0,
    mutationFn: (typed: string) => api.me.recovery.verifyPhone({ code: typed }),
    onSuccess: async () => {
      verify.reset();
      await queryClient.invalidateQueries({ queryKey: securityKey(account) });
      say(p.added);
      onDone();
    },
    onError: (error) => {
      if (isApiError(error) && (error.status === 401 || error.status === 400)) setProblem(p.wrongCode);
    },
  });
  const failure = verify.isError && !problem ? failureOf(verify.error) : null;
  return (
    <form
      className="ws-acct-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (code.trim().length !== 6) return setProblem(p.wrongCode);
        press(() => verify.mutateAsync(code.trim()));
      }}
    >
      <h2>{p.checkTitle}</h2>
      <p>
        {p.sentTo} <b>{sentTo}</b>.{' '}
        <FlowButton variant="link" onPress={onWrongNumber}>
          {p.wrongNumber}
        </FlowButton>
      </p>
      <FlowTextField
        label={p.code}
        value={code}
        onChange={(typed) => {
          setCode(typed);
          setProblem(null);
          if (verify.isError) verify.reset();
        }}
        autoComplete="one-time-code"
        placeholder="••••••"
        error={problem ?? undefined}
      />
      {failure ? <FlowNotice tone="danger">{failure}</FlowNotice> : null}
      <div className="ws-acct-actions">
        <FlowButton variant="quiet" onPress={onWrongNumber}>
          {m.back}
        </FlowButton>
        <FlowButton type="submit" variant="primary" isPending={verify.isPending} pendingLabel={p.verifying}>
          {p.verify}
        </FlowButton>
      </div>
    </form>
  );
}
