import type { Session } from '@yahel/auth';
import { useStore } from 'zustand';
import { accountKeyOf } from '../linked-apps/linked-apps';
import type { Person } from './confirm';

/** What every Security and sign-in page needs of the account in `slot`: its client, its cache key, its language and who it is (with the first name the strength meter looks for). */
export function useSecurityAccount(session: Session, slot: string) {
  const { handle, profile } = useStore(session.store);
  const email = profile?.email ?? '';
  const person: Person = { name: profile?.displayName ?? ([profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || email), email };
  return { api: session.api, account: accountKeyOf(slot, handle), locale: profile?.locale ?? null, person, firstName: profile?.firstName ?? '' };
}
