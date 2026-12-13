import { useMutation } from '@tanstack/react-query';
import type { ImportReport, ImportReportRow, ImportSkipReason } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import { useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf, fileRefusalOf } from './failures';
import { resourcesMessages } from './messages';
import { closeUnless, KindTile } from './parts';
import { useRefreshResources } from './queries';
import { saveFile } from '../../shared/save-file';

const m = resourcesMessages.upload;

const isReason = (reason: string | undefined): reason is ImportSkipReason => Boolean(reason && Object.hasOwn(m.reasons, reason));
const fieldOf = (field: string) => m.fields[field] ?? field;
const shown = (value: unknown) => (value === null || value === undefined || value === '' ? '—' : Array.isArray(value) ? value.join(', ') : String(value));

/** What a checked row will do, in a few words: what an update changes, or why the server skips the row. */
export function whatOf(kind: 'resources' | 'buildings', report: ImportReportRow): string {
  if (report.status === 'skipped') return isReason(report.reason) ? m.reasons[report.reason](report.context ?? {}, kind) : m.what.unknownReason;
  if (report.status === 'unchanged') return m.what.unchanged;
  if (report.status === 'created') return m.what.created;
  const changes = report.changes ?? [];
  if (!changes.length) return m.what.unchanged;
  return changes
    .map((change) => {
      if (change.field === 'floors' && typeof change.from === 'number' && typeof change.to === 'number') return m.what.addsFloors(change.to - change.from);
      if (change.field === 'buildingId' || change.field === 'floorId') return m.what.moved(fieldOf(change.field));
      return m.what.change(fieldOf(change.field), shown(change.from), shown(change.to));
    })
    .join(', ');
}

interface UploadDialogProps {
  session: AdminSession;
  tenantId: string;
  kind: 'resources' | 'buildings';
  onClose: () => void;
}

/** Upload a list of resources or of buildings: the template, the file, the server's check of every row (a dry run), then the change. */
export function UploadDialog({ session, tenantId, kind, onClose }: UploadDialogProps) {
  const refresh = useRefreshResources(tenantId);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const failed = (error: unknown) => setProblem(fileRefusalOf(error) ?? failureOf(error));
  const [dragging, setDragging] = useState(false);
  const isResources = kind === 'resources';
  const lists = isResources ? session.admin.tenants.resources : session.admin.tenants.buildings;
  const check = useMutation({ mutationFn: (chosen: File): Promise<ImportReport> => lists.import(chosen, { dryRun: true }), onError: failed });
  const apply = useMutation({
    mutationFn: (chosen: File) => lists.import(chosen, { dryRun: false }),
    onSuccess: async (report) => {
      const { created, updated, skipped } = report.summary;
      notify((isResources ? m.resourcesDone : m.buildingsDone)(created, updated, skipped), skipped ? 'danger' : 'success');
      onClose();
      await refresh();
    },
    onError: failed,
  });
  const download = async (current: boolean) => {
    try {
      const saved = current ? await lists.export() : await lists.template();
      const name = saved.filename ?? `${kind}${current ? '' : '-template'}.csv`;
      saveFile(name, saved.blob);
      notify(m.downloaded(name), 'info');
    } catch (error) {
      failed(error);
    }
  };
  // A copy of the bytes the server checked, so confirming applies those rows even if the file changes on disk.
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setProblem(null);
    const copy = await chosen.arrayBuffer().then(
      (bytes) => new File([bytes], chosen.name, { type: chosen.type }),
      () => null,
    );
    if (!copy) return setProblem(m.refused.notAFile);
    setFile(copy);
    check.mutate(copy);
  };
  const reset = () => {
    setFile(null);
    setProblem(null);
    check.reset();
    if (input.current) input.current.value = '';
  };
  const report = check.data;
  const summary = report?.summary;
  const ready = summary ? summary.created + summary.updated : 0;

  return (
    <ConsoleDialog
      actionSize="console"
      isOpen
      role="dialog"
      size="lg"
      onOpenChange={closeUnless(apply.isPending, onClose)}
      icon="upload"
      title={isResources ? m.resourcesTitle : m.buildingsTitle}
      lede={isResources ? m.resourcesLede : m.buildingsLede}
      closeLabel={resourcesMessages.close}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={apply.isPending}>
            {resourcesMessages.cancel}
          </FlowButton>
          {summary ? (
            <FlowButton variant="primary" isDisabled={!ready} isPending={apply.isPending} pendingLabel={m.pending} onPress={() => file && apply.mutate(file)}>
              {ready ? m.confirm(summary.created, summary.updated) : m.nothingToDo}
            </FlowButton>
          ) : null}
        </>
      }
    >
      <input ref={input} type="file" accept=".csv,text/csv" className="ws-console-hidden" aria-label={m.fileLabel} tabIndex={-1} onChange={(event) => void read(event.target.files?.[0])} />
      {file ? (
        <div className="res-upload">
          <div className="res-upload__file">
            <KindTile kind="file" />
            <span className="res-upload__filetext">
              <span className="res-upload__filename">{file.name}</span>
              <span className="res-quiet" role="status">
                {check.isPending ? m.checking : summary ? m.summary(kind, summary.created, summary.updated, summary.unchanged, summary.skipped) : null}
              </span>
            </span>
            <FlowButton variant="link" onPress={reset} isDisabled={apply.isPending}>
              {m.chooseAnother}
            </FlowButton>
          </div>
          {report ? (
            <ul className="res-upload__rows" aria-label={m.rows}>
              {report.rows.map((row) => (
                <li key={row.row} className="res-upload__row" data-tone={row.status} data-kind={kind}>
                  <span className="res-upload__n">{m.row(row.row)}</span>
                  {isResources ? (
                    <>
                      <span className="res-upload__what">
                        <strong>{row.key}</strong> · {whatOf(kind, row)}
                      </span>
                      <span className="res-tag" data-tone={row.status}>
                        {m.status[row.status]}
                      </span>
                    </>
                  ) : (
                    <span className="res-upload__what">
                      <strong>{row.key}</strong>
                      <span className="res-upload__status">
                        {row.status === 'created' ? m.status.created : m.statusWhat(m.status[row.status], whatOf(kind, row))}
                      </span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          ) : check.isPending ? (
            <div role="status" aria-label={m.checking} className="ws-skeleton res-skeleton" />
          ) : null}
        </div>
      ) : (
        <>
          <ol className="res-steps" data-layout={isResources ? undefined : 'list'}>
            <li className="res-steps__step">
              <span className="res-steps__n" aria-hidden="true">
                1
              </span>
              <span className="res-steps__body">
                <span className="res-steps__title">{isResources ? m.resourcesStep1 : m.buildingsStep1}</span>
                <span className="res-quiet">{isResources ? m.resourcesStep1Detail : m.buildingsStep1Detail}</span>
                <span className="res-steps__buttons">
                  <FlowButton variant="quiet" size="small" icon="download" onPress={() => void download(false)}>
                    {m.blank}
                  </FlowButton>
                  <FlowButton variant="quiet" size="small" icon="download" onPress={() => void download(true)}>
                    {isResources ? m.currentResources : m.currentBuildings}
                  </FlowButton>
                </span>
              </span>
            </li>
            <li className="res-steps__step">
              <span className="res-steps__n" aria-hidden="true">
                2
              </span>
              <span className="res-steps__body">
                <span className="res-steps__title">{m.step2}</span>
                <span className="res-quiet">{isResources ? m.resourcesStep2Detail : m.buildingsStep2Detail}</span>
                <button
                  type="button"
                  className="res-drop"
                  data-dragging={dragging || undefined}
                  onClick={() => input.current?.click()}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    void read(event.dataTransfer.files[0]);
                  }}
                >
                  <FlowIcon name="upload" />
                  {m.choose}
                </button>
              </span>
            </li>
          </ol>
          {isResources ? (
            <p className="res-note">
              <FlowIcon name="info" />
              <span>{m.warning}</span>
            </p>
          ) : null}
        </>
      )}
      {problem ? <FlowNotice tone="danger">{problem}</FlowNotice> : null}
    </ConsoleDialog>
  );
}
