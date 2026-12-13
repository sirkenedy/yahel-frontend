import { useMutation, useQueries } from '@tanstack/react-query';
import type { GuestListQuery } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowChip, FlowChips, FlowIcon, FlowNotice } from '@yahel/ui';
import { useId, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { saveFile } from '../../shared/save-file';
import { notify } from '../../toast';
import { downloadFailureOf } from './guest-failures';
import { guestsMessages, personWords as w } from './messages';
import { statusFilters } from './people';
import type { StatusFilter } from './people';
import { guestsCountQuery } from './queries';

const m = guestsMessages.downloadDialog;

export interface GuestDownloadDialogProps {
  session: AdminSession;
  tenantId: string;
  /** The list's search, which the file keeps. */
  search: string;
  /** The list's status, which the dialog starts from. */
  status: StatusFilter;
  onClose: () => void;
}

/** Download guests: which status, how many that is, and the server's CSV of them, saved as the Buildings and resources lists are. */
export function GuestDownloadDialog({ session, tenantId, search, status: start, onClose }: GuestDownloadDialogProps) {
  const [status, setStatus] = useState<StatusFilter>(start);
  const [format, setFormat] = useState<'sheets' | 'csv'>('csv');
  const sheetsWhy = useId();
  const queryOf = (one: StatusFilter): GuestListQuery => ({ search: search || undefined, status: one === 'all' ? undefined : one });
  const counts = useQueries({ queries: statusFilters.map((one) => guestsCountQuery(session, tenantId, queryOf(one))) });
  const count = counts[statusFilters.indexOf(status)]?.data;
  const save = useMutation({
    mutationFn: () => session.admin.tenants.members.guests.export(queryOf(status)),
    onSuccess: (file) => {
      const name = file.filename ?? m.fileName;
      saveFile(name, file.blob);
      notify(m.done(name), 'info');
      onClose();
    },
    onError: (error) => notify(downloadFailureOf(error), 'danger'),
  });

  return (
    <ConsoleDialog
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={(open) => (open || save.isPending ? undefined : onClose())}
      title={m.title}
      lede={m.lede}
      closeLabel={m.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={save.isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton
            variant="primary"
            icon="download"
            isDisabled={count === 0 || format !== 'csv'}
            isPending={save.isPending}
            pendingLabel={m.preparing}
            aria-describedby={format === 'sheets' ? sheetsWhy : undefined}
            onPress={() => save.mutate()}
          >
            {m.download(count ?? 0)}
          </FlowButton>
        </>
      }
    >
      <div className="ws-console-group">
        <p className="ws-console-section-label" aria-hidden="true">
          {m.status}
        </p>
        <FlowChips label={m.statusLabel} isLabelHidden value={status} onChange={setStatus} layout="filter">
          {statusFilters.map((one, index) => (
            <FlowChip key={one} value={one} badge={counts[index]?.data === undefined ? undefined : String(counts[index].data)}>
              {one === 'all' ? guestsMessages.all : w.status[one]}
            </FlowChip>
          ))}
        </FlowChips>
        {counts.some((one) => one.isError) ? (
          <FlowNotice
            tone="warning"
            actions={
              <FlowButton variant="quiet" size="small" onPress={() => counts.forEach((one) => void one.refetch())}>
                {guestsMessages.tryAgain}
              </FlowButton>
            }
          >
            {m.countFailed}
          </FlowNotice>
        ) : null}
        {count === undefined ? null : (
          <p className="guests-download__count" data-none={count === 0 ? true : undefined} role="status">
            {count ? m.count(count, status, search) : m.none}
          </p>
        )}
      </div>
      <div className="ws-console-group">
        <p className="ws-console-section-label">{m.details}</p>
        <p className="guests-download__details">{m.detailsBody}</p>
      </div>
      <div className="ws-console-group">
        <FlowChips label={m.format} value={format} onChange={setFormat} layout="segmented">
          <FlowChip value="sheets" describedBy={sheetsWhy}>
            {m.sheets}
          </FlowChip>
          <FlowChip value="csv">{m.csv}</FlowChip>
        </FlowChips>
        <span id={sheetsWhy} className="ws-flow-hidden">
          {m.sheetsWhy}
        </span>
      </div>
      <p className="ws-console-lock">
        <FlowIcon name="lock" />
        {m.never}
      </p>
    </ConsoleDialog>
  );
}
