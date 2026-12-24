import type { Route } from '@playwright/test';

// Security and sign-in as the backend's `product/security` serves it (directory/modules/security.md), for Yahel Account
// and the accounts app's "Confirm it's you". `api.ts` hands every signed-in request here first; anything this does not
// answer falls through to it.

/** What Amara's authenticator app shows while she sets it up. */
export const appCode = '246810';
/** The authenticator app's secret the mock hands out, and what the QR code carries. */
export const appSecret = 'JBSWY3DPEHPK3PXP';
/** The code the mock texts to a 2-Step phone, and the code the recovery email gets. */
export const textedCode = '135790';
export const emailedCode = '864201';
/** A backup code of the ten the mock issues: "4821 9073". */
export const firstBackupCode = '4821 9073';

const DAY = 86_400_000;
const CONFIRM_FOR = 10 * 60_000;
const ago = (days: number, minutes = 0) => new Date(Date.now() - days * DAY - minutes * 60_000).toISOString();
const ahead = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

export type EventKind =
  | 'new_sign_in'
  | 'password_changed'
  | 'two_step_on'
  | 'two_step_off'
  | 'passkey_added'
  | 'passkey_removed'
  | 'authenticator_added'
  | 'authenticator_changed'
  | 'authenticator_removed'
  | 'backup_codes_created'
  | 'two_step_phone_added'
  | 'two_step_phone_removed'
  | 'two_step_phone_first'
  | 'recovery_email_changed'
  | 'recovery_phone_changed';
type EventRef = 'passkey' | 'totp' | 'twoStepPhone' | 'recoveryPhone' | 'recoveryEmail';
type Place = { city: string | null; country: string | null };

export interface MockSession {
  sessionId: string;
  current: boolean;
  app: { clientId: string; name: string } | null;
  browser: string | null;
  signedInAt: string;
  lastActiveAt: string | null;
}

/** A device the account signed in from, as `GET /v1/auth/devices` lists it, before what is worked out per request. */
export interface MockDevice {
  clientId: string;
  deviceName: string | null;
  os: string | null;
  kind: 'computer' | 'phone' | 'tablet';
  firstSeenAt: string;
  lastSeenAt: string;
  lastKnownLocation: { city: string; country: string } | null;
  current: boolean;
  recognisedAt?: string | null;
  sessions: MockSession[];
}

export interface MockEvent {
  id: string;
  kind: EventKind;
  createdAt: string;
  clientId: string | null;
  isNew: boolean;
  state: 'open' | 'recognised' | 'secured';
  ref: EventRef | null;
  /** The passkey, phone or app it added, for "No, secure account" to take back. */
  added?: string;
  /** The recovery contact as it was before, put back by "No, secure account" while the contact is still `value`. */
  restores?: { value: string | null; previous: RecoveryContact };
}

type RecoveryContact = SecurityAccount['recovery']['phone'] | SecurityAccount['recovery']['recoveryEmail'];

const session = (sessionId: string, browser: string | null, minutesAgo: number, app?: string, current = false): MockSession => ({
  sessionId,
  current,
  app: app ? { clientId: app.toLowerCase().replace(/\s/g, '-'), name: app } : null,
  browser,
  signedInAt: ago(0, minutesAgo + 600),
  lastActiveAt: ago(0, minutesAgo),
});
const lagos = { city: 'Lagos', country: 'NG' };

/** The boards' devices (Security board 19, Your devices 34): this Mac, two iPhones, a Windows PC to check and an idle Android phone. */
export const boardDevices = (): MockDevice[] => [
  { clientId: 'client-macbook', deviceName: 'MacBook Pro', os: 'macOS', kind: 'computer', firstSeenAt: ago(200), lastSeenAt: ago(0), lastKnownLocation: lagos, current: true, sessions: [session('s-mac-chrome', 'Chrome', 0, undefined, true)] },
  { clientId: 'client-iphone', deviceName: 'iPhone 15', os: 'iOS 18', kind: 'phone', firstSeenAt: ago(21), lastSeenAt: ago(0, 16), lastKnownLocation: lagos, current: false, recognisedAt: ago(20), sessions: [session('s-iphone-mail', null, 16, 'Yahel Mail'), session('s-iphone-drive', null, 40, 'Yahel Drive')] },
  { clientId: 'client-iphone-old', deviceName: 'iPhone 15', os: 'iOS 17', kind: 'phone', firstSeenAt: ago(90), lastSeenAt: ago(24), lastKnownLocation: lagos, current: false, recognisedAt: ago(80), sessions: [{ ...session('s-iphone-safari', 'Safari', 0), lastActiveAt: ago(24) }] },
  { clientId: 'client-windows', deviceName: 'Windows PC', os: 'Windows 11', kind: 'computer', firstSeenAt: ago(8, 60), lastSeenAt: ago(8, 60), lastKnownLocation: { city: 'Abuja', country: 'NG' }, current: false, sessions: [{ ...session('s-windows-edge', 'Edge', 0), lastActiveAt: ago(8, 60) }] },
  { clientId: 'client-android', deviceName: 'Galaxy A12', os: 'Android 13', kind: 'phone', firstSeenAt: ago(300), lastSeenAt: ago(280), lastKnownLocation: { city: 'Ibadan', country: 'NG' }, current: false, recognisedAt: ago(299), sessions: [{ ...session('s-android-mail', null, 0, 'Yahel Mail'), lastActiveAt: ago(280) }] },
];

/** The boards' recent activity: a new sign-in on the Windows PC to check, one on the iPhone already answered, and a recovery email change. */
export const boardEvents = (): MockEvent[] => [
  { id: 'ev-windows', kind: 'new_sign_in', createdAt: ago(8, 60), clientId: 'client-windows', isNew: true, state: 'open', ref: null },
  { id: 'ev-iphone', kind: 'new_sign_in', createdAt: ago(21), clientId: 'client-iphone', isNew: false, state: 'recognised', ref: null },
  { id: 'ev-recovery-email', kind: 'recovery_email_changed', createdAt: ago(25), clientId: 'client-macbook', isNew: false, state: 'open', ref: 'recoveryEmail' },
];

export interface MockPhone {
  id: string;
  number: string;
  first: boolean;
  addedAt: string;
  usableAt: string;
}

/** How an account's security starts, by its address, in place of what the boards draw. */
export interface SecuritySetup {
  devices?: MockDevice[];
  events?: MockEvent[];
  /** The authenticator app is on. */
  authenticator?: boolean;
  /** The 2-Step switch is on (it needs a step). */
  twoStepOn?: boolean;
  /** The organisation requires 2-Step: turning it off is refused with 409, after "Confirm it's you", as the backend does. */
  twoStepRequiredByOrganisation?: boolean;
  /** Backup codes left. */
  backupCodes?: number;
  phones?: MockPhone[];
  /** A recovery phone in E.164, set. */
  recoveryPhone?: string;
}

export interface SecurityAccount {
  email: string;
  password: string;
  hasPassword: boolean;
  /** The account's passkeys, as `api.ts` keeps them. */
  passkeys: { credentialId: string; deviceName: string | null; createdAt: string; kind?: 'platform' | 'hybrid' | 'securityKey' | null; createdFromClientId?: string | null; lastUsedAt?: string | null }[];
  recovery: {
    recoveryEmail: { configured: boolean; verified?: boolean; value: string | null; lastUpdatedAt: string | null; pending: unknown };
    phone: { configured: boolean; verified: boolean; value: string | null; lastUpdatedAt: string | null; pending: unknown };
  };
  linkedApps: { clientId: string; name: string; verified: boolean; signIn: unknown; dataAccess: { product: string; scopes: string[] }[]; lastUsedAt: string | null; reviewedAt?: string | null }[];
}

interface Security {
  changedAt: string | null;
  switchOn: boolean;
  onSince: string | null;
  totp: { on: boolean; enrolling: boolean; since: string | null };
  codes: { list: string[]; createdAt: string | null };
  phones: MockPhone[];
  devices: MockDevice[];
  events: MockEvent[];
  confirm: { at: number; method: 'password' | 'secondStep' } | null;
  confirmTries: number;
  emailCode: { email: string; tries: number } | null;
  smsCode: string | null;
}

interface Challenge {
  email: string;
  returnPath: string;
  secondStep: boolean;
  passkeyToken: string | null;
  texted: boolean;
}

export interface SecurityMockState {
  /** Every challenge started, newest last, by id. */
  challenges: Map<string, Challenge>;
  /** Answers a challenge as the accounts app would once the person confirmed, and says where the shell continues. */
  passChallenge(id: string, method?: 'password' | 'secondStep'): string;
  /** Lets this account's last "Confirm it's you" run out, as ten minutes would. */
  forgetConfirm(email: string): void;
  /** Marks a fresh sign-in, which counts as a password confirm. */
  signedIn(email: string, method?: 'password' | 'secondStep'): void;
}

const maskNumber = (number: string) => `${number.slice(0, number.length > 12 ? 4 : 3)} *** *** ${number.slice(-4)}`;
const newBackupCodes = () => Array.from({ length: 10 }, (_, index) => [4821 + index * 731, 9073 + index * 517].map((part) => String(part % 10_000).padStart(4, '0')).join(' '));

export interface SecurityMockContext {
  ok: (route: Route, data: unknown, status?: number) => Promise<void>;
  fail: (route: Route, status: number, code: string, meta?: Record<string, unknown>) => Promise<void>;
  setups: Record<string, SecuritySetup> | undefined;
  webauthnChallengeFor: (kind: 'authentication' | 'registration' | 'test', email?: string) => string;
  takeWebauthnChallenge: (token: string) => { kind: string; email?: string } | undefined;
  base64url: RegExp;
}

/** The security routes of one test's backend. */
export function createSecurityMock(context: SecurityMockContext) {
  const { ok, fail } = context;
  const states = new Map<string, Security>();
  const challenges = new Map<string, Challenge>();
  let ids = 0;
  const nextId = (prefix: string) => `${prefix}-${++ids}`;

  const securityOf = (email: string): Security => {
    const known = states.get(email);
    if (known) return known;
    const setup = context.setups?.[email] ?? {};
    const codes = setup.backupCodes ? newBackupCodes().slice(0, setup.backupCodes) : [];
    const fresh: Security = {
      changedAt: '2026-11-20T10:00:00.000Z',
      switchOn: setup.twoStepOn ?? false,
      onSince: setup.twoStepOn ? ago(30) : null,
      totp: { on: setup.authenticator ?? false, enrolling: false, since: setup.authenticator ? ago(30) : null },
      codes: { list: codes, createdAt: codes.length ? ago(30) : null },
      phones: structuredClone(setup.phones ?? []),
      devices: structuredClone(setup.devices ?? boardDevices()),
      events: structuredClone(setup.events ?? boardEvents()),
      confirm: null,
      confirmTries: 0,
      emailCode: null,
      smsCode: null,
    };
    states.set(email, fresh);
    return fresh;
  };

  const state: SecurityMockState = {
    challenges,
    passChallenge(id, method = 'password') {
      const challenge = challenges.get(id);
      if (!challenge) throw new Error(`No challenge ${id}`);
      challenges.delete(id);
      securityOf(challenge.email).confirm = { at: Date.now(), method: challenge.secondStep ? 'secondStep' : method };
      return challenge.returnPath;
    },
    forgetConfirm: (email) => void (securityOf(email).confirm = null),
    signedIn: (email, method = 'password') => void (securityOf(email).confirm = { at: Date.now(), method }),
  };

  const isReady = (phone: MockPhone) => new Date(phone.usableAt).getTime() <= Date.now();
  const phoneOut = (phone: MockPhone) => ({ id: phone.id, phone: maskNumber(phone.number), first: phone.first, addedAt: phone.addedAt, usableAt: phone.usableAt, usable: isReady(phone) });
  const methodsOf = (account: SecurityAccount, mine: Security) => [...(mine.totp.on ? ['totp'] : []), ...(account.passkeys.length ? ['passkey'] : []), ...(mine.phones.some(isReady) ? ['sms'] : [])];
  const twoStepOn = (account: SecurityAccount, mine: Security) => mine.switchOn && methodsOf(account, mine).length > 0;
  const deviceOf = (mine: Security, clientId: string | null) => mine.devices.find((device) => device.clientId === clientId) ?? null;
  const placeOf = (device: MockDevice | null): Place | null => (device?.lastKnownLocation ? { city: device.lastKnownLocation.city, country: device.lastKnownLocation.country } : null);
  const inWindow = (event: MockEvent) => Date.now() - new Date(event.createdAt).getTime() < 28 * DAY;
  const eventOut = (mine: Security, event: MockEvent) => {
    const device = deviceOf(mine, event.clientId);
    return {
      id: event.id,
      kind: event.kind,
      createdAt: event.createdAt,
      location: placeOf(device),
      deviceName: device?.deviceName ?? null,
      os: device?.os ?? null,
      browser: device?.sessions.find((one) => one.browser)?.browser ?? null,
      fromThisDevice: device?.current ?? false,
      isNew: event.isNew,
      state: event.state,
      ref: event.ref ? { type: event.ref } : null,
    };
  };
  const eventsOf = (mine: Security) => mine.events.filter(inWindow).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const needsCheck = (mine: Security, device: MockDevice) => !device.current && mine.events.some((event) => event.kind === 'new_sign_in' && event.state === 'open' && event.clientId === device.clientId && inWindow(event));
  const deviceOut = (mine: Security, device: MockDevice) => ({
    clientId: device.clientId,
    deviceName: device.deviceName,
    os: device.os,
    kind: device.kind,
    firstSeenAt: device.firstSeenAt,
    lastSeenAt: device.lastSeenAt,
    lastKnownIp: null,
    lastKnownLocation: device.lastKnownLocation,
    trusted: false,
    trustedUntil: null,
    current: device.current,
    recognisedAt: device.recognisedAt ?? null,
    inactive: Date.now() - new Date(device.lastSeenAt).getTime() > 28 * DAY,
    needsCheck: needsCheck(mine, device),
    sessions: device.sessions.map((one) => ({ ...one, os: device.os, location: placeOf(device) })),
    recentEvents: eventsOf(mine)
      .filter((event) => event.clientId === device.clientId)
      .slice(0, 3)
      .map((event) => eventOut(mine, event)),
  });
  const devicesOut = (mine: Security) => [...mine.devices].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt)).map((device) => deviceOut(mine, device));
  const record = (mine: Security, kind: EventKind, ref: EventRef | null = null, added?: string, restores?: MockEvent['restores']) => {
    const current = mine.devices.find((device) => device.current);
    mine.events.push({ id: nextId('ev'), kind, createdAt: new Date().toISOString(), clientId: current?.clientId ?? null, isNew: true, state: 'open', ref, added, restores });
  };

  const recommendationsOf = (account: SecurityAccount, mine: Security) => {
    const recovery = account.recovery;
    const items: { kind: string; count?: number; left?: number }[] = [];
    if (!(recovery.recoveryEmail.configured && recovery.recoveryEmail.verified) && !recovery.recoveryEmail.pending) items.push({ kind: 'add_recovery_email' });
    if (!recovery.phone.configured && !recovery.phone.pending) items.push({ kind: 'add_recovery_phone' });
    if (!twoStepOn(account, mine)) items.push({ kind: 'turn_on_two_step' });
    if (!account.passkeys.length) items.push({ kind: 'add_passkey' });
    if (twoStepOn(account, mine) && mine.codes.list.length <= 3) items.push({ kind: 'get_backup_codes', left: mine.codes.list.length });
    const newSignIns = mine.devices.filter((device) => needsCheck(mine, device)).length;
    if (newSignIns) items.push({ kind: 'check_new_sign_ins', count: newSignIns });
    const toReview = eventsOf(mine).filter((event) => event.kind !== 'new_sign_in' && event.isNew && event.state === 'open').length;
    if (toReview) items.push({ kind: 'review_activity', count: toReview });
    const apps = account.linkedApps.filter((app) => !app.reviewedAt).length;
    if (apps) items.push({ kind: 'review_linked_apps', count: apps });
    return items;
  };
  const contactOut = (contact: SecurityAccount['recovery']['phone'] | SecurityAccount['recovery']['recoveryEmail']) => ({ set: contact.configured, active: contact.configured && ('verified' in contact && contact.verified !== undefined ? contact.verified : true), value: contact.value, pending: contact.pending ?? null });
  const summaryOf = (account: SecurityAccount, mine: Security) => {
    const events = eventsOf(mine);
    return {
      password: { set: account.hasPassword, changedAt: account.hasPassword ? mine.changedAt : null },
      twoStep: { on: twoStepOn(account, mine), methods: methodsOf(account, mine), backupCodesLeft: mine.codes.list.length, onSince: twoStepOn(account, mine) ? mine.onSince : null, phones: mine.phones.map(phoneOut) },
      passkeys: { count: account.passkeys.length },
      backupCodes: { left: mine.codes.list.length, createdAt: mine.codes.createdAt },
      recoveryEmail: { ...contactOut(account.recovery.recoveryEmail), verified: Boolean(account.recovery.recoveryEmail.verified) },
      recoveryPhone: contactOut(account.recovery.phone),
      otherSessions: mine.devices.filter((device) => !device.current).reduce((sum, device) => sum + device.sessions.length, 0),
      recentEvents: events.slice(0, 3).map((event) => eventOut(mine, event)),
      newEventsCount: events.filter((event) => event.isNew).length,
      recommendations: recommendationsOf(account, mine),
    };
  };

  // As the backend's RecentConfirmGuard: "Confirm it's you" in the last ten minutes on this session; while 2-Step is on,
  // the 2-Step changes need one made with a second step.
  const guarded: [string, RegExp, boolean][] = [
    ['PUT', /^\/v1\/me\/password$/, false],
    ['POST', /^\/v1\/me\/two-step\/on$/, false],
    ['POST', /^\/v1\/me\/two-step\/off$/, true],
    ['POST', /^\/v1\/me\/mfa\/totp\/enrol$/, true],
    ['DELETE', /^\/v1\/me\/mfa\/totp$/, true],
    ['POST', /^\/v1\/me\/mfa\/backup-codes\/regenerate$/, true],
    ['DELETE', /^\/v1\/me\/mfa\/backup-codes$/, true],
    ['POST', /^\/v1\/auth\/passkey\/register\/begin$/, true],
    ['DELETE', /^\/v1\/auth\/passkey\/[^/]+$/, true],
    ['POST', /^\/v1\/me\/two-step\/phones$/, true],
    ['DELETE', /^\/v1\/me\/two-step\/phones\/[^/]+$/, true],
    ['PATCH', /^\/v1\/me\/two-step\/phones\/[^/]+$/, true],
    ['PUT', /^\/v1\/me\/recovery\/phone$/, false],
    ['DELETE', /^\/v1\/me\/recovery\/phone$/, false],
    ['POST', /^\/v1\/me\/recovery\/email\/send-code$/, false],
    ['DELETE', /^\/v1\/auth\/devices\/[^/]+$/, false],
    ['DELETE', /^\/v1\/auth\/sessions\/[^/]+$/, false],
    ['POST', /^\/v1\/auth\/sessions\/revoke-others$/, false],
    ['POST', /^\/v1\/me\/security\/events\/[^/]+\/secure$/, false],
    ['PATCH', /^\/v1\/me\/recovery\/(email|phone)$/, false],
  ];

  /** Answers a signed-in request about security, or resolves `false` to leave it to `api.ts`. */
  async function handle(route: Route, method: string, path: string, body: Record<string, unknown> | null, account: SecurityAccount, query: URLSearchParams): Promise<boolean> {
    const mine = securityOf(account.email);
    const answer = async (data: unknown, status = 200) => (await ok(route, data, status), true);
    const refuse = async (status: number, code: string, meta?: Record<string, unknown>) => (await fail(route, status, code, meta), true);
    const answerRaw = async (payload: unknown, status = 200) => (await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload) }), true);
    const guard = guarded.find(([verb, pattern]) => verb === method && pattern.test(path));
    if (guard) {
      const fresh = mine.confirm && Date.now() - mine.confirm.at < CONFIRM_FOR;
      if (!fresh) return refuse(403, 'CONFIRM_REQUIRED');
      if (guard[2] && twoStepOn(account, mine) && mine.confirm!.method !== 'secondStep') return refuse(403, 'CONFIRM_REQUIRED', { needs: 'secondStep' });
    }

    if (method === 'GET' && path === '/v1/me/security') return answer(summaryOf(account, mine));
    if (method === 'GET' && path === '/v1/me/security/checkup') {
      const summary = summaryOf(account, mine);
      const status = (needs: boolean) => (needs ? 'needs_attention' : 'ok');
      const signInKinds = ['add_recovery_email', 'add_recovery_phone', 'verify_recovery_phone', 'turn_on_two_step', 'add_passkey', 'get_backup_codes'];
      const signIn = summary.recommendations.filter((item) => signInKinds.includes(item.kind));
      const devices = devicesOut(mine);
      const devicesToCheck = devices.filter((device) => device.needsCheck).length;
      const activityToCheck = eventsOf(mine).filter((event) => event.isNew && event.state === 'open').length;
      const appsToReview = account.linkedApps.filter((app) => !app.reviewedAt);
      return answer({
        status: status(summary.recommendations.length > 0),
        recommendations: summary.recommendations,
        signInAndRecovery: { status: status(signIn.length > 0), recommendations: signIn },
        devices: { status: status(devicesToCheck > 0), toCheckCount: devicesToCheck, items: devices },
        activity: { status: status(activityToCheck > 0), toCheckCount: activityToCheck, items: summary.recentEvents },
        linkedApps: { status: status(appsToReview.length > 0), toReviewCount: appsToReview.length, items: account.linkedApps.map((app) => ({ ...app, needsReview: !app.reviewedAt, reviewedAt: app.reviewedAt ?? null })) },
      });
    }
    if (method === 'GET' && path === '/v1/me/security/events') {
      const from = query.get('createdFrom');
      const to = query.get('createdTo');
      const items = eventsOf(mine).filter((event) => (!from || event.createdAt >= from) && (!to || event.createdAt <= to));
      const limit = Number(query.get('limit') ?? 20);
      if (query.get('paginationMode') === 'cursor') {
        const after = query.get('cursor');
        const start = after ? items.findIndex((event) => event.id === after) + 1 : 0;
        const page = items.slice(start, start + limit);
        const hasMore = start + limit < items.length;
        return answerRaw({ success: true, data: page.map((event) => eventOut(mine, event)), meta: { limit, nextCursor: hasMore ? page.at(-1)!.id : null, hasMore } });
      }
      const pageNumber = Number(query.get('page') ?? 1);
      const page = items.slice((pageNumber - 1) * limit, pageNumber * limit);
      const totalPages = Math.max(1, Math.ceil(items.length / limit));
      return answerRaw({ success: true, data: page.map((event) => eventOut(mine, event)), meta: { page: pageNumber, limit, total: items.length, totalPages, nextPage: pageNumber < totalPages ? pageNumber + 1 : null, previousPage: pageNumber > 1 ? pageNumber - 1 : null } });
    }
    const eventPath = /^\/v1\/me\/security\/events\/([^/]+)(?:\/(recognise|secure))?$/.exec(path);
    if (eventPath) {
      const event = eventsOf(mine).find((known) => known.id === decodeURIComponent(eventPath[1]!));
      if (!event) return refuse(404, 'RESOURCE_NOT_FOUND');
      const device = deviceOf(mine, event.clientId);
      if (!eventPath[2] && method === 'GET') {
        event.isNew = false;
        return answer({ ...eventOut(mine, event), device: device ? { clientId: device.clientId, name: device.deviceName, os: device.os, firstSeenAt: device.firstSeenAt, lastSeenAt: device.lastSeenAt, location: placeOf(device), signedIn: true, recognisedAt: device.recognisedAt ?? null } : null });
      }
      if (eventPath[2] === 'recognise' && method === 'POST') {
        if (device?.current) return refuse(409, 'SECURITY_EVENT_OWN_DEVICE');
        if (event.state === 'open') event.state = 'recognised';
        if (device) device.recognisedAt = new Date().toISOString();
        return answer({ id: event.id, state: event.state });
      }
      if (eventPath[2] === 'secure' && method === 'POST') {
        // As the backend: a secured event does nothing again, and each take-back skips what has changed since.
        if (event.state === 'secured') return answer({ next: 'password', kept: [] });
        const kept: EventRef[] = [];
        if (device && !device.current) mine.devices = mine.devices.filter((known) => known !== device);
        else mine.devices = mine.devices.filter((known) => known.current);
        const addedPasskey = account.passkeys.findIndex((passkey) => passkey.credentialId === event.added);
        if (event.ref === 'passkey' && addedPasskey >= 0) {
          if (!account.hasPassword && account.passkeys.length === 1) kept.push('passkey');
          else account.passkeys.splice(addedPasskey, 1);
        }
        const addedPhone = mine.phones.find((phone) => phone.id === event.added);
        if (event.ref === 'twoStepPhone' && addedPhone) {
          mine.phones = mine.phones.filter((phone) => phone !== addedPhone);
          if (addedPhone.first && mine.phones[0]) mine.phones[0].first = true;
        }
        if (event.ref === 'totp') mine.totp = { on: false, enrolling: false, since: null };
        const contactKey = event.ref === 'recoveryPhone' ? 'phone' : event.ref === 'recoveryEmail' ? 'recoveryEmail' : null;
        if (contactKey && event.restores && account.recovery[contactKey].value === event.restores.value) Object.assign(account.recovery[contactKey], structuredClone(event.restores.previous));
        if (!methodsOf(account, mine).length) mine.switchOn = false;
        event.state = 'secured';
        return answer({ next: 'password', kept });
      }
    }
    if (method === 'PUT' && path === '/v1/me/password') {
      const length = String(body?.['newPassword'] ?? '').length;
      if (length < 8 || length > 128) return answerRaw({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Validation failed' }, meta: { validationErrors: ['newPassword must be between 8 and 128 characters'] } }, 400);
      account.password = String(body!['newPassword']);
      account.hasPassword = true;
      mine.changedAt = new Date().toISOString();
      // Every other browser session ends; Yahel apps used in the last 28 days stay.
      for (const device of mine.devices) device.sessions = device.sessions.filter((one) => one.current || (one.app && Date.now() - new Date(one.lastActiveAt ?? 0).getTime() < 28 * DAY));
      mine.devices = mine.devices.filter((device) => device.current || device.sessions.length > 0);
      record(mine, 'password_changed');
      return answer({ message: 'Password changed.' });
    }
    if (method === 'POST' && path === '/v1/me/two-step/on') {
      if (!methodsOf(account, mine).length) return refuse(409, 'TWO_STEP_NEEDS_A_STEP');
      mine.switchOn = true;
      mine.onSince = new Date().toISOString();
      record(mine, 'two_step_on');
      return answer({ on: true, onSince: mine.onSince });
    }
    if (method === 'POST' && path === '/v1/me/two-step/off') {
      if (context.setups?.[account.email]?.twoStepRequiredByOrganisation) return refuse(409, 'TWO_STEP_REQUIRED_BY_ORGANISATION');
      mine.switchOn = false;
      mine.onSince = null;
      record(mine, 'two_step_off');
      return answer({ on: false, onSince: null });
    }
    if (method === 'GET' && path === '/v1/me/two-step/prompt-phones') return answer({ items: [] });
    if (path === '/v1/me/two-step/phones') {
      if (method === 'GET') return answer({ items: mine.phones.map(phoneOut) });
      if (method === 'POST') {
        const number = String(body?.['phone'] ?? '');
        if (!/^\+\d{8,15}$/.test(number)) return refuse(400, 'VALIDATION_ERROR');
        if (mine.phones.some((phone) => phone.number === number)) return refuse(409, 'TWO_STEP_PHONE_ALREADY_ADDED');
        if (mine.phones.length >= 5) return refuse(409, 'TWO_STEP_PHONE_LIMIT_REACHED');
        const phone = { id: nextId('ph'), number, first: mine.phones.length === 0, addedAt: new Date().toISOString(), usableAt: ahead(24) };
        mine.phones.push(phone);
        record(mine, 'two_step_phone_added', 'twoStepPhone', phone.id);
        return answer(phoneOut(phone), 201);
      }
    }
    const phonePath = /^\/v1\/me\/two-step\/phones\/([^/]+)$/.exec(path);
    if (phonePath) {
      const phone = mine.phones.find((known) => known.id === decodeURIComponent(phonePath[1]!));
      if (!phone) return refuse(404, 'TWO_STEP_PHONE_NOT_FOUND');
      if (method === 'DELETE') {
        mine.phones = mine.phones.filter((known) => known !== phone);
        if (phone.first && mine.phones[0]) mine.phones[0].first = true;
        if (!methodsOf(account, mine).length) mine.switchOn = false;
        record(mine, 'two_step_phone_removed');
        return answer({ items: mine.phones.map(phoneOut) });
      }
      if (method === 'PATCH') {
        for (const known of mine.phones) known.first = known === phone;
        mine.phones = [phone, ...mine.phones.filter((known) => known !== phone)];
        record(mine, 'two_step_phone_first');
        return answer({ items: mine.phones.map(phoneOut) });
      }
    }
    if (method === 'POST' && path === '/v1/me/mfa/totp/enrol') {
      mine.totp.enrolling = true;
      return answer({ secret: appSecret, otpAuthUrl: `otpauth://totp/Yahel:${encodeURIComponent(account.email)}?secret=${appSecret}&issuer=Yahel` });
    }
    if (method === 'POST' && path === '/v1/me/mfa/totp/confirm') {
      if (!mine.totp.enrolling) return refuse(401, 'INVALID_TOKEN');
      if (body?.['code'] !== appCode) return refuse(401, 'MFA_INVALID');
      const changing = mine.totp.on;
      mine.totp = { on: true, enrolling: false, since: new Date().toISOString() };
      record(mine, changing ? 'authenticator_changed' : 'authenticator_added', 'totp');
      if (changing || mine.codes.list.length) return answer(null, 201);
      mine.codes = { list: newBackupCodes(), createdAt: new Date().toISOString() };
      return answer({ backupCodes: mine.codes.list }, 201);
    }
    if (method === 'DELETE' && path === '/v1/me/mfa/totp') {
      mine.totp = { on: false, enrolling: false, since: null };
      if (!methodsOf(account, mine).length) mine.switchOn = false;
      record(mine, 'authenticator_removed');
      return answer(null);
    }
    if (path === '/v1/me/mfa/backup-codes' && method === 'GET') return answer({ left: mine.codes.list.length, createdAt: mine.codes.createdAt });
    if (path === '/v1/me/mfa/backup-codes' && method === 'DELETE') {
      mine.codes = { list: [], createdAt: null };
      return answer(null);
    }
    if (method === 'POST' && path === '/v1/me/mfa/backup-codes/regenerate') {
      mine.codes = { list: newBackupCodes(), createdAt: new Date().toISOString() };
      record(mine, 'backup_codes_created');
      return answer({ backupCodes: mine.codes.list });
    }
    if (method === 'GET' && path === '/v1/auth/passkey/list') return answer(account.passkeys.map((passkey) => ({ aaguid: null, transports: ['internal'], kind: null, createdFromClientId: null, lastUsedAt: null, ...passkey })));
    if (method === 'POST' && path === '/v1/auth/passkey/test/begin') {
      if (!account.passkeys.length) return refuse(404, 'PASSKEY_NOT_FOUND');
      return answer({ options: { challenge: 'dGVzdC1jaGFsbGVuZ2U', timeout: 60000, rpId: 'localhost', userVerification: 'required', allowCredentials: account.passkeys.map(({ credentialId }) => ({ id: credentialId, type: 'public-key' })) }, challengeToken: context.webauthnChallengeFor('test', account.email) });
    }
    if (method === 'POST' && path === '/v1/auth/passkey/test/finish') {
      const challenge = context.takeWebauthnChallenge(String(body?.['challengeToken'] ?? ''));
      const id = (body?.['response'] as { id?: string } | undefined)?.id;
      const passkey = account.passkeys.find((known) => known.credentialId === id);
      if (challenge?.kind !== 'test' || challenge.email !== account.email || !passkey) return refuse(401, 'PASSKEY_VERIFICATION_FAILED');
      passkey.lastUsedAt = new Date().toISOString();
      return answer({ credentialId: passkey.credentialId, ok: true });
    }
    const passkeyPath = /^\/v1\/auth\/passkey\/([^/]+)$/.exec(path);
    if (passkeyPath && !['list'].includes(passkeyPath[1]!) && (method === 'PATCH' || method === 'DELETE')) {
      const at = account.passkeys.findIndex((passkey) => passkey.credentialId === decodeURIComponent(passkeyPath[1]!));
      if (at < 0) return refuse(404, 'PASSKEY_NOT_FOUND');
      if (method === 'PATCH') {
        const name = String(body?.['name'] ?? '').trim();
        if (name.length < 1 || name.length > 20) return refuse(422, 'VALIDATION_ERROR');
        account.passkeys[at]!.deviceName = name;
        return answer({ aaguid: null, transports: ['internal'], kind: null, createdFromClientId: null, lastUsedAt: null, ...account.passkeys[at] });
      }
      if (!account.hasPassword && account.passkeys.length === 1) return refuse(409, 'PASSKEY_LAST_SIGN_IN_METHOD');
      const [removed] = account.passkeys.splice(at, 1);
      if (!methodsOf(account, mine).length) mine.switchOn = false;
      record(mine, 'passkey_removed');
      return answer({ credentialId: removed!.credentialId });
    }
    if (method === 'GET' && path === '/v1/me/recovery') return answer(account.recovery);
    if (path === '/v1/me/recovery/phone' && (method === 'PUT' || method === 'DELETE')) {
      const previous = structuredClone(account.recovery.phone);
      if (method === 'PUT') {
        const number = String(body?.['phone'] ?? '');
        if (!/^\+\d{8,15}$/.test(number)) return refuse(400, 'VALIDATION_ERROR');
        account.recovery.phone = { configured: true, verified: false, value: maskNumber(number), lastUpdatedAt: new Date().toISOString(), pending: null };
      } else account.recovery.phone = { configured: false, verified: false, value: null, lastUpdatedAt: new Date().toISOString(), pending: null };
      record(mine, 'recovery_phone_changed', 'recoveryPhone', undefined, { value: account.recovery.phone.value, previous });
      return answer(account.recovery);
    }
    if (method === 'POST' && path === '/v1/me/recovery/email/send-code') {
      const email = String(body?.['email'] ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return refuse(400, 'VALIDATION_ERROR');
      if (email === account.email) return refuse(422, 'VALIDATION_ERROR');
      mine.emailCode = { email, tries: 0 };
      const [local = '', domain = ''] = email.split('@');
      return answer({ message: 'Code sent.', sentTo: `${local.charAt(0)}***@${domain}`, resendInSeconds: 30, sendsLeft: 4 });
    }
    if (method === 'POST' && path === '/v1/me/recovery/email/verify') {
      if (!mine.emailCode) return refuse(401, 'INVALID_TOKEN');
      mine.emailCode.tries += 1;
      if (mine.emailCode.tries > 5) {
        mine.emailCode = null;
        return refuse(429, 'TOKEN_MAX_ATTEMPTS');
      }
      if (body?.['code'] !== emailedCode) return refuse(401, 'INVALID_TOKEN');
      const [local = '', domain = ''] = mine.emailCode.email.split('@');
      const previous = structuredClone(account.recovery.recoveryEmail);
      account.recovery.recoveryEmail = { configured: true, verified: true, value: `${local.charAt(0)}***@${domain}`, lastUpdatedAt: new Date().toISOString(), pending: null };
      mine.emailCode = null;
      record(mine, 'recovery_email_changed', 'recoveryEmail', undefined, { value: account.recovery.recoveryEmail.value, previous });
      return answer(account.recovery);
    }
    if (method === 'GET' && path === '/v1/auth/devices') {
      const devices = devicesOut(mine);
      if (query.get('groupBy') === 'kind') {
        const groups = (['computer', 'phone', 'tablet'] as const).map((kind) => ({ kind, devices: devices.filter((device) => device.kind === kind) })).filter((group) => group.devices.length);
        return answer(groups.map((group) => ({ ...group, sessionCount: group.devices.reduce((sum, device) => sum + device.sessions.length, 0) })));
      }
      return answer(devices);
    }
    const devicePath = /^\/v1\/auth\/devices\/([^/]+)(\/recognise)?$/.exec(path);
    if (devicePath) {
      const device = deviceOf(mine, decodeURIComponent(devicePath[1]!));
      if (!device) return refuse(404, 'RESOURCE_NOT_FOUND');
      if (devicePath[2] && method === 'POST') {
        if (device.current) return refuse(409, 'SECURITY_EVENT_OWN_DEVICE');
        const open = mine.events.filter((event) => event.clientId === device.clientId && event.kind === 'new_sign_in' && event.state === 'open');
        for (const event of open) event.state = 'recognised';
        device.recognisedAt = new Date().toISOString();
        return answer({ clientId: device.clientId, recognisedAt: device.recognisedAt, recognisedEvents: open.length });
      }
      if (!devicePath[2] && method === 'DELETE') {
        if (device.current) return refuse(400, 'BAD_REQUEST');
        mine.devices = mine.devices.filter((known) => known !== device);
        return answer(null);
      }
    }
    const sessionPath = /^\/v1\/auth\/sessions\/([^/]+)$/.exec(path);
    if (sessionPath && method === 'DELETE') {
      const id = decodeURIComponent(sessionPath[1]!);
      const device = mine.devices.find((known) => known.sessions.some((one) => one.sessionId === id));
      if (!device) return refuse(404, 'RESOURCE_NOT_FOUND');
      if (device.sessions.find((one) => one.sessionId === id)!.current) return refuse(422, 'VALIDATION_ERROR');
      device.sessions = device.sessions.filter((one) => one.sessionId !== id);
      if (!device.sessions.length) mine.devices = mine.devices.filter((known) => known !== device);
      return answer(null);
    }
    if (method === 'POST' && path === '/v1/auth/sessions/revoke-others') {
      const revokedCount = mine.devices.filter((device) => !device.current).reduce((sum, device) => sum + device.sessions.length, 0);
      mine.devices = mine.devices.filter((device) => device.current);
      return answer({ revokedCount });
    }
    const reviewed = /^\/v1\/me\/linked-apps\/([^/]+)\/reviewed$/.exec(path);
    if (reviewed && method === 'POST') {
      const app = account.linkedApps.find((known) => known.clientId === decodeURIComponent(reviewed[1]!));
      if (!app) return refuse(404, 'OAUTH_GRANT_NOT_FOUND');
      app.reviewedAt = new Date().toISOString();
      return answer({ clientId: app.clientId, reviewedAt: app.reviewedAt });
    }

    // "Confirm it's you": started by Yahel Account, answered in the accounts app as the same account.
    if (method === 'POST' && path === '/v1/me/confirm/challenges') {
      const returnPath = String(body?.['returnPath'] ?? '');
      if (!/^\/u\/\d+\/[A-Za-z0-9/_-]*(\?[A-Za-z0-9=&_%-]*)?$/.test(returnPath) || /\/\.\.?(\/|$)|\/\//.test(returnPath)) return refuse(400, 'VALIDATION_ERROR');
      const challengeId = nextId('challenge');
      challenges.set(challengeId, { email: account.email, returnPath, secondStep: body?.['secondStep'] === true, passkeyToken: null, texted: false });
      return answer({ challengeId });
    }
    const challengePath = /^\/v1\/me\/confirm\/challenges\/([^/]+)(?:\/(.+))?$/.exec(path);
    if (challengePath) {
      const id = decodeURIComponent(challengePath[1]!);
      const challenge = challenges.get(id);
      if (!challenge || challenge.email !== account.email) return refuse(400, 'CONFIRM_CHALLENGE_INVALID');
      const readyPhone = mine.phones.find((phone) => phone.first && isReady(phone)) ?? mine.phones.find(isReady);
      const withPassword = account.hasPassword && !(challenge.secondStep && twoStepOn(account, mine));
      const methods = [...(account.passkeys.length ? ['passkey'] : []), ...(withPassword ? ['password'] : []), ...(mine.totp.on ? ['totp'] : []), ...(readyPhone ? ['sms'] : []), ...(mine.codes.list.length ? ['backupCode'] : [])];
      const step = challengePath[2];
      // A passkey made on the device this request comes from (the one the devices list calls current), on the device itself.
      const thisDevice = mine.devices.find((device) => device.current)?.clientId ?? null;
      const passkeyOnThisDevice = thisDevice !== null && account.passkeys.some((passkey) => passkey.kind === 'platform' && passkey.createdFromClientId === thisDevice);
      if (!step && method === 'GET') return answer({ email: `${account.email.charAt(0)}***@${account.email.split('@')[1]}`, methods, smsTo: readyPhone ? `***${readyPhone.number.slice(-4)}` : null, passkeyOnThisDevice });
      const passed = async (factor: 'password' | 'secondStep') => {
        challenges.delete(id);
        mine.confirm = { at: Date.now(), method: factor };
        mine.confirmTries = 0;
        return answer({ returnPath: challenge.returnPath });
      };
      const wrong = async (code: string) => {
        mine.confirmTries += 1;
        return mine.confirmTries > 5 ? refuse(429, 'TOO_MANY_REQUESTS') : refuse(401, code);
      };
      if (step === 'password' && method === 'POST') {
        if (!withPassword) return refuse(account.hasPassword ? 400 : 403, account.hasPassword ? 'CONFIRM_CHALLENGE_INVALID' : 'FORBIDDEN');
        return body?.['password'] === account.password ? passed('password') : wrong('INVALID_CREDENTIALS');
      }
      if (step === 'passkey/begin' && method === 'POST') {
        const challengeToken = context.webauthnChallengeFor('authentication', account.email);
        challenge.passkeyToken = challengeToken;
        return answer({ options: { challenge: 'Y29uZmlybQ', timeout: 60000, rpId: 'localhost', userVerification: 'required', allowCredentials: account.passkeys.map(({ credentialId }) => ({ id: credentialId, type: 'public-key' })) }, challengeToken });
      }
      if (step === 'passkey/finish' && method === 'POST') {
        const token = String(body?.['challengeToken'] ?? '');
        context.takeWebauthnChallenge(token);
        if (token !== challenge.passkeyToken) return refuse(401, 'PASSKEY_VERIFICATION_FAILED');
        const id = (body?.['response'] as { id?: string } | undefined)?.id;
        return account.passkeys.some((passkey) => passkey.credentialId === id) ? passed('secondStep') : wrong('INVALID_CREDENTIALS');
      }
      if (step === 'totp' && method === 'POST') return body?.['code'] === appCode && mine.totp.on ? passed('secondStep') : wrong('MFA_INVALID');
      if (step === 'sms/send' && method === 'POST') {
        if (!readyPhone) return refuse(409, 'TWO_STEP_PHONE_NOT_READY');
        challenge.texted = true;
        return answer({ message: 'Code sent.', sentTo: `***${readyPhone.number.slice(-4)}`, resendInSeconds: 30, sendsLeft: 4 });
      }
      if (step === 'sms' && method === 'POST') return challenge.texted && body?.['code'] === textedCode ? passed('secondStep') : wrong('MFA_INVALID');
      if (step === 'backup-code' && method === 'POST') {
        const code = String(body?.['code'] ?? '').replace(/\s/g, '');
        const at = mine.codes.list.findIndex((known) => known.replace(/\s/g, '') === code);
        if (at < 0) return wrong('MFA_INVALID');
        mine.codes.list.splice(at, 1);
        return passed('secondStep');
      }
    }
    return false;
  }

  /** What sign-in's second step offers this account: its steps and whether backup codes are left. */
  const secondStepsOf = (account: SecurityAccount) => {
    const mine = securityOf(account.email);
    return { methods: methodsOf(account, mine), backupCodes: mine.codes.list.length > 0, readyPhone: mine.phones.find(isReady) ?? null };
  };

  return { state, handle, securityOf, secondStepsOf, record };
}

export type SecurityMock = ReturnType<typeof createSecurityMock>;
