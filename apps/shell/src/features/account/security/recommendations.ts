import type { SecurityContact, SecurityRecommendation } from '@yahel/api-client';
import { securityMessages } from './messages';
import type { SecurityPage } from './security';

const words = securityMessages.recommendations;

/** One recommendation, worded, with where its action leads. */
export interface Recommendation {
  kind: SecurityRecommendation['kind'];
  title: string;
  text: string;
  action: string;
  page: SecurityPage | 'linked-apps';
}

/**
 * What the backend's recommendation asks for, in the person's words: the one source for the overview's banner, the
 * checkup and Home's search, so they always agree. `recoveryEmail` names the address waiting to be verified.
 */
export function describeRecommendation(item: SecurityRecommendation, recoveryEmail: Pick<SecurityContact, 'set' | 'value'> | null): Recommendation {
  const { kind } = item;
  switch (kind) {
    case 'add_recovery_email':
      return recoveryEmail?.set && recoveryEmail.value
        ? { kind, ...words.verifyRecoveryEmail, text: words.verifyRecoveryEmail.text(recoveryEmail.value), page: 'recovery-email' }
        : { kind, ...words.addRecoveryEmail, page: 'recovery-email' };
    case 'add_recovery_phone':
      return { kind, ...words.addRecoveryPhone, page: 'recovery-phone' };
    case 'verify_recovery_phone':
      return { kind, ...words.verifyRecoveryPhone, page: 'recovery-phone' };
    case 'turn_on_two_step':
      return { kind, ...words.turnOnTwoStep, page: 'two-step' };
    case 'add_passkey':
      return { kind, ...words.addPasskey, page: 'passkeys' };
    case 'get_backup_codes':
      return { kind, ...words.getBackupCodes, text: words.getBackupCodes.text(item.left ?? 0), page: 'two-step/backup-codes' };
    case 'check_new_sign_ins':
      return { kind, ...words.checkNewSignIns, title: words.checkNewSignIns.title(item.count ?? 1), page: 'devices' };
    case 'review_activity':
      return { kind, ...words.reviewActivity, title: words.reviewActivity.title(item.count ?? 1), page: 'activity' };
    case 'review_linked_apps':
      return { kind, ...words.reviewLinkedApps, title: words.reviewLinkedApps.title(item.count ?? 1), page: 'linked-apps' };
  }
}

/** The checkup's first section holds the sign-in and recovery recommendations, in the backend's order. */
export const SIGN_IN_AND_RECOVERY: readonly SecurityRecommendation['kind'][] = ['add_recovery_email', 'add_recovery_phone', 'verify_recovery_phone', 'turn_on_two_step', 'add_passkey', 'get_backup_codes'];
