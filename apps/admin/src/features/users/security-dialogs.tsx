import { useMutation } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { MemberPasskey, MemberRecovery, UpdateMemberRecoveryBody } from '@yahel/api-client';
import type { Session } from '@yahel/auth';
import { ConsoleDialog, ConsolePanel, FlowButton, FlowNotice, FlowTextField } from '@yahel/ui';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { notify } from '../../toast';
import { securityMessages as m } from './messages';
import { failureOf, useRefreshUsers } from './user-actions';

interface SecurityDialogProps {
  session: Session;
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
  const remove = useMutation({
    mutationFn: (key: MemberPasskey) => session.api.tenants.members.removePasskey(memberId, key._id),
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
          <FlowButton variant="danger" isPending={remove.isPending} pendingLabel={m.working} onPress={() => passkey && remove.mutate(passkey)}>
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
 * New backup codes, made as the dialog opens and shown once. They live only in this dialog's state: the mutation's
 * result, which React Query keeps, never carries them, and closing forgets them.
 */
export function BackupCodesDialog({ session, tenantId, memberId, name, onClose, isOpen }: SecurityDialogProps & { isOpen: boolean }) {
  const refresh = useRefreshUsers(tenantId);
  const [codes, setCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const make = useMutation({
    mutationFn: async () => {
      setCodes([]);
      setCopied(false);
      setNotice(null);
      setCodes((await session.api.tenants.members.backupCodes(memberId)).codes);
    },
    onSuccess: () => void refresh(),
    onError: (error) => setNotice(securityFailureOf(error, name)),
  });
  const { mutate, reset } = make;
  const started = useRef(false);
  useEffect(() => {
    if (!isOpen) {
      started.current = false;
      return;
    }
    if (started.current) return;
    started.current = true;
    mutate();
  }, [isOpen, mutate]);
  const close = () => {
    if (make.isPending) return;
    setCodes([]);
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

  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open ? undefined : close())}
      role="dialog"
      icon="shield-outline"
      closeLabel={m.close}
      title={m.codesTitle(capital(name))}
      lede={m.codesLede}
      actions={
        <>
          <FlowButton variant="quiet" onPress={() => make.mutate()} isPending={make.isPending} pendingLabel={m.working}>
            {m.newCodes}
          </FlowButton>
          <FlowButton variant="quiet" icon="copy" onPress={copy} isDisabled={!codes.length}>
            {copied ? m.copied : m.copyAll}
          </FlowButton>
          <FlowButton variant="primary" onPress={close} isDisabled={make.isPending}>
            {m.done}
          </FlowButton>
        </>
      }
    >
      {codes.length ? (
        <ol className="user-codes" aria-label={m.codesLabel} data-sensitive>
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ol>
      ) : make.isPending ? (
        <div role="status" aria-label={m.working} className="ws-skeleton user-codes user-codes--loading" />
      ) : null}
      {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : codes.length ? <FlowNotice tone="info">{m.codesNote}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s().-]{6,31}$/;

/** The recovery email and phone, set at once. Only what changed is sent; an emptied field removes it. */
export function RecoveryPanel({ session, tenantId, memberId, name, onClose, isOpen, organisation, recovery, domains }: SecurityDialogProps & { isOpen: boolean; organisation: string; recovery: MemberRecovery | null; domains: readonly string[] }) {
  const refresh = useRefreshUsers(tenantId);
  const was = { email: recovery?.email ?? '', phone: recovery?.phone ?? '' };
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
    mutationFn: () => session.api.tenants.members.updateRecovery(memberId, body),
    onSuccess: async () => {
      onClose();
      notify(m.recoverySaved(capital(name)));
      await refresh();
    },
    onError: (error) => setNotice(isApiError(error) && error.code === 'VALIDATION_ERROR' ? m.recoveryRefused(organisation) : securityFailureOf(error, name)),
  });
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (save.isPending) return;
    const domain = email.slice(email.lastIndexOf('@') + 1);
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
          <FlowButton variant="primary" onPress={() => submit()} isPending={save.isPending} pendingLabel={m.saving}>
            {m.save}
          </FlowButton>
        </>
      }
    >
      <form className="user-recovery" onSubmit={submit} noValidate>
        <FlowTextField label={m.recoveryEmail} help={m.recoveryEmailHelp(organisation)} type="email" autoComplete="off" value={form.email} onChange={set('email')} error={errors.email} inputRef={emailRef} isDisabled={save.isPending} isSensitive />
        <FlowTextField label={m.recoveryPhone} help={m.recoveryPhoneHelp(capital(name))} type="tel" autoComplete="off" value={form.phone} onChange={set('phone')} error={errors.phone} inputRef={phoneRef} isDisabled={save.isPending} isSensitive />
        {notice ? <FlowNotice tone="danger">{notice}</FlowNotice> : null}
      </form>
    </ConsolePanel>
  );
}
