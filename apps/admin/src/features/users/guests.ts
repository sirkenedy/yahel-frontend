import type { GuestInviteResult, GuestRefusal, WorkspaceMember } from '@yahel/api-client';

/** The most addresses one invitation takes. */
export const INVITE_LIMIT = 50;

/** Why an address can't be sent, worked out here before sending, or as the server answered it. */
export type AddressProblem = { kind: 'format' } | { kind: 'own'; domain: string } | { kind: GuestRefusal; domain: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const domainOf = (email: string) => email.slice(email.lastIndexOf('@') + 1);

/** What the field can tell before asking: an incomplete address, or one on the organisation's own verified domains. The server decides anything else. */
export function checkAddress(email: string, ownDomains: readonly string[]): AddressProblem | null {
  if (!EMAIL.test(email)) return { kind: 'format' };
  const domain = domainOf(email);
  return ownDomains.includes(domain) ? { kind: 'own', domain } : null;
}

/** The addresses typed or pasted, lowercased, each once, after those already there. */
export const withAddresses = (now: readonly string[], added: readonly string[]) => [...new Set([...now, ...added.map((one) => one.toLowerCase())])];

/** Why a guest's invitation wasn't sent again: the server refused it, they have a Yahel account of their own now, or their real email isn't known. */
export type GuestResendProblem = GuestRefusal | 'external' | 'no_email';

/** A guest's invitation sent again was refused, with why. */
export class GuestResendRefused extends Error {
  constructor(readonly reason: GuestResendProblem) {
    super(reason);
    this.name = 'GuestResendRefused';
  }
}

/**
 * Where a guest's invitation goes: their real email. A guest account's `person.email` is its guest ID, so it is used
 * only for a guest from before guest IDs, whose address is their real email.
 */
export const guestEmailOf = (member: Pick<WorkspaceMember, 'contactEmail' | 'inviteSentTo' | 'person'>) =>
  member.contactEmail ?? member.inviteSentTo ?? (member.person?.accountType === 'guest' ? null : (member.person?.email ?? null));

/** An invitation's answer, by what happened. */
export interface InviteOutcome {
  invited: string[];
  resent: string[];
  external: string[];
  refused: Map<string, GuestRefusal>;
}

export function outcomeOf(results: readonly GuestInviteResult[]): InviteOutcome {
  const outcome: InviteOutcome = { invited: [], resent: [], external: [], refused: new Map() };
  for (const one of results) {
    if (one.result === 'guest') (one.status === 'invited' ? outcome.invited : outcome.resent).push(one.email);
    else if (one.result === 'external') outcome.external.push(one.email);
    else outcome.refused.set(one.email.toLowerCase(), one.reason);
  }
  return outcome;
}
