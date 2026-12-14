import { useMutation, useQuery } from '@tanstack/react-query';
import type { BulkResult } from '@yahel/api-client';
import { useNavigate } from '@tanstack/react-router';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleDialog, ConsoleMenu, FlowButton, FlowNotice, FlowSwitch } from '@yahel/ui';
import { useState } from 'react';
import { notify } from '../../toast';
import { actionMessages, bulkMessages, moreMessages as m } from './messages';
import { nameOf, personOf } from './people';
import type { Person } from './people';
import { failureOf, useRefreshUsers } from './user-actions';
import { removedQuery } from './queries';
import { PersonFace } from './users-page';

export interface MoreMenuProps {
  session: AdminSession;
  tenantId: string;
  slot: string;
}

/** The Users page's further tools: custom fields, what people can edit, bringing in personal accounts and recently deleted accounts. */
export function MoreMenu({ session, tenantId, slot }: MoreMenuProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<'editing' | 'deleted' | null>(null);
  const removed = useQuery(removedQuery(session, tenantId));
  const close = () => setOpen(null);

  return (
    <>
      <ConsoleMenu
        icon="more"
        label={m.more}
        wide
        sheet
        items={[
          { id: 'fields', label: m.fields, detail: m.fieldsDetail, icon: 'add-field' },
          { id: 'editing', label: m.editing, detail: m.editingDetail, icon: 'pencil' },
          { id: 'personal', label: m.personal, detail: m.personalDetail, icon: 'sign-in' },
          { id: 'deleted', label: m.deleted, detail: m.deletedDetail(removed.data ? removed.data.meta.total : null), icon: 'trash' },
        ]}
        onAction={(id) => {
          if (id === 'fields') void navigate({ to: '/u/$slot/users/fields', params: { slot } });
          else if (id === 'personal') void navigate({ to: '/u/$slot/later/$page', params: { slot, page: 'unmanaged' } });
          else setOpen(id === 'editing' ? 'editing' : 'deleted');
        }}
      />
      <ConsoleDialog
        isOpen={open === 'editing'}
        onOpenChange={(isOpen) => (isOpen ? undefined : close())}
        role="dialog"
        size="md"
        title={m.editingTitle}
        lede={m.editingLede}
        closeLabel={m.close}
        actions={
          <>
            <FlowButton variant="quiet" onPress={close}>
              {m.cancel}
            </FlowButton>
            <FlowButton variant="primary" isDisabled aria-describedby="editing-why">
              {m.save}
            </FlowButton>
          </>
        }
      >
        <ul className="ws-console-switches">
          {m.editable.map(([label, detail]) => (
            <li key={label}>
              <span className="ws-console-person__text">
                <span>{label}</span>
                <span className="ws-console-person__sub">{detail}</span>
              </span>
              <FlowSwitch label={label} isSelected={false} isDisabled describedBy="editing-why" />
            </li>
          ))}
        </ul>
        <span id="editing-why" className="ws-console-hidden">
          {m.editingLater}
        </span>
      </ConsoleDialog>
      {open === 'deleted' ? <RecentlyDeleted session={session} tenantId={tenantId} onClose={close} /> : null}
    </>
  );
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const BULK_RESTORE_LIMIT = 50;

/** Whole days left to restore someone, or `null` once they can't be. */
export const daysLeftOf = (restorableUntil: string | null | undefined, now = Date.now()) => {
  const left = restorableUntil ? new Date(restorableUntil).getTime() - now : 0;
  return left > 0 ? Math.ceil(left / MS_PER_DAY) : null;
};

function RecentlyDeleted({ session, tenantId, onClose }: { session: AdminSession; tenantId: string; onClose: () => void }) {
  const removed = useQuery(removedQuery(session, tenantId));
  const refresh = useRefreshUsers(tenantId);
  const api = session.admin.tenants.members;
  const people = (removed.data?.items ?? []).map((member) => personOf(member, null));
  const restorable = people.filter(({ member }) => daysLeftOf(member.restorableUntil) !== null);
  const restore = useMutation({
    mutationFn: (person: Person) => api.restore(person.member._id),
    onSuccess: (_, person) => notify(actionMessages.done_.restored(nameOf(person))),
    onError: (error) => notify(failureOf(error), 'danger'),
    onSettled: () => refresh(),
  });
  const restoreAll = useMutation({
    mutationFn: async () => {
      const ids = restorable.map(({ member }) => member._id);
      const result: BulkResult = { succeeded: [], failed: [] };
      // The backend takes 50 at a time; batches go one after another so the seat count each sees is current.
      for (let start = 0; start < ids.length; start += BULK_RESTORE_LIMIT) {
        const batch = await api.bulkRestore(ids.slice(start, start + BULK_RESTORE_LIMIT));
        result.succeeded.push(...batch.succeeded);
        result.failed.push(...batch.failed);
      }
      return result;
    },
    onSuccess: ({ succeeded, failed }) => {
      if (!failed.length) return notify(m.restoredAll(succeeded.length));
      const named = failed.map(({ memberId, code }) => {
        const person = people.find(({ member }) => member._id === memberId);
        return bulkMessages.failedFor(person ? nameOf(person) : memberId, code in bulkMessages.why ? bulkMessages.why[code as keyof typeof bulkMessages.why] : bulkMessages.why.other);
      });
      notify(`${m.notRestored(succeeded.length, succeeded.length + failed.length)} ${named.join(' ')}`, 'danger');
    },
    onError: (error) => notify(failureOf(error), 'danger'),
    onSettled: () => refresh(),
  });
  const busy = restore.isPending || restoreAll.isPending;

  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(isOpen) => (isOpen ? undefined : onClose())}
      role="dialog"
      size="md"
      title={m.deletedTitle}
      lede={m.deletedLede}
      closeLabel={m.close}
      actions={
        <>
          {restorable.length > 1 ? (
            <FlowButton variant="quiet" onPress={() => restoreAll.mutate()} isPending={restoreAll.isPending} pendingLabel={actionMessages.working} isDisabled={busy}>
              {m.restoreAll}
            </FlowButton>
          ) : null}
          <FlowButton variant="quiet" onPress={onClose}>
            {m.done}
          </FlowButton>
        </>
      }
    >
      {removed.isPending ? (
        <div role="status" aria-label={m.deletedTitle} className="ws-skeleton console__placeholder" />
      ) : removed.isError ? (
        <FlowNotice tone="danger">{m.deletedFailed}</FlowNotice>
      ) : people.length === 0 ? (
        <p className="ws-console-muted">{m.deletedNone}</p>
      ) : (
        <ul className="users-removed">
          {people.map((person) => {
            const days = daysLeftOf(person.member.restorableUntil);
            const left = days === null ? m.expired : m.daysLeft(days);
            return (
              <li key={person.member._id}>
                <span className="ws-console-person">
                  <PersonFace person={person} />
                  <span className="ws-console-person__text">
                    <span>{nameOf(person)}</span>
                    <span className="ws-console-person__sub">{person.email ? `${person.email} · ${left}` : left}</span>
                  </span>
                </span>
                <FlowButton
                  variant="quiet"
                  size="small"
                  aria-label={m.restoreName(nameOf(person))}
                  isDisabled={days === null || busy}
                  isPending={restore.isPending && restore.variables?.member._id === person.member._id}
                  pendingLabel={actionMessages.working}
                  onPress={() => restore.mutate(person)}
                >
                  {m.restore}
                </FlowButton>
              </li>
            );
          })}
        </ul>
      )}
    </ConsoleDialog>
  );
}
