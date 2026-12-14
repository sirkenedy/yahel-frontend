import { isApiError } from '@yahel/api-client';
import { AccountFace, ConsolePage, FlowButton, FlowIcon, FlowLink, FlowNotice, StatusTag } from '@yahel/ui';
import type { ConsoleCrumb } from '@yahel/ui';
import { useId, useState } from 'react';
import { flushSync } from 'react-dom';
import type { AdminSession } from '../../shared/admin-session';
import { notify } from '../../toast';
import { EMAIL } from './add-people';
import { actionMessages, addMessages, userMessages } from './messages';

const m = { ...addMessages.done, page: addMessages.title, usersBack: userMessages.usersBack };

export interface AddedPerson {
  memberId: string;
  name: string;
  email: string;
  unit: string;
  /** Shown on this page only, and never kept anywhere else. */
  temporaryPassword: string;
  /** Where the sign-in details were emailed when the account was made, or `null` when nothing was sent. */
  sentTo: string | null;
  /** The address typed on the form, to prefill where to send them. */
  sendTo: string;
}

interface Card {
  to: string;
  sentTo: string | null;
  password: string;
  shown: boolean;
  editing: boolean;
  /** A send from this page issued a new password, so the one shown replaces the earlier one. */
  renewed: boolean;
  error: string | null;
  pending: boolean;
}

export interface AddPeopleDoneProps {
  session: AdminSession;
  added: readonly AddedPerson[];
  slot: string;
  crumbs: ConsoleCrumb[];
  crumbsLabel: string;
  onMore: () => void;
}

const domainOf = (address: string) => address.slice(address.lastIndexOf('@') + 1).toLowerCase();

const sendFailure = (error: unknown, to: string) => {
  if (!isApiError(error)) return m.failed.server;
  if (error.status === 0) return m.failed.offline;
  switch (error.code) {
    // The backend names the field for an address on the organisation's own domains, lists a malformed one under
    // `validationErrors`, and refuses without either an account that is already set up.
    case 'VALIDATION_ERROR':
      if (error.details.field === 'sendTo') return m.ownDomain(domainOf(to));
      return error.validationErrors?.length ? m.failed.badEmail : m.failed.setUp;
    case 'MFA_REQUIRED':
      return actionMessages.failed.secondStep;
    case 'FORBIDDEN':
      return actionMessages.failed.forbidden;
    case 'RESOURCE_NOT_FOUND':
      return m.failed.gone;
    default:
      return m.failed.server;
  }
};

const copy = (text: string, done: string) => {
  if (!navigator.clipboard) return notify(m.copyFailed, 'danger');
  void navigator.clipboard.writeText(text).then(
    () => notify(done),
    () => notify(m.copyFailed, 'danger'),
  );
};

/** Who was just added, with each one's username and temporary password, and a way to email them sign-in instructions. */
export function AddPeopleDone({ session, added, slot, crumbs, crumbsLabel, onMore }: AddPeopleDoneProps) {
  const id = useId();
  const [cards, setCards] = useState<Record<string, Card>>(() =>
    Object.fromEntries(added.map((person) => [person.memberId, { to: person.sentTo ?? person.sendTo, sentTo: person.sentTo, password: person.temporaryPassword, shown: false, editing: !person.sentTo, renewed: false, error: null, pending: false }])),
  );
  const [sendingAll, setSendingAll] = useState(false);
  const update = (memberId: string, patch: Partial<Card>) => setCards((current) => ({ ...current, [memberId]: { ...current[memberId]!, ...patch } }));

  const unsent = added.filter((person) => !cards[person.memberId]!.sentTo);
  const addressed = unsent.filter((person) => EMAIL.test(cards[person.memberId]!.to.trim()));
  const ready = addressed.filter((person) => !cards[person.memberId]!.pending);

  const send = async (person: AddedPerson) => {
    const to = cards[person.memberId]!.to.trim();
    if (!EMAIL.test(to)) {
      update(person.memberId, { error: m.badEmail });
      return false;
    }
    update(person.memberId, { pending: true, error: null });
    try {
      const answer = await session.admin.tenants.members.sendSignInInstructions(person.memberId, to);
      update(person.memberId, { pending: false, to: answer.sentTo, sentTo: answer.sentTo, password: answer.temporaryPassword, renewed: true, editing: false });
      return true;
    } catch (error) {
      update(person.memberId, { pending: false, error: sendFailure(error, to) });
      return false;
    }
  };
  const sendOne = async (person: AddedPerson) => {
    const to = cards[person.memberId]!.to.trim();
    if (await send(person)) notify(m.sentToast(to));
  };
  // There is no bulk route: one request per person, each card showing its own outcome.
  const sendAll = async () => {
    if (!ready.length || sendingAll) return;
    setSendingAll(true);
    const sent = (await Promise.all(ready.map(send))).filter(Boolean).length;
    setSendingAll(false);
    if (sent === 1 && ready.length === 1) notify(m.sentToast(cards[ready[0]!.memberId]!.to.trim()));
    else if (sent) notify(m.sentToMany(sent));
  };
  // A printout is for handing over details, so every password is shown before the print dialog opens.
  const print = () => {
    flushSync(() => setCards((current) => Object.fromEntries(Object.entries(current).map(([memberId, card]) => [memberId, { ...card, shown: true }]))));
    window.print();
  };
  const copyAll = () => copy(added.map((person) => m.details(person.name, person.email, cards[person.memberId]!.password)).join('\n\n'), m.allCopied(added.length));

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
        <FlowNotice tone="warning" icon="eye-off">
          {m.onlyHere}
        </FlowNotice>
        <div className="add-done__tools">
          <FlowButton variant="quiet" size="small" icon="copy" onPress={copyAll}>
            {m.copyAll}
          </FlowButton>
          <FlowButton variant="quiet" size="small" icon="document" onPress={print}>
            {m.print}
          </FlowButton>
        </div>
        <ul className="add-done__list" aria-label={m.list}>
          {added.map((person) => {
            const card = cards[person.memberId]!;
            const field = `${id}-${person.memberId}`;
            return (
              <li key={person.memberId} className="add-done__card" aria-label={person.name}>
                <div className="add-done__head">
                  <AccountFace name={person.name} email={person.email} size="small" />
                  <span className="add-done__who" data-sensitive="">
                    <span className="add-done__name">{person.name}</span>
                    <span className="add-done__meta">{person.unit}</span>
                  </span>
                  {card.sentTo ? (
                    <StatusTag tone="success" icon="check">
                      {m.sent}
                    </StatusTag>
                  ) : (
                    <StatusTag>{m.notSent}</StatusTag>
                  )}
                </div>
                <div className="add-done__creds">
                  <div className="add-done__cred">
                    <span className="add-done__label">{m.username}</span>
                    <span className="add-done__value" data-sensitive="">
                      <span className="add-done__text">{person.email}</span>
                      <FlowButton variant="round" aria-label={m.copyUsername} onPress={() => copy(person.email, m.usernameCopied)}>
                        <FlowIcon name="copy" />
                      </FlowButton>
                    </span>
                  </div>
                  <div className="add-done__cred">
                    <span className="add-done__label">{m.password}</span>
                    <span className="add-done__value" data-sensitive="">
                      {card.shown ? (
                        <code className="add-done__text add-done__secret">{card.password}</code>
                      ) : (
                        <span className="add-done__text add-done__secret">
                          <span aria-hidden="true">{'•'.repeat(12)}</span>
                          <span className="ws-console-hidden">{m.hidden}</span>
                        </span>
                      )}
                      <FlowButton variant="round" aria-label={card.shown ? m.hidePassword : m.showPassword} onPress={() => update(person.memberId, { shown: !card.shown })}>
                        <FlowIcon name={card.shown ? 'eye-off' : 'eye'} />
                      </FlowButton>
                      <FlowButton variant="round" aria-label={m.copyPassword} onPress={() => copy(card.password, m.passwordCopied)}>
                        <FlowIcon name="copy" />
                      </FlowButton>
                    </span>
                  </div>
                </div>
                {card.renewed ? <p className="add-done__renewed">{m.newPassword}</p> : null}
                {card.editing ? (
                  <div className="add-done__sendto">
                    <label htmlFor={field}>{m.sendTo}</label>
                    <span className="add-done__send" data-invalid={card.error ? true : undefined}>
                      <input
                        id={field}
                        type="email"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder={m.sendToPlaceholder}
                        value={card.to}
                        onChange={(event) => update(person.memberId, { to: event.target.value, error: null })}
                        aria-invalid={!!card.error}
                        aria-describedby={card.error ? `${field}-error ${field}-new` : `${field}-new`}
                      />
                      <FlowButton variant="chip" icon="mail" aria-label={m.sendFor(person.name)} isPending={card.pending} pendingLabel={m.sending} onPress={() => void sendOne(person)}>
                        {m.send}
                      </FlowButton>
                    </span>
                    <span id={`${field}-new`} className="add-done__hint">{m.sendMakesNew}</span>
                    {card.error ? (
                      <span id={`${field}-error`} className="add-done__problem" role="alert">
                        <FlowIcon name="alert" />
                        {card.error}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <div className="add-done__sent">
                    <FlowIcon name="mail" />
                    <span data-sensitive="">{m.sentTo(card.sentTo ?? '')}</span>
                    <FlowButton variant="link" onPress={() => update(person.memberId, { editing: true })}>
                      {m.sendAgain}
                    </FlowButton>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {unsent.length > addressed.length ? <p className="add-done__hint">{m.noAddress(unsent.length - addressed.length)}</p> : null}
        <div className="add-done__actions">
          <FlowLink variant={unsent.length ? 'quiet' : 'primary'} href={`/u/${slot}/users`}>
            {m.back}
          </FlowLink>
          <FlowButton variant="quiet" icon="plus" onPress={onMore}>
            {m.more}
          </FlowButton>
          {unsent.length ? (
            <FlowButton variant="primary" icon="mail" isDisabled={!ready.length} isPending={sendingAll} pendingLabel={m.sending} onPress={() => void sendAll()}>
              {m.sendAll(ready.length, unsent.length, added.length)}
            </FlowButton>
          ) : null}
        </div>
      </ConsolePage>
    </div>
  );
}
