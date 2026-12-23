import { describe, expect, it } from 'vitest';
import { describeRecommendation } from './recommendations';

describe('recommendations', () => {
  it('asks to verify a recovery email that is set but not proven, and to add one that is not set', () => {
    expect(describeRecommendation({ kind: 'add_recovery_email' }, { set: true, value: 'a***@mail.example' })).toMatchObject({ title: 'Verify your recovery email', text: 'Confirm a***@mail.example so we can reach you there', action: 'Verify', page: 'recovery-email' });
    expect(describeRecommendation({ kind: 'add_recovery_email' }, { set: false, value: null })).toMatchObject({ title: 'Add a recovery email', page: 'recovery-email' });
  });

  it('words counts and codes left, and leads each to its page', () => {
    expect(describeRecommendation({ kind: 'get_backup_codes', left: 2 }, null)).toMatchObject({ text: 'You have 2 backup codes left', page: 'two-step/backup-codes' });
    expect(describeRecommendation({ kind: 'check_new_sign_ins', count: 1 }, null)).toMatchObject({ title: '1 new sign-in to check', page: 'devices' });
    expect(describeRecommendation({ kind: 'review_linked_apps', count: 3 }, null)).toMatchObject({ title: '3 apps to review', page: 'linked-apps' });
    expect(describeRecommendation({ kind: 'turn_on_two_step' }, null)).toMatchObject({ action: 'Turn on', page: 'two-step' });
  });
});
