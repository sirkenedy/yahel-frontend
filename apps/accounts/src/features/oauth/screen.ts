import type { OAuthDecision, OAuthRequest, OAuthScope } from '@yahel/api-client';
import type { FlowIconName } from '@yahel/ui';
import { productNouns } from './messages';
import type { AppFacts } from './screens/parts';

/**
 * What the signed-in account sees before an app is let in:
 * - `approve`: nothing; one of our own apps, or an app that already has everything it asks for, is let in at once;
 * - `blocked`: the account's organisation hasn't approved the app;
 * - `unverified`: the warning about an app Yahel hasn't checked, then consent;
 * - `consent`: boxes to tick for what the app may use; `more-access` when it already has some of it;
 * - `sign-in`: the app asks only for basic sign-in (name, email address, photo), so there is nothing to tick.
 */
export type AppAccessScreen = 'approve' | 'blocked' | 'unverified' | 'consent' | 'more-access' | 'sign-in';

const isSensitive = (scope: OAuthScope) => scope.level === 'sensitive';

/** The sensitive scopes the decision still has to grant, with the words the request gives each. */
export const scopesToAsk = (request: OAuthRequest, decision: OAuthDecision) => request.scopes.filter((scope) => isSensitive(scope) && decision.toGrant.includes(scope.scope));

/** The sensitive scopes the app was given before, for "already has some access". */
export const scopesHeld = (request: OAuthRequest, decision: OAuthDecision) => request.scopes.filter((scope) => isSensitive(scope) && decision.alreadyGranted.includes(scope.scope));

export function screenFor(request: OAuthRequest, decision: OAuthDecision): AppAccessScreen {
  if (request.app.firstParty) return 'approve';
  if (decision.blocked) return 'blocked';
  if (!decision.needsConsent) return 'approve';
  if (decision.unverifiedWarning) return 'unverified';
  if (scopesToAsk(request, decision).length === 0) return 'sign-in';
  return consentScreenFor(decision);
}

/** After the warning about an unchecked app, the same choice as for any other. */
export const consentScreenFor = (decision: OAuthDecision): 'consent' | 'more-access' => (decision.alreadyGranted.length > 0 ? 'more-access' : 'consent');

/**
 * What approving sends: the boxes ticked, out of the ones offered. A single scope is offered without a box, so it
 * is sent as it is. Basic sign-in and earlier grants are the server's to keep (`scopesToGrant`); they are never sent.
 */
export const scopesToSend = (asked: readonly OAuthScope[], ticked: readonly string[]): string[] => {
  if (asked.length === 1) return [asked[0]!.scope];
  return asked.filter((scope) => ticked.includes(scope.scope)).map((scope) => scope.scope);
};

const productOf = (scope: string) => scope.split(/[.:/_-]/)[0]?.toLowerCase() ?? '';

/** The icon for a scope, by the product its name starts with. */
export function scopeIcon(scope: string): FlowIconName {
  const product = productOf(scope);
  if (product === 'calendar') return /write|edit/.test(scope) || scope.endsWith('events') ? 'calendar-edit' : 'calendar';
  if (product === 'drive') return 'drive';
  if (product === 'mail') return 'mail';
  if (product === 'contacts') return 'people';
  return 'lock';
}

/** "your mail" for the first scope that names a product we know, for the warning about an unchecked app. */
export const exampleOf = (asked: readonly OAuthScope[]) => asked.map((scope) => productNouns[productOf(scope.scope)]).find(Boolean) ?? null;

/** The account's language in its own words, such as "English (Nigeria)"; `null` when the account has none set. */
export function languageName(locale: string | null | undefined): string | null {
  if (!locale) return null;
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? null;
  } catch {
    return null;
  }
}

/** What basic sign-in shares, from the basic scopes the request names. */
export const sharedBasics = (request: OAuthRequest) => {
  const asked = new Set(request.scopes.map((scope) => scope.scope));
  return { profile: asked.has('profile'), email: asked.has('email') };
};

/** Month and year an app joined, such as "March 2026", in the reader's language. */
export const monthOf = (date: string, locale?: string) => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(date));

/** Only a web address an app gave may become a link (rulebook 4.3). */
export function webAddressOf(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** A website without its scheme or trailing slash, as people write it: "kanbancloud.example". */
export const siteName = (href: string) => {
  const url = new URL(href);
  return `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
};

/**
 * The app as the screens show it, with every address it gave checked for a web scheme. Its `logoUrl` is not shown:
 * loading it would tell the developer's server who looks at the screen (rulebook 4.6). Logos come back once Yahel hosts them.
 */
export const appFactsOf = (request: OAuthRequest): AppFacts => ({
  name: request.app.name,
  verified: request.app.verified,
  privacyUrl: webAddressOf(request.app.privacyPolicyUrl),
  termsUrl: webAddressOf(request.app.termsUrl),
});
