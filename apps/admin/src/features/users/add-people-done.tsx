import { AccountFace, ConsolePage, FlowButton, FlowIcon, FlowLink } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { addMessages, userMessages } from './messages';

const m = { ...addMessages.done, page: addMessages.title, usersBack: userMessages.usersBack };

export interface AddedPerson {
  name: string;
  email: string;
  unit: string;
  /** Where the sign-in details went, or `null` when they went to the administrator who added them. */
  sentTo: string | null;
}

export interface AddPeopleDoneProps {
  added: readonly AddedPerson[];
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  onMore: () => void;
}

/** Who was just added, with where each one's sign-in details went. */
export function AddPeopleDone({ added, slot, crumbs, crumbsLabel, onMore }: AddPeopleDoneProps) {
  return (
    <div className="add-done">
      <ConsolePage
        back={{ href: `/u/${slot}/users`, label: m.usersBack }}
        crumbs={[...crumbs, { label: m.page }]}
        crumbsLabel={crumbsLabel}
        title={m.title(added.length)}
        lede={m.lede}
        ledeLook="prose"
        leading={
          <span className="add-done__mark" aria-hidden="true">
            <FlowIcon name="check" />
          </span>
        }
      >
        <div className="add-done__card">
          <ul className="add-done__list" aria-label={m.list}>
            {added.map((person) => (
              <li key={person.email} className="add-done__person">
                <AccountFace name={person.name} email={person.email} size="small" />
                <span className="add-done__who" data-sensitive="">
                  <span className="add-done__name">{person.name}</span>
                  <span className="add-done__meta">{m.meta(person.email, person.unit)}</span>
                  <span className="add-done__sent">{person.sentTo ? m.sentTo(person.sentTo) : m.sentToYou}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="add-done__actions">
          <FlowLink variant="primary" href={`/u/${slot}/users`}>
            {m.back}
          </FlowLink>
          <FlowButton variant="quiet" icon="plus" onPress={onMore}>
            {m.more}
          </FlowButton>
        </div>
      </ConsolePage>
    </div>
  );
}
