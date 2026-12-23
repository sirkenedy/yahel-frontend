import type { AccountDevice, LinkedApp, SecurityCheckup } from '@yahel/api-client';
import { describe, expect, it } from 'vitest';
import { firstOpen, sectionSummaries } from './checkup';
import { checkupSearchOf, sectionOf } from './checkup-search';

const device = (os: string, kind: AccountDevice['kind']) => ({ os, kind, sessions: [{}] }) as AccountDevice;
const app = (name: string, product: string, overrides: Partial<LinkedApp> = {}) => ({ clientId: name, name, verified: true, needsReview: false, reviewedAt: null, signIn: null, lastUsedAt: null, dataAccess: [{ product, scopes: [] }], ...overrides }) as unknown as LinkedApp;
const checkup = (overrides: Partial<SecurityCheckup> = {}): SecurityCheckup => ({
  status: 'ok',
  recommendations: [],
  signInAndRecovery: { status: 'ok', recommendations: [] },
  devices: { status: 'ok', toCheckCount: 0, items: [device('macOS', 'computer'), device('iOS 18', 'phone'), device('iOS 17', 'phone'), device('Windows 11', 'computer'), device('Android 13', 'phone')] },
  activity: { status: 'ok', toCheckCount: 0, items: [{} as SecurityCheckup['activity']['items'][number]] },
  linkedApps: { status: 'ok', toReviewCount: 0, items: [app('Kanban Cloud', 'calendar'), app('Noteworthy', 'drive'), app('Market Ledger', 'mail')] },
  ...overrides,
});

describe('security checkup', () => {
  it('heads each section with how it stands when all is well (board 79)', () => {
    expect(sectionSummaries(checkup()).map(({ detail, tone }) => [detail, tone])).toEqual([
      ['Your recovery details and second steps are set', 'success'],
      ['5 sessions on 4 kinds of device', 'success'],
      ['No problems found in the last 28 days', 'success'],
      ['3 apps have access to your data', 'info'],
    ]);
  });

  it('counts what is left to do (board 74)', () => {
    const summaries = sectionSummaries(
      checkup({
        signInAndRecovery: { status: 'needs_attention', recommendations: [{ kind: 'add_recovery_email' }, { kind: 'add_recovery_phone' }, { kind: 'turn_on_two_step' }] },
        devices: { ...checkup().devices, toCheckCount: 1 },
        activity: { ...checkup().activity, toCheckCount: 1 },
        linkedApps: { status: 'needs_attention', toReviewCount: 3, items: [app('Kanban Cloud', 'calendar', { needsReview: true }), app('Market Ledger', 'mail', { needsReview: true, verified: false })] },
      }),
    );
    expect(summaries.map(({ detail }) => detail)).toEqual(['Complete 3 recommended actions', '1 new sign-in to check', '1 event to check', '1 app has risky access']);
    expect(summaries.every(({ tone }) => tone === 'warning')).toBe(true);
    expect(firstOpen(summaries, null)).toBe('signin');
    expect(firstOpen(summaries, 'apps')).toBe('apps');
  });

  it('says apps are to review when none is risky, and when nothing has data', () => {
    expect(sectionSummaries(checkup({ linkedApps: { status: 'needs_attention', toReviewCount: 2, items: [app('Kanban Cloud', 'calendar', { needsReview: true })] } }))[3]?.detail).toBe('2 apps to review');
    expect(sectionSummaries(checkup({ linkedApps: { status: 'ok', toReviewCount: 0, items: [] }, activity: { status: 'ok', toCheckCount: 0, items: [] } })).slice(2).map(({ detail }) => detail)).toEqual(['No activity in the last 28 days', 'No apps have access to your data']);
    expect(firstOpen(sectionSummaries(checkup()), null)).toBeNull();
  });

  it('opens the section the address names, or the devices on the way back from confirming a sign-out', () => {
    expect(checkupSearchOf({ open: 'devices' })).toEqual({ open: 'devices' });
    expect(checkupSearchOf({ open: 'elsewhere' })).toEqual({});
    expect(sectionOf({ resume: 'device-sign-out' })).toBe('devices');
    expect(sectionOf({ resume: 'secure-account' })).toBe('devices');
    expect(sectionOf({ resume: 'password' })).toBeNull();
  });
});
