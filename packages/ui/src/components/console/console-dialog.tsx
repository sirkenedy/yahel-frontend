import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleIcon } from './console-icon';
import type { ConsoleIconName } from './console-icon';

export interface ConsoleDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** A question for a confirmation: "Delete Tunde Bakare?". */
  title: string;
  /** What will happen: the consequence, stated plainly. */
  children: ReactNode;
  /** Cancel first, then the action. The destructive action is never the default. */
  actions: ReactNode;
  /** `alertdialog` for a confirmation that interrupts; it cannot be dismissed by pressing outside. */
  role?: 'dialog' | 'alertdialog';
  /** One line under the title. */
  lede?: ReactNode;
  /** Shows a close button with this name in the corner. */
  closeLabel?: string;
  /** The board's width: `sm` 520, `md` 560, `lg` 600. */
  size?: 'sm' | 'md' | 'lg';
  /** A tile before the title, in the dialog's tone: a pause for suspending, a bin for removing. */
  icon?: ConsoleIconName;
  tone?: 'info' | 'warning' | 'danger' | 'success';
  /** `md`: the 22 px title a record's dialogs use; `lg` (24 px) is for a page's own dialogs. A dialog with an icon is always `md`. */
  titleSize?: 'md' | 'lg';
  /** `console`: 44 px actions, as the buildings and resources boards draw them. `regular` (the default): 52 px. */
  actionSize?: 'regular' | 'console';
}

/** A modal dialog over the console: a title, what it means, and the choices. Escape closes it; focus stays inside. */
export function ConsoleDialog({ isOpen, onOpenChange, title, children, actions, role = 'alertdialog', lede, closeLabel, size = 'sm', icon, tone = 'info', titleSize = 'lg', actionSize }: ConsoleDialogProps) {
  return (
    <ModalOverlay className="ws-console-overlay" isOpen={isOpen} onOpenChange={onOpenChange} isDismissable={role === 'dialog'}>
      <Modal className="ws-console-modal" data-size={size}>
        <Dialog className="ws-console-dialog" role={role} data-icon={icon ? true : undefined} data-title={titleSize === 'md' ? 'md' : undefined}>
          <div className="ws-console-dialog__head">
            {icon ? (
              <span className="ws-console-dialog__glyph" data-tone={tone} aria-hidden="true">
                <ConsoleIcon name={icon} />
              </span>
            ) : null}
            <span className="ws-console-dialog__titles">
              <Heading slot="title" className="ws-console-dialog__title">
                {title}
              </Heading>
              {lede ? <span className="ws-console-dialog__lede">{lede}</span> : null}
            </span>
            {closeLabel ? (
              <Button className="ws-console-dialog__close" aria-label={closeLabel} onPress={() => onOpenChange(false)}>
                <FlowIcon name="close" />
              </Button>
            ) : null}
          </div>
          <div className="ws-console-dialog__body">{children}</div>
          <div className="ws-console-dialog__actions" data-size={actionSize === 'console' ? actionSize : undefined}>
            {actions}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** A list of what something means, each line led by a small accent icon. */
export function ConsolePoints({ items, icon = 'check' }: { items: readonly string[]; icon?: ConsoleIconName }) {
  return (
    <ul className="ws-console-points">
      {items.map((item) => (
        <li key={item}>
          <ConsoleIcon name={icon} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
