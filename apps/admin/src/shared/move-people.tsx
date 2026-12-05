import { MovePeopleDialog } from '@yahel/ui';
import { moveMessages as m } from './messages';
import { trailOf } from './units';
import type { Unit } from './units';

export interface MovingPerson {
  id: string;
  /** Their full name, for the chips and a single move's title. */
  name: string;
  /** What a single move calls them in its button and its lines: "Move Kofi". */
  firstName: string;
}

export interface MovePeopleProps {
  isOpen: boolean;
  people: readonly MovingPerson[];
  /** The units they are in now, each once. */
  from: readonly Unit[];
  to: Unit;
  /** Every unit, to name the paths. */
  units: readonly Unit[];
  /** Anything said before the changes, such as who was left out of the move. */
  note?: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const whoOf = (people: readonly MovingPerson[]) => (people.length === 1 ? people[0]!.name : m.people(people.length));

/** The toast after a move: "Kofi Mensah moved to Design team. Changes can take up to 24 hours to reach everyone." */
export const movedMessage = (people: readonly MovingPerson[], to: Unit) => m.moved(whoOf(people), to.name);

/** The move confirmation in the console's words, for a person's page, the Users list and a unit's people alike. */
export function MovePeople({ isOpen, people, from, to, units, note, isPending, onConfirm, onCancel }: MovePeopleProps) {
  const one = people.length === 1 ? people[0]! : null;
  const only = from.length === 1 ? from[0]! : null;
  return (
    <MovePeopleDialog
      isOpen={isOpen}
      title={m.title(whoOf(people), to.name)}
      lede={m.lede}
      people={people}
      peopleLabel={m.peopleLabel}
      moreLabel={m.more}
      fromLabel={m.from}
      from={only ? trailOf(only, units) : m.differentUnits(from.length)}
      toLabel={m.to}
      to={trailOf(to, units)}
      points={[
        ...(note ? [{ icon: 'info' as const, text: note }] : []),
        { icon: 'filter', text: one ? m.settingsOne(one.firstName, to.name, only?.name ?? null) : m.settingsMany(to.name, only?.name ?? null) },
        { icon: 'check', text: one ? m.keepOne(one.firstName) : m.keepMany },
        { icon: 'clock', text: m.delay },
      ]}
      confirmLabel={m.confirm(one ? one.firstName : m.people(people.length))}
      pendingLabel={m.moving}
      cancelLabel={m.cancel}
      closeLabel={m.close}
      isPending={isPending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
