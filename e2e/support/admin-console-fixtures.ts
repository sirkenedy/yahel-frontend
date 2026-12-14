import type { AdminDashboard, MemberDevice, MemberPasskey, MemberProfile, MemberRole, MemberSecurityOverview, MemberStatus, Schemas, Workspace, WorkspaceDomain, WorkspaceMemberDetails, WorkspaceUnit } from '../../packages/api-client/src/types';

/**
 * The Admin console's example organisation, as the design boards draw it (`design-system/admin-console/`,
 * the prototype's seed users, units and groups): Northwind Studio at northwind.example, run by Amara, with six
 * people. Plain data in the backend's shapes, so browser tests, design-QA captures and later slices share one cast.
 */

const day = 86_400_000;
const daysAgo = (days: number, at = '09:41') => `${new Date(Date.now() - days * day).toISOString().slice(0, 10)}T${at}:00.000Z`;

export const northwind = {
  tenantId: '64f000000000000000000200',
  name: 'Northwind Studio',
  slug: 'northwind-studio',
  domain: 'northwind.example',
  /** A second domain, added and still to be verified. */
  otherDomain: 'northwindstudio.com',
} as const;

/** The administrator the console is opened as: Amara Okafor, who made the workspace. Her account is the accounts mock's `profile`. */
export const amara = { email: `amara@${northwind.domain}`, displayName: 'Amara Okafor', firstName: 'Amara', globalId: '64f000000000000000000001' } as const;

const unit = (fields: Pick<WorkspaceUnit, '_id' | 'name' | 'path' | 'parentId'> & Partial<WorkspaceUnit>): WorkspaceUnit => ({ tenantId: northwind.tenantId, isGuest: false, memberCount: 0, ...fields });

/** The units the Users board shows: the organisation, its locked Guests unit, Lagos office and the Design team inside it. */
export const units = {
  root: unit({ _id: '64f000000000000000000300', name: northwind.name, path: '/', parentId: null }),
  guests: unit({ _id: '64f000000000000000000301', name: 'Guests', path: '/guests', parentId: '64f000000000000000000300', isGuest: true }),
  lagos: unit({ _id: '64f000000000000000000302', name: 'Lagos office', path: '/lagos', parentId: '64f000000000000000000300' }),
  design: unit({ _id: '64f000000000000000000303', name: 'Design team', path: '/lagos/design', parentId: '64f000000000000000000302' }),
} as const;

const blankProfile = (): MemberProfile => ({
  contact: { email: null, phone: null, address: { line1: null, line2: null, city: null, region: null, postalCode: null, country: null } },
  employee: { employeeId: null, jobTitle: null, type: null, manager: null, department: null, costCenter: null, location: { buildingId: null, floorName: null, floorSection: null } },
});

interface Cast {
  _id: string;
  globalIdentityId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: MemberRole;
  status: MemberStatus;
  unit: WorkspaceUnit;
  guest?: boolean;
  twoStep?: ('totp' | 'passkey')[];
  lastSignInAt?: string | null;
  createdAt: string;
  inviteSentTo?: string;
  /** When a removed person was removed: the backend's `updatedAt`. */
  removedAt?: string;
  jobTitle?: string;
  department?: string;
  phone?: string;
  /** Their home email, which the board calls the personal email. */
  contactEmail?: string;
}

const memberOf = (cast: Cast): WorkspaceMemberDetails => {
  const profile = blankProfile();
  profile.contact.phone = cast.phone ?? null;
  profile.contact.email = cast.contactEmail ?? null;
  profile.employee.jobTitle = cast.jobTitle ?? null;
  profile.employee.department = cast.department ?? null;
  return {
    _id: cast._id,
    globalIdentityId: cast.globalIdentityId,
    tenantId: northwind.tenantId,
    role: cast.role,
    type: cast.guest ? 'guest' : 'internal',
    status: cast.status,
    ouPath: cast.unit.path,
    ou: { _id: cast.unit._id, name: cast.unit.name, path: cast.unit.path },
    person: { displayName: `${cast.firstName} ${cast.lastName}`, firstName: cast.firstName, lastName: cast.lastName, email: cast.email, photoUrl: null, accountType: cast.guest ? 'personal' : cast.role === 'OWNER' ? 'business' : 'managed' },
    profile,
    // The organisation owns the methods of its own accounts only; a guest's are not its to read.
    twoStep: { enrolled: Boolean(cast.twoStep?.length), methods: cast.guest ? null : (cast.twoStep ?? []), required: false },
    lastSignInAt: cast.lastSignInAt ?? null,
    inviteSentTo: cast.inviteSentTo ?? null,
    inviteExpiresAt: cast.status === 'invited' ? daysAgo(-5) : null,
    invitedBy: cast.status === 'invited' ? amara.globalId : null,
    joinedAt: cast.status === 'invited' ? null : cast.createdAt,
    suspendedAt: cast.status === 'suspended' ? daysAgo(1) : null,
    createdAt: cast.createdAt,
    updatedAt: cast.removedAt ?? cast.createdAt,
    ...(cast.removedAt ? { removedAt: cast.removedAt, restorableUntil: new Date(new Date(cast.removedAt).getTime() + 20 * 24 * 60 * 60 * 1000).toISOString() } : {}),
    security: { requirePasswordChange: cast.status === 'invited', passwordChangedAt: cast.status === 'invited' ? null : cast.createdAt },
  };
};

/**
 * The six people on the Users board, by first name, with the statuses and units drawn there. Their ids are picked so
 * each face takes the colour the boards give that person (`faceTone` in `@yahel/ui`).
 */
export const people = {
  amara: memberOf({ _id: '64f000000000000000000502', globalIdentityId: amara.globalId, firstName: 'Amara', lastName: 'Okafor', email: amara.email, role: 'OWNER', status: 'active', unit: units.root, twoStep: ['passkey'], lastSignInAt: daysAgo(0), createdAt: daysAgo(3), jobTitle: 'Founder', department: 'Management', phone: '+234 803 555 0142' }),
  tunde: memberOf({ _id: '64f000000000000000000505', globalIdentityId: '64f000000000000000000602', firstName: 'Tunde', lastName: 'Bakare', email: `tunde@${northwind.domain}`, role: 'MEMBER', status: 'invited', unit: units.lagos, createdAt: daysAgo(3, '10:02'), inviteSentTo: 'tunde.bakare@mail.example' }),
  priya: memberOf({ _id: '64f000000000000000000508', globalIdentityId: '64f000000000000000000603', firstName: 'Priya', lastName: 'Nair', email: `priya@${northwind.domain}`, role: 'MEMBER', status: 'invited', unit: units.design, createdAt: daysAgo(3, '10:04'), inviteSentTo: 'priya.nair@mail.example' }),
  kofi: memberOf({ _id: '64f00000000000000000050c', globalIdentityId: '64f000000000000000000002', firstName: 'Kofi', lastName: 'Mensah', email: `kofi@${northwind.domain}`, role: 'MEMBER', status: 'active', unit: units.lagos, twoStep: ['passkey', 'totp'], lastSignInAt: daysAgo(1, '08:12'), createdAt: daysAgo(2), jobTitle: 'Operations lead', department: 'Operations', phone: '+234 802 555 0187', contactEmail: 'kofi.mensah@mail.example' }),
  ngozi: memberOf({ _id: '64f00000000000000000050e', globalIdentityId: '64f000000000000000000605', firstName: 'Ngozi', lastName: 'Adeyemi', email: `ngozi@${northwind.domain}`, role: 'MEMBER', status: 'suspended', unit: units.design, lastSignInAt: daysAgo(5, '16:20'), createdAt: daysAgo(2, '11:15'), jobTitle: 'Product designer', department: 'Design' }),
  chidi: memberOf({ _id: '64f000000000000000000513', globalIdentityId: '64f000000000000000000606', firstName: 'Chidi', lastName: 'Eze', email: 'chidi.eze@partner.example', role: 'GUEST', status: 'active', unit: units.guests, guest: true, lastSignInAt: daysAgo(3, '14:05'), createdAt: daysAgo(3, '13:30') }),
} as const;

/** What a person's Security tab reads, kept apart from the people so a test can change one person's. */
export interface SecurityState {
  password: MemberSecurityOverview['password'];
  backupCodesRemaining: number;
  recovery: MemberSecurityOverview['recovery'];
  passkeys: MemberPasskey[];
  devices: MemberDevice[];
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** Kofi's Security tab as the boards draw it: two keys, three devices, recovery details, a password three weeks old. */
export const kofiSecurity: SecurityState = {
  password: { lastChangedAt: daysAgo(21), mustChangeAtNextSignIn: false },
  backupCodesRemaining: 8,
  recovery: { email: 'kofi.mensah@example.com', phone: '+234 802 555 0187', phoneVerified: true },
  passkeys: [
    { _id: '64f000000000000000000901', deviceName: 'Passkey on iPhone', createdAt: '2026-10-12T10:00:00.000Z', lastUsedAt: daysAgo(1) },
    { _id: '64f000000000000000000902', deviceName: 'YubiKey 5', createdAt: '2026-11-03T10:00:00.000Z', lastUsedAt: null },
  ],
  devices: [
    { _id: '64f000000000000000000911', name: 'Chrome on Mac', os: 'macOS', lastSeenAt: minutesAgo(1), location: { city: 'Lagos', country: 'NG' }, signedIn: true },
    { _id: '64f000000000000000000912', name: 'Yahel app on iPhone', os: 'iOS', lastSeenAt: daysAgo(1), location: { city: 'Lagos', country: 'NG' }, signedIn: true },
    { _id: '64f000000000000000000913', name: 'Safari on iPad', os: 'iPadOS', lastSeenAt: daysAgo(4), location: { city: 'Abuja', country: 'NG' }, signedIn: true },
  ],
};

/** Anyone else's Security tab: what the member record says, and nothing set up beyond it. */
export const securityStateOf = (member: WorkspaceMemberDetails): SecurityState =>
  member._id === people.kofi._id
    ? structuredClone(kofiSecurity)
    : {
        password: { lastChangedAt: member.security.passwordChangedAt, mustChangeAtNextSignIn: member.security.requirePasswordChange },
        backupCodesRemaining: member.twoStep.methods?.includes('totp') ? 8 : 0,
        recovery: { email: member.profile.contact.email, phone: null, phoneVerified: false },
        passkeys: member.twoStep.methods?.includes('passkey') ? [{ _id: `${member._id.slice(0, -2)}9f`, deviceName: 'Passkey on Mac', createdAt: member.createdAt ?? daysAgo(2), lastUsedAt: null }] : [],
        devices: [],
      };

/** The account the boards' Recently deleted holds: Emeka Obi, removed 13 days ago, so 17 days are left to restore it. */
export const deletedPeople = {
  emeka: memberOf({ _id: '64f000000000000000000515', globalIdentityId: '64f000000000000000000615', firstName: 'Emeka', lastName: 'Obi', email: `emeka@${northwind.domain}`, role: 'MEMBER', status: 'removed', unit: units.lagos, lastSignInAt: daysAgo(17, '15:10'), createdAt: daysAgo(40), removedAt: daysAgo(13) }),
} as const;

/** Kofi's alias, as the person boards draw it. */
export const kofiAlias = { _id: '64f000000000000000000701', address: `k.mensah@${northwind.domain}`, domain: northwind.domain, createdAt: daysAgo(2) };

/** The workspace's domains: the primary one verified, and a second waiting for its TXT record. */
export const domains: WorkspaceDomain[] = [
  { _id: '64f000000000000000000401', domain: northwind.domain, method: 'TXT', status: 'verified', isPrimary: true, mxConfigured: false, verifiedAt: daysAgo(2), lastCheckedAt: daysAgo(2) },
  { _id: '64f000000000000000000402', domain: northwind.otherDomain, method: 'TXT', status: 'pending', isPrimary: false, mxConfigured: false, verificationToken: 'yahel-verify=example-not-a-secret', verifiedAt: null, lastCheckedAt: null },
];

type Group = Schemas['GroupResponseDto'];
const group = (id: string, name: string, localPart: string, description: string): Group => ({
  _id: id,
  name,
  description,
  email: `${localPart}@${northwind.domain}`,
  emailLocalPart: localPart,
  emailDomain: northwind.domain,
  accessType: 'team',
  accessSettings: {},
  joinPolicy: 'invited_only',
  allowExternalMembers: false,
  allowUserInviteExternal: false,
  labels: ['mailing'],
  createdBy: amara.globalId,
  tenantId: northwind.tenantId,
});

/** The groups the person page's Groups panel offers. */
export const groups: Group[] = [
  group('64f000000000000000000701', 'Everyone', 'everyone', 'Everyone at Northwind Studio'),
  group('64f000000000000000000702', 'Lagos office', 'lagos', 'People who work from the Lagos office'),
  group('64f000000000000000000703', 'Design', 'design', 'The design team'),
  group('64f000000000000000000704', 'Support', 'support', 'Answers customers'),
  group('64f000000000000000000705', 'Finance', 'finance', 'Invoices and payments'),
];

/** A trial of the Business plan with 10 seats, 12 days left. As the backend has it, `plan` stays free until a payment; the trial names the plan being trialled. */
export const billing = (seatsUsed: number): Workspace['billing'] => ({
  id: '64f000000000000000000801',
  plan: 'free',
  status: 'trialing',
  seats: { limit: 10, used: seatsUsed },
  trial: { plan: 'business', startedAt: daysAgo(2), endsAt: daysAgo(-12), daysLeft: 12, ended: false, convertedAt: null },
});

export const settings: Workspace['settings'] = {
  signIn: { mfaRequired: false, enforceSSO: false, allowedAuthMethods: ['password', 'passkey'], session: { ttlHours: 336 } },
  passwords: { temporary: { ttlDays: 7 } },
  members: { defaultRole: 'MEMBER', guests: { allowed: true }, emails: { blockPersonal: false, allowedDomains: [] } },
};

/** Who holds a seat, as the backend counts them: internal members who are active, invited or suspended. */
export const seatHolders = (members: readonly WorkspaceMemberDetails[]) => members.filter((one) => one.type === 'internal' && one.status !== 'removed');

/** `GET /admin/tenants/me` for the workspace as it stands. */
export const workspaceOf = (members: readonly WorkspaceMemberDetails[], domainList: readonly WorkspaceDomain[]): Workspace => ({
  _id: northwind.tenantId,
  slug: northwind.slug,
  displayName: northwind.name,
  status: 'active',
  primaryDomainId: domainList.find((one) => one.isPrimary)?._id ?? null,
  logoUrl: null,
  settings,
  billing: billing(seatHolders(members).length),
});

/** `GET /admin/dashboard`, worked out from the people and domains the way the backend does. */
export const dashboardOf = (members: readonly WorkspaceMemberDetails[], domainList: readonly WorkspaceDomain[]): AdminDashboard => {
  const internal = members.filter((one) => one.type === 'internal');
  const active = internal.filter((one) => one.status === 'active');
  const primary = domainList.find((one) => one.isPrimary) ?? null;
  const items: AdminDashboard['setup']['items'] = [
    { id: 'account', available: true, done: true },
    { id: 'verify_domain', available: true, done: primary?.status === 'verified' },
    { id: 'add_team', available: true, done: seatHolders(members).length > 1 },
    { id: 'switch_on_mail', available: false, done: false },
    { id: 'protect_mail', available: false, done: false },
  ];
  const available = items.filter((item) => item.available);
  return {
    billing: billing(seatHolders(members).length),
    people: {
      active: active.length,
      invited: internal.filter((one) => one.status === 'invited').length,
      suspended: internal.filter((one) => one.status === 'suspended').length,
      guests: members.filter((one) => one.type === 'guest' && one.status !== 'removed').length,
      total: seatHolders(members).length,
      faces: [...active]
        .sort((a, b) => (b.lastSignInAt ?? '').localeCompare(a.lastSignInAt ?? ''))
        .slice(0, 4)
        .map((one) => ({ memberId: one._id, displayName: one.person?.displayName ?? null, photoUrl: one.person?.photoUrl ?? null })),
    },
    primaryDomain: primary ? { _id: primary._id, domain: primary.domain, ownership: primary.status, mail: 'unavailable', protection: 'unavailable' } : null,
    setup: { items, available: available.length, done: available.filter((item) => item.done).length },
    twoStep: { total: active.length, enrolled: active.filter((one) => one.twoStep.enrolled).length, required: active.filter((one) => one.twoStep.required).length, requiredNotEnrolled: active.filter((one) => one.twoStep.required && !one.twoStep.enrolled).length },
  };
};

// Each module's fixtures, in its own section, so parallel changes don't touch the same lines.
// --- groups ---
type GridAudience = 'owners' | 'managers' | 'members' | 'entireOrg' | 'external';
type GroupMatrix = Record<'contactOwners' | 'viewConversations' | 'post' | 'viewMembers' | 'manageMembers', Record<GridAudience, boolean>>;
const tick = (...given: GridAudience[]) => Object.fromEntries((['owners', 'managers', 'members', 'entireOrg', 'external'] as const).map((one) => [one, one === 'owners' || given.includes(one)])) as Record<GridAudience, boolean>;
const preset = (view: GridAudience[], post: GridAudience[], list: GridAudience[]): GroupMatrix => ({ contactOwners: tick('managers', 'members', 'entireOrg', 'external'), viewConversations: tick(...view), post: tick(...post), viewMembers: tick(...list), manageMembers: tick('managers') });

/** The backend's access presets (`access-type-presets.util.ts`), for the mock to work a group's type out as the server does. */
export const groupPresets = {
  public: { accessSettings: preset(['managers', 'members', 'entireOrg'], ['managers', 'members', 'entireOrg'], ['managers', 'members', 'entireOrg']), joinPolicy: 'anyone_can_join' },
  team: { accessSettings: preset(['managers', 'members'], ['managers', 'members'], ['managers', 'members']), joinPolicy: 'anyone_can_join' },
  announcement_only: { accessSettings: preset(['managers', 'members', 'entireOrg'], ['managers'], ['managers']), joinPolicy: 'anyone_can_join' },
  restricted: { accessSettings: preset(['managers', 'members'], ['managers', 'members'], ['managers', 'members']), joinPolicy: 'anyone_can_ask' },
} as const;

/** One member of a group in the mock: its authorisation subject, role and email delivery. */
export interface GroupSeat {
  subject: string;
  role: 'owner' | 'manager' | 'member';
  delivery: 'each' | 'digest' | 'none';
}

/** The prototype's five groups (`groupSeed`), with the access, labels and outside settings the boards draw. */
export const boardGroups: Group[] = groups.map((one) => {
  const shape = (
    {
      everyone: { type: 'announcement_only', description: 'Everyone at Northwind Studio. New people join automatically.' },
      lagos: { type: 'team', description: 'Everyone who works from the Lagos office.' },
      design: { type: 'restricted', description: 'Product and brand design.' },
      support: { type: 'public', description: 'Customer questions. Replies go out from support@.', allowExternalMembers: true },
      finance: { type: 'restricted', description: 'Budgets, invoices and payroll.' },
    } as const
  )[one.emailLocalPart as 'everyone' | 'lagos' | 'design' | 'support' | 'finance'];
  const { accessSettings, joinPolicy } = groupPresets[shape.type];
  return { ...one, description: shape.description, accessType: shape.type, accessSettings: structuredClone(accessSettings) as unknown as Group['accessSettings'], joinPolicy, allowExternalMembers: 'allowExternalMembers' in shape, labels: one.emailLocalPart === 'finance' ? ['mailing', 'security'] : ['mailing'], memberCount: 0, externalCount: 0 };
});

const user = (member: WorkspaceMemberDetails, role: GroupSeat['role'] = 'member', delivery: GroupSeat['delivery'] = 'each'): GroupSeat => ({ subject: `user:${member.globalIdentityId}`, role, delivery });

/** Who is in each group, by group id, as the boards draw them. Lagos office holds Design, so Design's people are in it too. */
export const boardSeats: Record<string, GroupSeat[]> = {
  [groups[0]!._id]: [user(people.amara, 'owner'), user(people.kofi), user(people.tunde), user(people.priya), user(people.ngozi)],
  [groups[1]!._id]: [user(people.kofi, 'owner'), user(people.tunde), { subject: `group:${groups[2]!._id}#member`, role: 'member', delivery: 'each' }],
  [groups[2]!._id]: [user(people.amara, 'owner'), user(people.priya)],
  [groups[3]!._id]: [user(people.amara, 'owner', 'digest'), user(people.kofi, 'manager'), user(people.chidi), { subject: 'external:help@paystack.example', role: 'member', delivery: 'each' }],
  [groups[4]!._id]: [user(people.amara, 'owner')],
};
// --- end groups ---
// --- target-audiences ---
type Audience = Schemas['TargetAudienceResponseDto'];
const audience = (id: string, name: string, description: string, fields: Partial<Audience> = {}): Audience => ({
  _id: id,
  tenantId: northwind.tenantId,
  name,
  description,
  isDefault: false,
  memberCount: 0,
  usedIn: [],
  createdBy: amara.globalId,
  createdAt: daysAgo(2),
  updatedAt: daysAgo(2),
  ...fields,
});

/** The audiences the boards draw: the default one, which Yahel makes, and Team managers, used in Drive and Docs. */
export const audiences = {
  everyone: audience('64f000000000000000000a01', northwind.name, 'Default audience with everyone in your organisation. Updated automatically.', { isDefault: true, createdBy: '' }),
  managers: audience('64f000000000000000000a02', 'Team managers', 'People who lead a team or a project', { usedIn: ['drive'] }),
} as const;

/** A member of an audience, by kind and id: a person's identity id, or a group's id. */
export interface AudienceMemberRef {
  kind: 'user' | 'group';
  id: string;
}

/** Who is in each audience: Team managers holds Kofi, Ngozi and the Design group, as the boards draw it. */
export const audienceMembers: Record<string, AudienceMemberRef[]> = {
  [audiences.managers._id]: [
    { kind: 'user', id: people.kofi.globalIdentityId },
    { kind: 'user', id: people.ngozi.globalIdentityId },
    { kind: 'group', id: groups[2]!._id },
  ],
};

export interface AudienceState {
  audiences: Audience[];
  members: Map<string, AudienceMemberRef[]>;
  made: number;
}
const audienceStates = new WeakMap<object, AudienceState>();

/** The mock's audiences for one page, copied the first time they're asked for, so what a test changes stays in that test. */
export function audienceStateOf(page: object, start: { audiences?: Audience[]; audienceMembers?: Record<string, AudienceMemberRef[]> }) {
  let state = audienceStates.get(page);
  if (!state) {
    state = { audiences: structuredClone(start.audiences ?? Object.values(audiences)), members: new Map(Object.entries(structuredClone(start.audienceMembers ?? audienceMembers))), made: 0 };
    audienceStates.set(page, state);
  }
  return state;
}
// --- end target-audiences ---
// --- units ---
/** The units as the Organisational units boards describe them (the prototype's `ouSeed`). */
export const describedUnits: WorkspaceUnit[] = [
  { ...units.root, description: 'Everyone in your organisation' },
  { ...units.guests, description: 'People from outside you invite. Yahel manages this unit.' },
  { ...units.lagos, description: 'Staff based in the Lagos office' },
  { ...units.design, description: 'Product and brand designers' },
];
// --- end units ---
// --- members unit move ---
// --- end members unit move ---

// --- guests ---
/** Yahel's platform mail domain in the mocks (as `platformConfig.emailDomain`), under which guest IDs are made. */
export const platformDomain = 'yahel.example';

/** A guest ID as the guest accounts plan builds it: the real email with `@` as `_`, at the organisation's primary domain under `guest.` and the platform's domain. */
export const guestAddressOf = (email: string, primaryDomain = northwind.domain) => `${email.toLowerCase().replace('@', '_')}@${primaryDomain}.guest.${platformDomain}`;

/** The Guests board's second guest, a guest account: invited, not accepted yet, never named, so their name is their real email. Chidi (`people.chidi`) is a guest from before guest IDs. */
export const ifeGuest: WorkspaceMemberDetails = {
  ...memberOf({ _id: '64f000000000000000000515', globalIdentityId: '64f000000000000000000607', firstName: '', lastName: '', email: 'ife.balogun@studio.example', role: 'GUEST', status: 'invited', unit: units.guests, guest: true, createdAt: daysAgo(0, '08:15') }),
  person: { displayName: 'ife.balogun@studio.example', firstName: null, lastName: null, email: guestAddressOf('ife.balogun@studio.example'), photoUrl: null, accountType: 'guest' },
  inviteSentTo: 'ife.balogun@studio.example',
};

/** Addresses that already have a Yahel account of their own: inviting one makes them external, never a guest. */
export const yahelAccounts: readonly string[] = ['femi@personal.example', 'tola@another.example'];
// --- end guests ---
