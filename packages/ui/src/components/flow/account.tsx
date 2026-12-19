import { Button } from 'react-aria-components';
import { useId } from 'react';
import type { ReactNode, Ref } from 'react';
import { FlowIcon } from './flow-icon';

export const personInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

/** The letters on a face: the server's initials, or ones made from the name, or the address's first letter. */
const lettersFor = (name: string, email: string, initials?: string | null) => initials?.trim().slice(0, 2).toUpperCase() || personInitials(name) || email.charAt(0).toUpperCase();

/** Only a web address may become an image source: anything else from data is ignored (rulebook 4.3). */
const imageAddress = (url: string | null | undefined) => {
  if (!url) return null;
  try {
    return ['https:', 'http:'].includes(new URL(url).protocol) ? url : null;
  } catch {
    return null;
  }
};

/** How many colours a face can take (`accounts.css`, `.ws-flow-avatar[data-tone]`). */
const FACE_TONES = 4;

/**
 * Which of the face colours a person takes: 0 to 3, the same for the same key on every screen, app and device.
 * The boards give each person a colour of their own; with no colour stored for anyone, it is worked out from a stable
 * id (FNV-1a 32-bit, then the remainder), so it never changes with a rename. `tones` picks from another set of colours.
 */
export function faceTone(key: string, tones = FACE_TONES): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % tones;
}

export interface AccountFaceProps {
  name: string;
  email: string;
  /** The server's initials, used in place of ones made from the name. */
  initials?: string | null;
  avatarUrl?: string | null;
  size?: 'small' | 'regular' | 'medium' | 'large';
  /** A green dot for an account that is signed in; a dimmed face for one that is not. */
  presence?: 'signed-in' | 'signed-out';
  /** What picks the face's colour (`faceTone`). The address, unless a list keys people by another stable id. */
  toneKey?: string;
}

/**
 * Every account's face, in every app: a circle with its picture, or its initials on its own colour. The same account
 * gets the same face whatever kind it is and wherever it is shown; the line beside it says what kind it is.
 */
export function AccountFace({ name, email, initials, avatarUrl, size = 'regular', presence, toneKey }: AccountFaceProps) {
  const image = imageAddress(avatarUrl);
  const key = (toneKey ?? email).trim().toLowerCase();
  return (
    <span className={`ws-flow-face${presence === 'signed-out' ? ' ws-flow-face--away' : ''}`} aria-hidden="true">
      <span className={`ws-flow-avatar${size === 'regular' ? '' : ` ws-flow-avatar--${size}`}`} data-tone={key ? faceTone(key) : undefined} translate="no">
        {image ? <img className="ws-flow-avatar__image" src={image} alt="" referrerPolicy="no-referrer" /> : lettersFor(name, email, initials)}
      </span>
      {presence === 'signed-in' ? <span className="ws-flow-face__presence" /> : null}
    </span>
  );
}

export interface AccountChipProps {
  /** The account as `AccountFace` draws it everywhere else: give the same name, initials and picture. */
  name?: string;
  email: string;
  initials?: string | null;
  avatarUrl?: string | null;
  /** Makes the chip a button with a chevron, such as one that opens the chooser. Give it `label`. */
  onPress?: () => void;
  /** Read around the address when it is a button, so the name holds what is seen: "Signed in as" … ". Choose another account". */
  label?: { before: string; after: string };
}

/** Shows which account the current step is about; pressed, it lets the person pick another. */
export function AccountChip({ name = '', email, initials, avatarUrl, onPress, label }: AccountChipProps) {
  const face = <AccountFace name={name} email={email} initials={initials} avatarUrl={avatarUrl} size="small" />;
  const address = (
    <span className="ws-flow-chip__email" translate="no" data-blurtext>
      {email}
    </span>
  );
  if (!onPress) {
    return (
      <div className="ws-flow-chip">
        {face}
        {address}
      </div>
    );
  }
  return (
    <Button className="ws-flow-chip ws-flow-chip--button" onPress={onPress}>
      {face}
      {label ? <span className="ws-flow-hidden">{label.before} </span> : null}
      {address}
      {label ? <span className="ws-flow-hidden">{label.after}</span> : null}
      <FlowIcon name="chevron-down" />
    </Button>
  );
}

export interface AccountAvatarProps {
  name: string;
  /** Says whose account is in use, read in place of the initials: "Signed in as amara@yahel.com". */
  label: string;
}

/** The signed-in person's initials in the header, so every signed-in screen shows whose account it is. */
export function AccountAvatar({ name, label }: AccountAvatarProps) {
  return (
    <span className="ws-flow-avatar" translate="no">
      <span aria-hidden="true">{personInitials(name)}</span>
      <span className="ws-flow-hidden">{label}</span>
    </span>
  );
}

interface AccountListProps {
  /** Names the list, for example "Accounts on this device". */
  label: string;
  children: ReactNode;
}

function AccountListRoot({ label, children }: AccountListProps) {
  return (
    <ul className="ws-flow-accounts" aria-label={label}>
      {children}
    </ul>
  );
}

interface AccountListAccountProps {
  name: string;
  email: string;
  initials?: string | null;
  avatarUrl?: string | null;
  presence?: 'signed-in' | 'signed-out';
  /** Shown at the end of the row: "Personal", an organisation's name, "Signed out". */
  detail?: string;
  /** Read out before the row's visible text to say what pressing it does, for example "Switch to". */
  actionPrefix: string;
  onPress: () => void;
  isDisabled?: boolean;
  /** Why this account cannot be used here, under the row: "{email} isn't an administrator of a workspace." */
  problem?: string | null;
  /** A control that sits after the row, such as "Remove". */
  children?: ReactNode;
}

function AccountListAccount({ name, email, initials, avatarUrl, presence, detail, actionPrefix, onPress, isDisabled, problem, children }: AccountListAccountProps) {
  const problemId = useId();
  return (
    <li className="ws-flow-accounts__item">
      <Button className="ws-flow-accounts__row" onPress={onPress} isDisabled={isDisabled} aria-describedby={problem ? problemId : undefined}>
        <span className="ws-flow-hidden">{actionPrefix} </span>
        <AccountFace name={name} email={email} initials={initials} avatarUrl={avatarUrl} presence={presence} />
        <span className="ws-flow-accounts__who">
          <span className="ws-flow-accounts__name">{name}</span>
          <span className="ws-flow-accounts__email" translate="no" data-blurtext>
            {email}
          </span>
        </span>
        {detail ? <span className="ws-flow-accounts__detail">{detail}</span> : null}
      </Button>
      {children}
      {problem ? (
        <span id={problemId} className="ws-flow-accounts__problem" role="alert">
          <FlowIcon name="alert" />
          {problem}
        </span>
      ) : null}
    </li>
  );
}

interface AccountListActionProps {
  onPress: () => void;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

function AccountListAction({ onPress, ref, children }: AccountListActionProps) {
  return (
    <li className="ws-flow-accounts__item">
      <Button ref={ref} className="ws-flow-accounts__row ws-flow-accounts__row--action" onPress={onPress}>
        <span className="ws-flow-avatar ws-flow-avatar--outline" aria-hidden="true">
          <FlowIcon name="plus" />
        </span>
        {children}
      </Button>
    </li>
  );
}

/** The accounts known on this device, one row each, with a last row for anything else. */
export const AccountList = Object.assign(AccountListRoot, { Account: AccountListAccount, Action: AccountListAction });

export type { AccountListProps, AccountListAccountProps };
