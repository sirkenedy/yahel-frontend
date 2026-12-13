import { useMutation, useQuery } from '@tanstack/react-query';
import type { GuestRefusal } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowLink, FlowNotice, TokenField } from '@yahel/ui';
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
      case 'is_member':
      case 'guests_disabled':
        return m.why[problem.kind](organisation);
      case 'limit_reached':
        return m.why.limit_reached;
    }
  };
  const checked = emails.map((email) => ({ email, problem: problemOf(email) }));
  const problems = checked.filter((one): one is { email: string; problem: AddressProblem } => one.problem !== null);
  const remove = (gone: readonly string[]) => setEmails((now) => now.filter((email) => !gone.includes(email)));

  const send = useMutation({
    mutationFn: () => session.admin.tenants.members.guests.invite(emails.map((email) => ({ email }))),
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
  const hint = !tried || send.isPending ? null : !emails.length ? m.needOne : problems.length ? m.fixFirst : tooMany ? m.tooMany(INVITE_LIMIT) : null;
  const submit = () => {
    if (send.isPending) return;
    setTried(true);
    if (!emails.length || problems.length || tooMany) return;
    send.mutate();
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
          <FlowButton variant="primary" isPending={send.isPending} pendingLabel={m.sending} onPress={submit}>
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
        addLabel={m.add}
        error={hint}
        isDisabled={send.isPending}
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
                  {problem.kind === 'is_member' ? (
                    <FlowLink variant="link" href={`/u/${slot}/users?q=${encodeURIComponent(email)}`}>
                      {m.openUser}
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
      {send.isError ? <FlowNotice tone="danger">{inviteFailureOf(send.error)}</FlowNotice> : null}
      <FlowNotice tone="info">{m.about(organisation)}</FlowNotice>
    </ConsoleDialog>
  );
}
