import type { HeaderSearchItem } from '@yahel/ui';
import type { SecuritySummary } from '@yahel/api-client';
import { accountAreaMessages } from './area-messages';
import { securityMessages } from './security/messages';
import { securityPath } from './security/security';
import type { SecurityPage } from './security/security';

const words = accountAreaMessages.search.entries;

/**
 * What the header's search finds in Yahel Account (the boards' search index, HomeSearch): each security setting with
 * how it stands now, from the Security page's one read, and Linked apps. Nothing else is read for it.
 */
export function accountSearchItems(slot: string, summary: SecuritySummary | undefined): HeaderSearchItem[] {
  const twoStep = summary?.twoStep;
  const item = (page: SecurityPage, label: string, detail: string): HeaderSearchItem => ({ id: securityPath(slot, page), label, detail });
  return [
    item('password', ...words.password),
    item('two-step', words.twoStep, twoStep?.on ? words.on : words.off),
    item('passkeys', ...words.passkeys),
    item('two-step/prompt', ...words.prompt),
    item('two-step/authenticator', words.authenticator[0], twoStep?.methods.includes('totp') ? words.on : words.authenticator[1]),
    item('two-step/phones', words.phones[0], twoStep?.phones.length ? words.phoneCount(twoStep.phones.length) : words.phones[1]),
    item('two-step/backup-codes', words.backupCodes[0], summary?.backupCodes.left ? words.created : words.backupCodes[1]),
    item('recovery-phone', words.recoveryPhone, summary?.recoveryPhone.value ?? words.notSet),
    item('recovery-email', words.recoveryEmail, summary?.recoveryEmail.value ?? words.notSet),
    item('devices', ...words.devices),
    item('find', ...words.find),
    item('checkup', words.checkup, securityMessages.recommendations.count(summary?.recommendations.length ?? 0)),
    { id: `/u/${slot}/linked-apps`, label: words.linkedApps[0], detail: words.linkedApps[1] },
    item('activity', ...words.activity),
  ];
}
