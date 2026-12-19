import type { Profile } from '@yahel/api-client';
import { Avatar } from '@yahel/ui';

export const accountMessages = {
  homeTitle: 'Home',
  personal: 'Personal',
  manage: 'Manage your Yahel Account',
  signOut: 'Sign out',
  signingOut: 'Signing out',
} as const;

export const displayName = (profile: Profile) =>
  profile.displayName?.trim() || [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.email;

/** `tag` says which kind of account this is; it is left out until that is known. */
export function ProfileSummary({ profile, tag }: { profile: Profile; tag: string | null }) {
  const name = displayName(profile);
  return (
    <div className="row">
      <Avatar name={name} src={profile.photo?.urls?.thumbnail ?? profile.photo?.url} />
      <div className="grow">
        <div className="ws-headline">{name}</div>
        <div className="ws-footnote ws-secondary">{profile.email}</div>
      </div>
      {tag ? <span className="ws-tag ws-tag--accent">{tag}</span> : null}
    </div>
  );
}
