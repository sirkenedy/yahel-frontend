import { ConsoleDialog, FlowButton, FlowIcon, FlowNotice } from '@yahel/ui';
import type { ReactNode } from 'react';
import { directorySettingsMessages } from './messages';
import type { ChangeRow } from './settings';

const m = directorySettingsMessages;

/** "Discard unsaved changes?", asked before a switch of unit, group, user, tab or page would lose a draft. */
export function LeaveDialog({ isOpen, text, onKeep, onDiscard }: { isOpen: boolean; text: string; onKeep: () => void; onDiscard: () => void }) {
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open ? undefined : onKeep())}
      role="dialog"
      titleSize="md"
      title={m.leave.title}
      closeLabel={m.close}
      actionSize="console"
      actions={
        <>
          <FlowButton variant="quiet" onPress={onKeep}>
            {m.leave.keep}
          </FlowButton>
          <FlowButton variant="primary" onPress={onDiscard}>
            {m.leave.discard}
          </FlowButton>
        </>
      }
    >
      <p className="ds-dialog-text">{text}</p>
    </ConsoleDialog>
  );
}

export interface ConfirmDialogProps {
  title: string;
  /** What will happen, and what it changes. */
  children: ReactNode;
  confirmLabel: string;
  /** `danger` for a confirm that removes. */
  tone?: 'danger';
  isPending: boolean;
  /** Why the last try failed. */
  problem?: string | null;
  onConfirm: () => void;
  onClose: () => void;
  /** The confirm waits for something, such as a preview still loading. */
  isConfirmDisabled?: boolean;
}

/** A question before an action that applies at once: Use the parent's setting, Remove setting, Make it one, Turn it on, Delete. */
export function ConfirmDialog({ title, children, confirmLabel, tone, isPending, problem, onConfirm, onClose, isConfirmDisabled }: ConfirmDialogProps) {
  return (
    <ConsoleDialog
      isOpen
      onOpenChange={(open) => (open || isPending ? undefined : onClose())}
      role="dialog"
      titleSize="md"
      title={title}
      closeLabel={m.close}
      actionSize="console"
      actions={
        <>
          <FlowButton variant="quiet" onPress={onClose} isDisabled={isPending}>
            {m.cancel}
          </FlowButton>
          <FlowButton variant={tone === 'danger' ? 'danger' : 'primary'} onPress={onConfirm} isPending={isPending} isDisabled={isConfirmDisabled}>
            {confirmLabel}
          </FlowButton>
        </>
      }
    >
      {children}
      {problem ? <FlowNotice tone="danger">{problem}</FlowNotice> : null}
    </ConsoleDialog>
  );
}

/** A dialog with only Close, for something that can't be done yet. */
export function BlockedDialog({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  return (
    <ConsoleDialog isOpen onOpenChange={(open) => (open ? undefined : onClose())} role="dialog" titleSize="md" title={title} closeLabel={m.close} actionSize="console" actions={
        <FlowButton variant="primary" onPress={onClose}>
          {m.close}
        </FlowButton>
      }>
      <p className="ds-dialog-text">{text}</p>
    </ConsoleDialog>
  );
}

/** What a change does, field by field: the value before, struck through, and after. */
export function ChangeList({ rows, look = 'lines' }: { rows: readonly ChangeRow[]; look?: 'lines' | 'boxes' }) {
  if (!rows.length) return null;
  return (
    <ul className="ds-changes" data-look={look}>
      {rows.map((row) => (
        <li key={row.label} className="ds-changes__row">
          <span className="ds-changes__label">{row.label}</span>
          <span className="ds-changes__values">
            <span className="ds-changes__from">
              <span className="ws-console-hidden">{m.inherit.from(row.from)}</span>
              <span aria-hidden="true">{row.from}</span>
            </span>
            <FlowIcon name="forward" />
            <span className="ds-changes__to">
              <span className="ws-console-hidden">{m.inherit.to(row.to)}</span>
              <span aria-hidden="true">{row.to}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
