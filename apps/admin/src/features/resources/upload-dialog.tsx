import { useMutation } from '@tanstack/react-query';
import type { BuildingImportRow, ImportReport, ImportReportRow, ResourceImportRow } from '@yahel/api-client';
import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice, StatusTag } from '@yahel/ui';
import { useRef, useState } from 'react';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { failureOf, isBuildingListMissing } from './failures';
import { resourcesMessages } from './messages';
import { closeUnless, KindTile } from './parts';
import { useRefreshResources } from './queries';
import { buildingsFile, readBuildingsFile, readResourcesFile, resourcesFile, saveFile } from './resource-file';
import type { CsvFile } from './resource-file';

const m = resourcesMessages.upload;

type Row = ResourceImportRow | BuildingImportRow;

const floorsIn = (value: string | number | null) => (typeof value === 'string' ? value.split(/[,;|]/).map((one) => one.trim()).filter(Boolean) : []);

/** What a checked row will do, in a few words: where a new one goes, what an update changes, or why a row is skipped (the server's sentence). */
export function whatOf(kind: 'resources' | 'buildings', row: Row | undefined, report: ImportReportRow): string {
  if (report.status === 'skipped') return report.reason ?? resourcesMessages.failed.invalid;
  if (report.status === 'update') {
    const changes = report.changes ?? [];
    if (!changes.length) return m.what.noChange;
    return changes
      .map((change) => {
        if (change.field === 'floors') {
          const before = floorsIn(change.from).map((one) => one.toLowerCase());
          return m.what.addsFloors(floorsIn(change.to).filter((one) => !before.includes(one.toLowerCase())));
        }
        return m.what.change(change.field, String(change.from ?? '—'), String(change.to ?? '—'));
      })
      .join(', ');
  }
  if (!row) return '';
  if (kind === 'resources') {
    const one = row as ResourceImportRow;
    const place = [one.building, one.floor].filter(Boolean).join(', ');
    return one.category === 'equipment' ? m.what.equipment(place) : m.what.newResource(place, one.capacity ?? null);
  }
  const one = row as BuildingImportRow;
  return m.what.newBuilding([one.city, one.state].filter(Boolean).join(', '), one.floors.length);
}

const tone = { new: 'success', update: 'info', skipped: 'warning' } as const;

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
  const [file, setFile] = useState<{ name: string; rows: Row[] } | null>(null);
  const [problem, setProblem] = useState<{ text: string; tone: 'danger' | 'info' } | null>(null);
  const said = (text: string) => setProblem({ text, tone: 'danger' });
  const failed = (error: unknown) => setProblem(isBuildingListMissing(kind, error) ? { text: m.buildingsSoon, tone: 'info' } : { text: failureOf(error), tone: 'danger' });
  const [dragging, setDragging] = useState(false);
  const isResources = kind === 'resources';
  const run = (rows: Row[], dryRun: boolean): Promise<ImportReport> =>
    isResources ? session.admin.tenants.resources.import(rows as ResourceImportRow[], { dryRun }) : session.admin.tenants.buildings.import(rows as BuildingImportRow[], { dryRun });
  const check = useMutation({ mutationFn: (rows: Row[]) => run(rows, true), onError: failed });
  const apply = useMutation({
    mutationFn: (rows: Row[]) => run(rows, false),
    onSuccess: async (report) => {
      const { new: added, update: updated, skipped } = report.summary;
      notify((isResources ? m.resourcesDone : m.buildingsDone)(added, updated, skipped), skipped ? 'danger' : 'success');
      onClose();
      await refresh();
    },
    onError: failed,
  });
  const download = async (current: boolean) => {
    const name = `${kind}${current ? '' : '-template'}.csv`;
    let csv: CsvFile;
    try {
      csv = isResources ? resourcesFile(current ? await session.admin.tenants.resources.export() : []) : buildingsFile(current ? await session.admin.tenants.buildings.export() : []);
    } catch (error) {
      return isBuildingListMissing(kind, error) ? setProblem({ text: m.buildingsDownloadSoon, tone: 'info' }) : failed(error);
    }
    saveFile(name, csv);
    notify(m.downloaded(name), 'info');
  };
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setProblem(null);
    check.reset();
    let text: string;
    try {
      text = await chosen.text();
    } catch {
      return said(m.unreadable);
    }
    const answer = isResources ? readResourcesFile(text) : readBuildingsFile(text);
    if (!answer.ok) {
      setFile(null);
      return said(answer.problem);
    }
    setFile({ name: chosen.name, rows: answer.rows });
    check.mutate(answer.rows);
  };
  const reset = () => {
    setFile(null);
    setProblem(null);
    check.reset();
    if (input.current) input.current.value = '';
  };
  const report = check.data;
  const summary = report?.summary;
  const ready = summary ? summary.new + summary.update : 0;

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
            <FlowButton variant="primary" isDisabled={!ready} isPending={apply.isPending} pendingLabel={m.pending} onPress={() => file && apply.mutate(file.rows)}>
              {ready ? m.confirm(summary.new, summary.update) : m.nothingToDo}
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
                {check.isPending ? m.checking : summary ? (isResources ? m.checked(report.rows.length) : m.buildingSummary(summary.new, summary.update, summary.skipped)) : null}
              </span>
            </span>
            <FlowButton variant="link" onPress={reset} isDisabled={apply.isPending}>
              {m.chooseAnother}
            </FlowButton>
          </div>
          {report ? (
            <ul className="res-upload__rows" aria-label={m.rows}>
              {report.rows.map((row) => (
                <li key={row.row} className="res-upload__row" data-tone={row.status}>
                  <span className="res-upload__n">{m.row(row.row)}</span>
                  <span className="res-upload__what">
                    <strong>{row.name}</strong> · {whatOf(kind, file.rows[row.row - 1], row)}
                  </span>
                  <StatusTag tone={tone[row.status]}>{m.status[row.status]}</StatusTag>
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
      {problem ? <FlowNotice tone={problem.tone}>{problem.text}</FlowNotice> : null}
    </ConsoleDialog>
  );
}
