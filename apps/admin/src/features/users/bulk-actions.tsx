import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isApiError } from '@yahel/api-client';
import type { BulkResult } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';
import { BulkBar, BulkButton, BulkLink, ConsoleDialog, ConsoleMenu, FlowButton } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import { AddToGroupMenu } from './add-to-group';
import { GuestRemoveDialog } from './guest-remove-dialog';
import { inviteFailureOf } from './guest-failures';
import { guestEmailOf, outcomeOf } from './guests';
import { bulkMessages, guestsMessages } from './messages';
import { isGuest, mailtoOf, movingOf, nameOf } from './people';
import type { Person } from './people';
import { MovePeople, movedMessage } from '../../shared/move-people';
import { depthOf, movableUnits, unitOf } from '../../shared/units';
import type { Unit } from '../../shared/units';

type Change = { kind: 'move'; unit: Unit } | { kind: 'suspend' } | { kind: 'delete' };

/** What a bulk action left undone: who, and why, in words. */
export interface BulkReport {
  done: number;
  total: number;
  failed: { id: string; name: string; reason: string }[];
}

export interface BulkActionsProps {
  session: AdminSession;
  tenantId: string;
  organisation: string;
  selected: readonly Person[];
  /** Every unit: those people can be moved into are offered, and all of them name the paths. */
  units: readonly Unit[];
  onClear: () => void;
  /** Called after each action: who the server refused and why, or `null` when everyone was changed. */
  onReport: (report: BulkReport | null) => void;
  /**
   * On the Guests list, as designed: Add to group, Send email, Resend invitations (when any is invited), Suspend and
   * Remove, worded for guests. No move or password reset: guests stay in Guests and set their own password.
   */
  guests?: boolean;
}

const m = bulkMessages;

const whyOf = (code: string, kind: Change['kind']) => {
  if (code === 'VALIDATION_ERROR' && kind === 'suspend') return m.why.notActive;
  return code in m.why ? m.why[code as keyof typeof m.why] : m.why.other;
};

/** Why a whole bulk action was refused, before anyone was changed. */
const refusalOf = (error: unknown, kind: Change['kind']) => {
  if (!isApiError(error)) return m.refused.server;
  if (error.status === 0) return m.refused.offline;
  if (error.isSubscriptionRequired) return m.refused.subscription;
  if (error.code === 'FORBIDDEN') return m.refused.forbidden;
  if (error.code === 'VALIDATION_ERROR' && kind === 'move') return m.refused.unitGone;
  return m.refused.server;
};

/** The server's per-person refusals, named and explained. */
export const reportOf = (result: BulkResult, people: readonly Person[], kind: Change['kind']): BulkReport => ({
  done: result.succeeded.length,
  total: people.length,
  failed: result.failed.map(({ memberId, code }) => {
    const person = people.find(({ member }) => member._id === memberId);
    return { id: memberId, name: person ? nameOf(person) : memberId, reason: whyOf(code, kind) };
  }),
});

/**
 * What can be done to several people at once, each in one request. Suspending and deleting are confirmed first.
 * Yourself and the owner keep those two actions off with the reason; anyone else the server refuses (the last
 * administrator, someone not active) is named afterwards with why.
 */
export function BulkActions({ session, tenantId, organisation, selected, units, onClear, onReport, guests: forGuests = false }: BulkActionsProps) {
  const w = forGuests ? { ...m, ...guestsMessages.bulk } : m;
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState<'suspend' | 'delete' | null>(null);
  const [moveTo, setMoveTo] = useState<Unit | null>(null);
  const api = session.admin.tenants.members;
  const locked = selected.some(({ isYou, member }) => isYou || member.role === 'OWNER');
  // As the prototype has it: guests always stay in Guests, so they are left out of a move.
  const movers = selected.filter((person) => !isGuest(person));
  const guests = selected.filter(isGuest);
  const moving = movers.map(movingOf);
  const from = [...new Set(movers.map(({ member }) => unitOf(member, units)).filter((unit): unit is Unit => !!unit))];
  const targets = movableUnits(units);
  const g = guestsMessages.bulk;
  const invitedGuests = forGuests ? selected.filter(({ member }) => member.status === 'invited') : [];
  // A guest's mail goes to their real email, never their guest ID, on either list.
  const mailto = mailtoOf(selected.map((person) => (isGuest(person) ? guestEmailOf(person.member) : (person.member.person?.email ?? null))));
  const resendable = invitedGuests.flatMap((person) => {
    const email = guestEmailOf(person.member);
    return email ? [{ person, email: email.toLowerCase() }] : [];
  });
  const resend = useMutation({
    mutationFn: () => api.guests.invite(resendable.map(({ email }) => ({ email }))),
    onSuccess: async ({ items }) => {
      // Only an answer naming them a guest means the invitation went; anyone else is named with the rest left out.
      const sent = new Set(outcomeOf(items).resent.concat(outcomeOf(items).invited).map((email) => email.toLowerCase()));
      const missed = invitedGuests.filter((person) => !resendable.some((one) => one.person === person && sent.has(one.email)));
      notify([sent.size ? g.resent(sent.size) : null, missed.length ? g.notResent(missed.map(nameOf)) : null].filter(Boolean).join(' '), missed.length ? 'info' : 'success');
      onClear();
      await queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    },
    onError: (error) => notify(inviteFailureOf(error), 'danger'),
  });

  const run = useMutation({
    mutationFn: (change: Change) => {
      const people = change.kind === 'move' ? movers : selected;
      const ids = people.map(({ member }) => member._id);
      return change.kind === 'move' ? api.bulkMove(ids, change.unit._id) : change.kind === 'suspend' ? api.bulkSuspend(ids) : api.bulkRemove(ids);
    },
    onSuccess: async (result, change) => {
      setConfirming(null);
      setMoveTo(null);
      const report = reportOf(result, change.kind === 'move' ? movers : selected, change.kind);
      onReport(report.failed.length ? report : null);
      if (!report.failed.length)
        notify(change.kind === 'move' ? movedMessage(moving, change.unit) : change.kind === 'suspend' ? w.suspended(report.done) : w.deleted(report.done));
      onClear();
      await queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    },
    onError: (error, change) => {
      setConfirming(null);
      setMoveTo(null);
      notify(refusalOf(error, change.kind), 'danger');
      void queryClient.invalidateQueries({ queryKey: ['users', tenantId] }, { cancelRefetch: false });
    },
  });

  return (
    <>
      <BulkBar label={w.label} count={w.count(selected.length)} clearLabel={m.clear} onClear={onClear}>
        {forGuests ? (
          <>
            <AddToGroupMenu session={session} tenantId={tenantId} people={selected} guestsOnly isDisabled={run.isPending} onDone={onClear} />
            {mailto ? (
              <BulkLink icon="envelope" href={mailto}>
                {g.email}
              </BulkLink>
            ) : null}
            {invitedGuests.length ? (
              <BulkButton icon="mail" isDisabled={!resendable.length || resend.isPending || run.isPending} reason={resendable.length ? null : g.noEmails} onPress={() => resend.mutate()}>
                {g.resend}
              </BulkButton>
            ) : null}
          </>
        ) : (
          <>
            <ConsoleMenu
              look="bulk"
              icon="folder-move"
              label={m.move}
              heading={m.moveTo}
              sheet
              items={targets.map((unit) => ({ id: unit._id, label: unit.name, depth: depthOf(unit) }))}
              isDisabled={run.isPending || targets.length === 0}
              onAction={(id) => {
                const unit = targets.find((one) => one._id === id);
                if (!unit) return;
                if (movers.length) setMoveTo(unit);
                else notify(m.onlyGuests, 'info');
              }}
            />
            <AddToGroupMenu session={session} tenantId={tenantId} people={selected} isDisabled={run.isPending} onDone={onClear} counted={m} />
            {mailto ? (
              <BulkLink icon="envelope" href={mailto}>
                {g.email}
              </BulkLink>
            ) : null}
            <BulkButton icon="reset" isDisabled reason={m.resetLater}>
              {m.resetPasswords}
            </BulkButton>
          </>
        )}
        <BulkButton icon="pause-bars" isDisabled={locked || run.isPending} reason={locked ? m.locked : null} onPress={() => setConfirming('suspend')}>
          {m.suspend}
        </BulkButton>
        <BulkButton icon="trash" tone="danger" isDisabled={locked || run.isPending} reason={locked ? m.locked : null} onPress={() => setConfirming('delete')}>
          {forGuests ? g.remove : m.delete}
        </BulkButton>
      </BulkBar>
      {forGuests && confirming === 'delete' ? (
        <GuestRemoveDialog
          name={nameOf(selected[0]!)}
          count={selected.length}
          organisation={organisation}
          isPending={run.isPending}
          onConfirm={() => run.mutate({ kind: 'delete' })}
          onCancel={() => setConfirming(null)}
        />
      ) : null}
      <ConsoleDialog
        isOpen={!!confirming && !(forGuests && confirming === 'delete')}
        onOpenChange={(open) => (open || run.isPending ? undefined : setConfirming(null))}
        title={confirming === 'delete' ? w.deleteTitle(selected.length) : w.suspendTitle(selected.length)}
        icon={confirming === 'delete' ? 'trash' : 'pause-bars'}
        tone={confirming === 'delete' ? 'danger' : 'warning'}
        closeLabel={m.close}
        actions={
          <>
            <FlowButton variant="quiet" onPress={() => setConfirming(null)} isDisabled={run.isPending}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant={confirming === 'delete' ? 'danger' : 'ink'} isPending={run.isPending} pendingLabel={m.working} onPress={() => confirming && run.mutate({ kind: confirming })}>
              {confirming === 'delete' ? m.delete : m.suspend}
            </FlowButton>
          </>
        }
      >
        <p>{confirming === 'delete' ? w.deleteBody(organisation) : w.suspendBody}</p>
      </ConsoleDialog>
      {moveTo ? (
        <MovePeople
          isOpen
          people={moving}
          from={from}
          to={moveTo}
          units={units}
          note={guests.length ? m.guestsLeft(guests.length, nameOf(guests[0]!)) : undefined}
          isPending={run.isPending}
          onConfirm={() => {
            if (!run.isPending) run.mutate({ kind: 'move', unit: moveTo });
          }}
          onCancel={() => setMoveTo(null)}
        />
      ) : null}
    </>
  );
}
