import { useMutation, useQuery } from '@tanstack/react-query';
import { DOMAIN_NOT_VERIFIED, GUEST_NOTE_LIMIT, isApiError } from '@yahel/api-client';
import type { GuestRefusal } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowLink, FlowNotice, FlowTextArea, TokenField, piecesOf } from '@yahel/ui';
import { useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { inviteFailureOf } from './guest-failures';
import { checkAddress, domainOf, INVITE_LIMIT, outcomeOf, withAddresses } from './guests';
import type { AddressProblem } from './guests';
import { guestsMessages } from './messages';
import { domainsQuery } from './queries';
import { useRefreshUsers } from './user-actions';

const m = guestsMessages.inviteDialog;

export interface GuestInviteDialogProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  slot: string;
  onClose: () => void;
}

/**
 * Invite guests: addresses as tokens, each checked as it is added where that can be told here (an incomplete address,
 * one of the organisation's own domains). The server answers each address on its own; those it refused stay, with
 * why, and the dialog closes once nothing is left to fix.
 */
export function GuestInviteDialog({ session, tenantId, organisation, slot, onClose }: GuestInviteDialogProps) {
  const domains = useQuery(domainsQuery(session, tenantId));
  const refresh = useRefreshUsers(tenantId);
  const [emails, setEmails] = useState<string[]>([]);
  const [refused, setRefused] = useState<ReadonlyMap<string, GuestRefusal>>(new Map());
  const [tried, setTried] = useState(false);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const noteTooLong = note.length > GUEST_NOTE_LIMIT;
  const ownDomains = (domains.data ?? []).filter((one) => one.status === 'verified').map((one) => one.domain.toLowerCase());
  const problemOf = (email: string): AddressProblem | null => {
    const reason = refused.get(email);
    return reason ? { kind: reason, domain: domainOf(email) } : checkAddress(email, ownDomains);
  };
  const whyOf = (problem: AddressProblem) => {
    switch (problem.kind) {
      case 'format':
        return m.why.format;
      case 'own':
      case 'own_domain':
        return m.why.own(problem.domain);
      case 'other_organisation':
        return m.why.other_organisation(problem.domain);
      case 'is_member':
      case 'guests_disabled':
        return m.why[problem.kind](organisation);
      case 'limit_reached':
        return m.why.limit_reached;
    }
  };
  const checked = emails.map((email) => ({ email, problem: problemOf(email) }));
  const problemsIn = (list: readonly { email: string; problem: AddressProblem | null }[]) => list.filter((one): one is { email: string; problem: AddressProblem } => one.problem !== null);
  const problems = problemsIn(checked);
  const remove = (gone: readonly string[]) => setEmails((now) => now.filter((email) => !gone.includes(email)));

  const send = useMutation({
    mutationFn: (list: readonly string[]) => session.admin.tenants.members.guests.invite(list.map((email) => ({ email })), note.trim() || undefined),
    onSuccess: async ({ items }) => {
      const outcome = outcomeOf(items);
      const said = [outcome.invited.length ? m.sent(outcome.invited.length) : null, outcome.resent.length ? m.resent(outcome.resent) : null, outcome.external.length ? m.external(outcome.external) : null].filter((line): line is string => !!line);
      if (said.length) notify(said.join(' '), outcome.external.length && !outcome.invited.length && !outcome.resent.length ? 'info' : 'success');
      setRefused(outcome.refused);
      setTried(false);
      setEmails((now) => now.filter((email) => outcome.refused.has(email)));
      if (!outcome.refused.size) onClose();
      await refresh();
    },
  });

  const tooMany = emails.length > INVITE_LIMIT;
  const hint = tooMany ? m.tooMany(INVITE_LIMIT) : !tried || send.isPending ? null : !emails.length ? m.needOne : null;
  // What is typed but not yet a token goes with the rest: on a phone, Send can be pressed without leaving the field.
  const submit = () => {
    if (send.isPending) return;
    const all = typed.trim() ? withAddresses(emails, piecesOf(typed)) : emails;
    setEmails(all);
    setTyped('');
    setTried(true);
    if (noteTooLong || !all.length || all.length > INVITE_LIMIT || problemsIn(all.map((email) => ({ email, problem: problemOf(email) }))).length) return;
    send.mutate(all);
  };

  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={(open) => (open || send.isPending ? undefined : onClose())}
      title={m.title}
      lede={m.lede(organisation)}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={send.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant="primary" isDisabled={problems.length > 0 || tooMany || noteTooLong} isPending={send.isPending} pendingLabel={m.sending} onPress={submit}>
            {m.send(emails.length - problems.length)}
          </FlowButton>
        </>
      }
    >
      <TokenField
        label={m.field}
        hint={m.hint}
        placeholder={m.placeholder}
        type="email"
        tokens={checked.map(({ email, problem }) => ({ id: email, text: email, problem: problem ? whyOf(problem) : null }))}
        onAdd={(added) => {
          setEmails((now) => withAddresses(now, added));
          setTried(false);
        }}
        onRemove={(email) => remove([email])}
        removeLabel={m.remove}
        listLabel={m.added}
        countLabel={m.count}
        selectedLabel={m.selected}
        addLabel={m.add}
        error={hint}
        isDisabled={send.isPending}
        text={typed}
        onTextChange={setTyped}
      />
      {problems.length ? (
        <FlowNotice
          tone="danger"
          title={m.problemsTitle(problems.length)}
          actions={
            problems.length > 1 ? (
              <FlowButton variant="link" onPress={() => remove(problems.map((one) => one.email))}>
                {m.removeAll}
              </FlowButton>
            ) : undefined
          }
        >
          <ul className="guests-problems">
            {problems.map(({ email, problem }) => (
              <li key={email} className="guests-problem">
                <span className="guests-problem__text">
                  <span className="guests-problem__email" data-sensitive>
                    {email}
                  </span>
                  <span>{whyOf(problem)}</span>
                </span>
                <span className="guests-problem__actions">
                  {problem.kind === 'own' || problem.kind === 'own_domain' ? (
                    <FlowLink variant="link" href={`/u/${slot}/users/add`}>
                      {m.addAsUser}
                    </FlowLink>
                  ) : null}
                  <FlowButton variant="link" aria-label={m.remove(email)} onPress={() => remove([email])}>
                    {m.removeOne}
                  </FlowButton>
                </span>
              </li>
            ))}
          </ul>
        </FlowNotice>
      ) : null}
      <FlowTextArea
        label={m.note}
        labelNote={m.optional}
        placeholder={m.notePlaceholder}
        rows={3}
        value={note}
        onChange={setNote}
        help={m.noteCount(note.length, GUEST_NOTE_LIMIT)}
        error={noteTooLong ? m.noteTooLong(GUEST_NOTE_LIMIT) : undefined}
        isDisabled={send.isPending}
      />
      {send.isError ? (
        <FlowNotice
          tone="danger"
          actions={
            isApiError(send.error) && send.error.code === DOMAIN_NOT_VERIFIED ? (
              <FlowLink variant="link" href={`/u/${slot}/domains`}>
                {m.toDomains}
              </FlowLink>
            ) : undefined
          }
        >
          {inviteFailureOf(send.error)}
        </FlowNotice>
      ) : null}
      <FlowNotice tone="info">{m.about(organisation)}</FlowNotice>
    </ConsoleDialog>
  );
}
