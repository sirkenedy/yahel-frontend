import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { AdminSession } from '../../shared/admin-session';
import { ConsoleDialog, ConsoleMenu, FlowButton, FlowNotice, FlowSwitch } from '@yahel/ui';
import { useState } from 'react';
import { moreMessages as m } from './messages';
import { nameOf, personOf } from './people';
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

function RecentlyDeleted({ session, tenantId, onClose }: { session: AdminSession; tenantId: string; onClose: () => void }) {
  const removed = useQuery(removedQuery(session, tenantId));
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
        <FlowButton variant="quiet" onPress={onClose}>
          {m.done}
        </FlowButton>
      }
    >
      {removed.isPending ? (
        <div role="status" aria-label={m.deletedTitle} className="ws-skeleton console__placeholder" />
      ) : removed.isError ? (
        <FlowNotice tone="danger">{m.deletedFailed}</FlowNotice>
      ) : removed.data.items.length === 0 ? (
        <p className="ws-console-muted">{m.deletedNone}</p>
      ) : (
        <ul className="users-removed">
          {removed.data.items.map((member) => personOf(member, null)).map((person) => (
            <li key={person.member._id}>
              <span className="ws-console-person">
                <PersonFace person={person} />
                <span className="ws-console-person__text">
                  <span>{nameOf(person)}</span>
                  <span className="ws-console-person__sub">{person.email ? `${person.email} · ${m.daysLeftUnknown}` : m.daysLeftUnknown}</span>
                </span>
              </span>
              <FlowButton variant="quiet" size="small" isDisabled aria-describedby="restore-why">
                {m.restore}
              </FlowButton>
            </li>
          ))}
        </ul>
      )}
      <span id="restore-why" className="ws-console-hidden">
        {m.restoreWhy}
      </span>
    </ConsoleDialog>
  );
}
