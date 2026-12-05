import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { MemberPasskey, MemberRecovery, UpdateMemberRecoveryBody } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleDialog, ConsolePanel, FlowButton, FlowNotice, FlowTextField } from '@yahel/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { notify } from '../../toast';
import { securityMessages as m } from './messages';
import { failureOf, useRefreshUsers } from './user-actions';

interface SecurityDialogProps {
  session: AdminSession;
  tenantId: string;
  memberId: string;
  /** The person's first name, or "this person". */
  name: string;
  onClose: () => void;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What a refused change to someone's security says: the codes only these routes answer, then the person page's own. */
export const securityFailureOf = (error: unknown, name: string) => {
  if (isApiError(error) && error.code === 'PASSKEY_NOT_FOUND') return m.keyGone;
  if (isApiError(error) && error.code === 'TWO_STEP_NOT_ENROLLED') return m.noApp(capital(name));
  return failureOf(error);
};

export const keyName = (key: MemberPasskey) => key.deviceName?.trim() || m.unnamedKey;

/** Removing one passkey, confirmed first; when it is their only 2-step method, the dialog says 2-step turns off. */
export function RemovePasskeyDialog({ session, tenantId, memberId, name, onClose, passkey, isLast }: SecurityDialogProps & { passkey: MemberPasskey | null; isLast: boolean }) {
  const refresh = useRefreshUsers(tenantId);
  // A second press before the first has re-rendered the button still sees the mutation idle; this sees it at once.
  const sent = useRef(false);
  const remove = useMutation({
    mutationFn: (key: MemberPasskey) => session.admin.tenants.members.removePasskey(memberId, key._id),
    onSuccess: async (_, key) => {
      onClose();
      notify(m.removed(keyName(key)));
      await refresh();
    },
    onError: async (error) => {
      onClose();
      notify(securityFailureOf(error, name), 'danger');
      await refresh();
    },
  });
  const key = passkey ? keyName(passkey) : '';
  return (
    <ConsoleDialog
      isOpen={passkey !== null}
      onOpenChange={(open) => (open || remove.isPending ? undefined : onClose())}
      icon="trash"
      tone="danger"
      closeLabel={m.close}
      title={m.removeTitle(key)}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={remove.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="danger" isPending={remove.isPending} pendingLabel={m.working} onPress={() => {
            if (!passkey || sent.current) return;
            sent.current = true;
            remove.mutate(passkey, { onSettled: () => (sent.current = false) });
          }}>
            {m.remove}
          </FlowButton>
        </>
      }
    >
      <p>{m.removeBody(capital(name))}</p>
      {isLast ? <FlowNotice tone="warning">{m.removeLast(name)}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/**
 * New backup codes, shown once. Making them cancels any the person has, so that is confirmed first whenever codes
 * remain; with none left they are made as the dialog opens. They live only in this dialog's state: the mutation's
 * result, which React Query keeps, never carries them, and closing forgets them.
 */
export function BackupCodesDialog({ session, tenantId, memberId, name, onClose, isOpen, remaining }: SecurityDialogProps & { isOpen: boolean; remaining: number }) {
  const refresh = useRefreshUsers(tenantId);
  const [codes, setCodes] = useState<string[]>([]);
  // Mounted afresh each time it opens, so this is decided once per opening.
  const [confirming, setConfirming] = useState(remaining > 0);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const make = useMutation({
    mutationFn: async () => {
      setConfirming(false);
      setCopied(false);
      setNotice(null);
      const made = (await session.admin.tenants.members.backupCodes(memberId)).codes;
      setCodes(made);
    },
    onSuccess: () => void refresh(),
    onError: (error) => setNotice(securityFailureOf(error, name)),
  });
  const { reset } = make;
  const making = useRef(false);
  const mutate = useCallback(() => {
    if (making.current) return;
    making.current = true;
    make.mutate(undefined, { onSettled: () => (making.current = false) });
  }, [make]);
  const started = useRef(false);
  const makeAtOnce = remaining === 0;
  useEffect(() => {
    if (!makeAtOnce || started.current) return;
    started.current = true;
    mutate();
  }, [makeAtOnce, mutate]);
  const close = () => {
    if (make.isPending) return;
    setCodes([]);
    setConfirming(false);
    setCopied(false);
    setNotice(null);
    reset();
    onClose();
  };
  const copy = () => {
    const failed = () => setNotice(m.copyFailed);
    if (!navigator.clipboard) return failed();
    void navigator.clipboard.writeText(codes.join('\n')).then(() => setCopied(true), failed);
  };
  // What the person holds now: the codes on screen, or those the server counted.
  const held = codes.length || remaining;

  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open ? undefined : close())}
      role={confirming ? 'alertdialog' : 'dialog'}
      icon="shield-outline"
      tone={confirming ? 'warning' : 'info'}
      closeLabel={m.close}
      title={confirming ? m.confirmCodesTitle(capital(name)) : m.codesTitle(capital(name))}
      lede={confirming ? undefined : m.codesLede}
      actions={
        confirming ? (
          <>
            <FlowButton variant="quiet" onPress={() => (codes.length ? setConfirming(false) : close())}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="ink" onPress={() => mutate()} isPending={make.isPending} pendingLabel={m.working}>
              {m.newCodes}
            </FlowButton>
          </>
        ) : (
          <>
            <FlowButton variant="quiet" onPress={() => (codes.length ? setConfirming(true) : mutate())} isPending={make.isPending} pendingLabel={m.working} isDisabled={!codes.length && !notice}>
              {m.newCodes}
            </FlowButton>
            <FlowButton variant="quiet" icon="copy" onPress={copy} isDisabled={!codes.length}>
              {copied ? m.copied : m.copyAll}
            </FlowButton>
            <FlowButton variant="primary" onPress={close} isDisabled={make.isPending}>
              {m.done}
            </FlowButton>
          </>
        )
      }
    >
      {confirming ? (
        <p>{m.confirmCodesBody(capital(name), held)}</p>
      ) : (
        <>
          {codes.length ? (
            <ol className="user-codes" aria-label={m.codesLabel} data-sensitive>
              {codes.map((code) => (
                <li key={code}>{code}</li>
              ))}
            </ol>
          ) : make.isPending ? (
            <div role="status" aria-label={m.working} className="ws-skeleton user-codes user-codes--loading" />
          ) : null}
          {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : codes.length ? <FlowNotice tone="info">{`${m.codesNote} ${m.codesShownOnce}`}</FlowNotice> : null}
          <span className="ws-console-hidden" role="status">
            {copied ? m.copiedAll : ''}
          </span>
        </>
      )}
    </ConsoleDialog>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s().-]{6,31}$/;

/** The recovery email and phone, set at once. Only what changed is sent; an emptied field removes it. */
export function RecoveryPanel({ session, tenantId, memberId, name, onClose, isOpen, organisation, recovery, verifiedDomains }: SecurityDialogProps & { isOpen: boolean; organisation: string; recovery: MemberRecovery | null; verifiedDomains: () => Promise<string[]> }) {
  const refresh = useRefreshUsers(tenantId);
  // What the panel opened with: a refetch meanwhile must not change what counts as edited.
  const [was] = useState({ email: recovery?.email ?? '', phone: recovery?.phone ?? '' });
  const [checking, setChecking] = useState(false);
  const [form, setForm] = useState(was);
  const [errors, setErrors] = useState<{ email?: string; phone?: string }>({});
  const [notice, setNotice] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const set = (field: 'email' | 'phone') => (value: string) => {
    setForm((now) => ({ ...now, [field]: value }));
    setErrors((now) => ({ ...now, [field]: undefined }));
    setNotice(null);
  };
  const email = form.email.trim().toLowerCase();
  const phone = form.phone.trim();
  const body: UpdateMemberRecoveryBody = {
    ...(email !== was.email.toLowerCase() ? { email: email || null } : {}),
    ...(phone !== was.phone ? { phone: phone || null } : {}),
  };
  const save = useMutation({
    mutationFn: () => session.admin.tenants.members.updateRecovery(memberId, body),
    onSuccess: async () => {
      onClose();
      notify(m.recoverySaved(capital(name)));
      await refresh();
    },
    onError: (error) => setNotice(isApiError(error) && error.code === 'VALIDATION_ERROR' ? m.recoveryRefused(organisation) : securityFailureOf(error, name)),
  });
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (save.isPending || checking) return;
    const domain = email.slice(email.lastIndexOf('@') + 1);
    setChecking(true);
    const domains = email && email !== was.email.toLowerCase() ? await verifiedDomains().catch(() => []) : [];
    setChecking(false);
    const problems = {
      email: email && !EMAIL.test(email) ? m.emailInvalid : email && domains.includes(domain) ? m.emailInside(organisation) : undefined,
      phone: phone && !PHONE.test(phone) ? m.phoneInvalid : undefined,
    };
    setErrors(problems);
    if (problems.email) return emailRef.current?.focus();
    if (problems.phone) return phoneRef.current?.focus();
    if (!Object.keys(body).length) return onClose();
    setNotice(null);
    save.mutate();
  };

  return (
    <ConsolePanel
      isOpen={isOpen}
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      title={m.recoveryTitle(capital(name))}
      lede={m.recoveryLede(capital(name))}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" onPress={() => void submit()} isPending={save.isPending || checking} pendingLabel={m.saving}>
            {m.save}
          </FlowButton>
        </>
      }
    >
      <form className="user-recovery" onSubmit={(event) => void submit(event)} noValidate>
        <FlowTextField label={m.recoveryEmail} help={m.recoveryEmailHelp(organisation)} type="email" autoComplete="off" value={form.email} onChange={set('email')} error={errors.email} inputRef={emailRef} isDisabled={save.isPending} isSensitive />
        <FlowTextField label={m.recoveryPhone} help={m.recoveryPhoneHelp(capital(name))} type="tel" autoComplete="off" value={form.phone} onChange={set('phone')} error={errors.phone} inputRef={phoneRef} isDisabled={save.isPending} isSensitive />
        {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
      </form>
    </ConsolePanel>
  );
}
