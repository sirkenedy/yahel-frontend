import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { ReactNode } from 'react';
import { FlowIcon } from '../flow/flow-icon';

export interface ConsoleSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** What the sheet asks or lists: "What do you want to add?". */
  title: string;
  /** The close button's name: "Close". */
  closeLabel: string;
  /** Names the sheet for assistive technology when it is not its title: "Choose features". */
  label?: string;
  /** A short status beside the title, such as "3 chosen". */
  aside?: ReactNode;
  children: ReactNode;
}

/**
 * A short list of choices that rises from the bottom of a phone screen: a grab handle, a title with a close button,
 * then the choices. It is only as tall as what it holds. Escape, the close button or pressing outside closes it;
 * focus stays inside while it is open and goes back to the button that opened it.
 */
export function ConsoleSheet({ isOpen, onOpenChange, title, closeLabel, label, aside, children }: ConsoleSheetProps) {
  return (
    <ModalOverlay className="ws-console-overlay ws-console-overlay--sheet" isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
      <Modal className="ws-console-sheet">
        <Dialog className="ws-console-sheet__dialog" aria-label={label}>
          <span className="ws-console-sheet__grab" aria-hidden="true" />
          <div className="ws-console-sheet__head">
            <Heading slot="title" className="ws-console-sheet__title">
              {title}
            </Heading>
            {aside}
            <Button className="ws-console-dialog__close ws-console-sheet__close" aria-label={closeLabel} onPress={() => onOpenChange(false)}>
              <FlowIcon name="close" />
            </Button>
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
