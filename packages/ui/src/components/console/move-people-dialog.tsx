import { FlowButton } from '../flow/flow-button';
import { FlowIcon } from '../flow/flow-icon';
import { ConsoleIcon } from './console-icon';
import type { ConsoleIconName } from './console-icon';
import { ConsoleDialog } from './console-dialog';

export interface MovePeopleDialogPerson {
  id: string;
  name: string;
}

export interface MovePeopleDialogPoint {
  icon: ConsoleIconName;
  text: string;
}

export interface MovePeopleDialogProps {
  isOpen: boolean;
  /** "Move Kofi Mensah to Design team?" or "Move 2 people to Lagos office?". */
  title: string;
  /** "Check what changes before they move." */
  lede: string;
  /** Everyone moving; the first four are shown as chips, the rest as `moreLabel`. */
  people: readonly MovePeopleDialogPerson[];
  /** Names the chips for assistive technology: "People moving". */
  peopleLabel: string;
  /** "+3 more". */
  moreLabel: (count: number) => string;
  fromLabel: string;
  /** Where they are now: a unit's path, or "2 different units". */
  from: string;
  toLabel: string;
  /** The destination's path. */
  to: string;
  /** What changes and what stays, each line led by its icon. */
  points: readonly MovePeopleDialogPoint[];
  /** "Move Kofi" or "Move 2 people". */
  confirmLabel: string;
  /** Shown on the confirm button while the move is under way. */
  pendingLabel: string;
  cancelLabel: string;
  closeLabel: string;
  /** While true the dialog can't be closed and the confirm button ignores further presses. */
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const SHOWN = 4;

/** The one confirmation every move of people between units goes through: who, from where, to where and what changes. It does not move anyone itself. */
export function MovePeopleDialog({ isOpen, title, lede, people, peopleLabel, moreLabel, fromLabel, from, toLabel, to, points, confirmLabel, pendingLabel, cancelLabel, closeLabel, isPending = false, onConfirm, onCancel }: MovePeopleDialogProps) {
  const rest = people.length - SHOWN;
  return (
    <ConsoleDialog
      isOpen={isOpen}
      onOpenChange={(open) => (open || isPending ? undefined : onCancel())}
      role="dialog"
      size="md"
      icon="folder-move"
      tone="info"
      titleSize="md"
      title={title}
      lede={lede}
      closeLabel={closeLabel}
      actions={
        <>
          <FlowButton variant="quiet" onPress={onCancel} isDisabled={isPending}>
            {cancelLabel}
          </FlowButton>
          <FlowButton variant="primary" isPending={isPending} pendingLabel={pendingLabel} onPress={onConfirm}>
            {confirmLabel}
          </FlowButton>
        </>
      }
    >
      <ul className="ws-console-move__people" aria-label={peopleLabel}>
        {people.slice(0, SHOWN).map((person) => (
          <li key={person.id} className="ws-console-move__chip" data-sensitive>
            {person.name}
          </li>
        ))}
        {rest > 0 ? <li className="ws-console-move__chip">{moreLabel(rest)}</li> : null}
      </ul>
      <dl className="ws-console-move__route">
        <div className="ws-console-move__stop">
          <dt>{fromLabel}</dt>
          <dd>{from}</dd>
        </div>
        <span className="ws-console-move__arrow" aria-hidden="true">
          <FlowIcon name="arrow-up" />
        </span>
        <div className="ws-console-move__stop" data-to>
          <dt>{toLabel}</dt>
          <dd>{to}</dd>
        </div>
      </dl>
      <ul className="ws-console-move__points">
        {points.map((point) => (
          <li key={point.text}>
            <span className="ws-console-move__icon" aria-hidden="true">
              <ConsoleIcon name={point.icon} />
            </span>
            <span>{point.text}</span>
          </li>
        ))}
      </ul>
    </ConsoleDialog>
  );
}
