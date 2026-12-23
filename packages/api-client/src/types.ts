import type { components, operations, paths } from './schema';

export type Schemas = components['schemas'];

// The backend's OpenAPI description does not declare response bodies yet, so these are
// written by hand from the backend source. Replace with generated types once it does.
/**
 * What every token-issuing endpoint answers to a web client (login, second step, passkey, context, refresh).
 * The refresh token never reaches script: the server keeps it in an HttpOnly cookie named after the slot.
 */
export interface AuthTokens {
  accessToken: string;
  expiresIn: number;
  tokenType?: string;
  /** The account's position in this browser, 0 to 9; it appears in app addresses (`/u/<slot>/`). */
  slot: number;
  /** Names the account in this browser only. A slot that answers with another handle now holds another account. */
  handle: string;
}

/** `POST /auth/refresh`. The handle is `null` for a session made before handles existed. */
export interface RefreshedTokens extends Omit<AuthTokens, 'handle'> {
  handle: string | null;
}

/**
 * One account this browser has used and not removed, as `GET /auth/accounts` lists them (sorted by slot).
 * Written by hand: the generated schema types the nullable strings as objects.
 */
export interface ClientAccount {
  handle: string;
  slot: number;
  displayName: string | null;
  initials: string | null;
  avatarUrl: string | null;
  /** The full address: this list answers only to this browser's own secret cookie. */
  email: string;
  kind: 'personal' | 'business';
  organisation: string | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'GUEST' | null;
  signedIn: boolean;
}

export interface MfaRequired {
  mfaRequired: true;
  challengeToken: string;
  /** The second steps set up, so the screen offers only what works: `sms` for a ready 2-Step phone. */
  methods?: SecondStep[];
  /** Whether any backup codes are left. */
  backupCodes?: boolean;
}

/**
 * No session yet: the account's phone has to be checked by text first (an administrator whose phone is still
 * unverified, at sign-up and at every sign-in until it is). The challenge goes to `/auth/phone-challenge/*`.
 */
export interface PhoneRequired {
  phoneRequired: true;
  challengeToken: string;
}

export type LoginResult = AuthTokens | MfaRequired | PhoneRequired;

/** What the backend returns when the outcome is only that the request was accepted. */
export interface Acknowledgement {
  message: string;
}

export interface ProfilePhoto {
  url: string | null;
  urls: { thumbnail: string | null; medium: string | null; original: string | null } | null;
}

export interface Profile {
  id: string;
  globalId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  displayName: string | null;
  photo: ProfilePhoto | null;
  status?: string;
  locale?: string | null;
  timezone?: string | null;
  /** `personal` for a personal account; `business` for a workspace founder; `managed` for an account an organisation made. */
  accountType: 'personal' | 'business' | 'managed';
}

/** `GET /auth/contexts`: the personal and organisation contexts the session can act in. Hand-written: the generated schema types the nullable strings as objects. */
export interface AuthContext {
  type: 'personal' | 'tenant';
  tenantId: string | null;
  displayName: string | null;
  logoUrl: string | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'GUEST' | null;
  isCurrent: boolean;
}

/**
 * `GET /admin/tenants/me`: the signed-in workspace, as the backend's lean document (`Tenant` schema). Only what the
 * interface reads is typed.
 */
export interface Workspace {
  _id: string;
  slug: string;
  displayName: string;
  status: 'pending_setup' | 'active' | 'suspended' | 'cancelled' | (string & {});
  primaryDomainId: string | null;
  logoUrl?: string | null;
  settings: WorkspaceSettings;
  billing: BillingSummary;
}

/**
 * What a workspace's administrators set, grouped by area, with the defaults filled in (backend `TenantSettings`).
 * Hand-written: the description declares it as an untyped object.
 */
export interface WorkspaceSettings {
  signIn: {
    mfaRequired: boolean;
    enforceSSO: boolean;
    allowedAuthMethods: string[];
    session: { ttlHours: number };
  };
  passwords: {
    /** Days a temporary password works before it must be replaced; `null` means it never expires. */
    temporary: { ttlDays: number | null };
  };
  members: {
    defaultRole: MemberRole;
    guests: { allowed: boolean };
    emails: { blockPersonal: boolean; allowedDomains: string[] };
  };
}

/** The workspace's plan, trial and seats, as `GET /admin/tenants/me` and `GET /admin/dashboard` carry it. `seats.limit` is `null` when there is none. */
export type BillingSummary = Schemas['TenantBillingResponseDto'];

/** `GET /oauth2/requests/:requestId`: the app an OAuth sign-in is for, named the way the sign-in page says "to continue to …". */
export type OAuthRequest = Schemas['OAuthRequestResponseDto'];

/** `POST /oauth2/requests/:requestId/approve`: where the browser goes next, the app's own address with its code. */
export type OAuthApproval = Schemas['OAuthApproveResponseDto'];

/** `POST /oauth2/requests/:requestId/approve`: the boxes ticked, from the decision's `toGrant`. Basic scopes and earlier grants are kept without them. */
export type OAuthApprovalBody = Schemas['OAuthApproveRequestDto'];

/** `GET /oauth2/requests/:requestId/decision`: for the signed-in account, whether it is blocked, warned, asked, or let straight in. */
export type OAuthDecision = Schemas['OAuthDecisionResponseDto'];

/** One scope a request asks for, with its level and the words the consent screen shows. */
export type OAuthScope = Schemas['OAuthRequestScopeDto'];

/** `GET /me/linked-apps`: an outside app the account let in, by Sign in with Yahel and by product. Our own apps are never listed. */
export type LinkedApp = Schemas['LinkedAppResponseDto'];

/** `GET /me/linked-apps/:clientId`: one linked app, with who makes it and its own pages. */
export type LinkedAppDetail = Schemas['LinkedAppDetailResponseDto'];

/** What `DELETE /me/linked-apps/:clientId` takes away: Sign in with Yahel, access to data, or both. */
export type LinkedAppPart = 'signIn' | 'data' | 'all';

/** `GET /admin/dashboard`: everything Home shows, in one answer. A setup item with `available: false` is not built yet. */
export type AdminDashboard = Schemas['AdminDashboardResponseDto'];

/** `POST /admin/members/address-availability`: per address asked about, whether it is free, up to 3 free ones close to it, and `DOMAIN_NOT_VERIFIED` for a domain that isn't the organisation's verified one. */
export type MemberAddressCheck = Schemas['MemberAddressItemDto'];

/** `POST /admin/members`: one created account, in the order the people were sent; `sentTo` is where its sign-in details went. */
export type CreatedMember = Schemas['CreatedMemberItemDto'];

/**
 * One refused row of `POST /admin/members` (`VALIDATION_ERROR`, in `meta.rows`), from the backend's `createMembers`:
 * `index` is the person's place in the batch; `username` is `ADDRESS_UNAVAILABLE`, `domain` is `DOMAIN_NOT_VERIFIED`, and
 * `sendTo` is `VALIDATION_ERROR` (with no `sendTo` and no personal email on the admin's own account, or an address that can't receive them).
 */
export interface MemberRowProblem {
  index: number;
  field: 'username' | 'domain' | 'sendTo';
  code: string;
  message?: string;
}

export type DomainStatus = 'pending' | 'verified' | 'failed' | 'revoked' | 'reverification_required' | 'suspended' | 'released';

/**
 * One of a workspace's domains, as `GET /admin/domains` lists it (the `VerifiedDomain` schema).
 * While the domain is `pending` or `reverification_required`, the list also carries the TXT record's value as
 * `verificationToken`; other rows omit it. A CNAME's alias and target are listed.
 */
export interface WorkspaceDomain {
  _id: string;
  domain: string;
  method: 'TXT' | 'CNAME';
  status: DomainStatus;
  isPrimary: boolean;
  /** Whether the domain's MX records point at Yahel's mail. */
  mxConfigured?: boolean;
  verifyHost?: string | null;
  verifyTarget?: string | null;
  verificationToken?: string | null;
  verifiedAt?: string | null;
  lastCheckedAt?: string | null;
}

export type MemberRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'GUEST';
export type MemberStatus = 'active' | 'invited' | 'suspended' | 'removed';

/** A second step after the password, as the backend names it: an authenticator app, a passkey or a 2-Step phone (`sms`). */
export type SecondStep = 'totp' | 'passkey' | 'sms';
export type TwoStepMethod = SecondStep;

/** The person behind a membership, copied onto it so the list can be searched and sorted. `null` until the backend has filled it. */
export interface MemberPerson {
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  photoUrl: string | null;
  /** `guest`: an account the organisation owns for a guest (from the guest accounts plan). */
  accountType: 'personal' | 'business' | 'managed' | 'guest' | null;
}

/** The unit a member is in. */
export interface MemberUnit {
  _id: string;
  name: string;
  path: string;
}

/** 2-step verification as it stands now. `methods` is `null` for an account the organisation does not own; `required` comes from the member's unit or the workspace. */
export interface MemberTwoStep {
  enrolled: boolean;
  methods: TwoStepMethod[] | null;
  required: boolean;
}

/** Someone a response names who may have left: a removed member keeps their name until purged; a purged one reads `null` for both. */
export interface MemberRef {
  memberId: string;
  isFormerMember: boolean;
  displayName: string | null;
  email: string | null;
}

export interface MemberProfileAddress {
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  /** ISO 3166-1 alpha-2. */
  country: string | null;
}

/** Google's "User information": contact details and employee information. It belongs to this workspace's membership. The home email is a contact only. */
export interface MemberProfile {
  contact: {
    email: string | null;
    phone: string | null;
    address: MemberProfileAddress;
  };
  employee: {
    employeeId: string | null;
    jobTitle: string | null;
    /** "Type of employee", free text. */
    type: string | null;
    manager: MemberRef | null;
    department: string | null;
    costCenter: string | null;
    location: { buildingId: string | null; floorName: string | null; floorSection: string | null };
  };
}

/** The password state `GET …/members/{memberId}` adds for one person. */
export interface MemberSecurity {
  requirePasswordChange: boolean;
  passwordChangedAt: string | null;
}

/** A person's recovery details, in full, as an administrator reads and sets them. Hand-written: the description types the nullable strings as objects. */
export interface MemberRecovery {
  email: string | null;
  phone: string | null;
  /** Whether the person has confirmed the phone by text. One an administrator sets starts unconfirmed. */
  phoneVerified: boolean;
}

/** `GET …/members/{memberId}/security`: a person's Security tab, for accounts the workspace owns. */
export type MemberSecurityOverview = Omit<Schemas['MemberSecurityResponseDto'], 'recovery'> & { recovery: MemberRecovery };

/** One of a person's passkeys or security keys, as `GET …/members/{memberId}/passkeys` lists them (backend `MemberPasskeyResponseDto`, not referenced by the description). */
export interface MemberPasskey {
  /** The passkey's own id, which `DELETE …/passkeys/{passkeyId}` takes. */
  _id: string;
  deviceName: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

/** A device a person has signed in from, as `GET …/members/{memberId}/devices` lists them (backend `MemberDeviceResponseDto`, not referenced by the description). */
export interface MemberDevice {
  _id: string;
  name: string | null;
  os: string | null;
  lastSeenAt: string | null;
  location: { city: string | null; country: string | null } | null;
  /** Whether the device still holds a live session. */
  signedIn: boolean;
}

/**
 * The body of `PATCH …/members/{memberId}/recovery`. A key left out is unchanged; `null` removes it; at least one is sent.
 * Hand-written: the description types the nullable strings as objects.
 */
export interface UpdateMemberRecoveryBody {
  email?: string | null;
  /** An international number, or a national one read against `phoneCountryCode` (else the workspace's country). Stored unconfirmed. */
  phone?: string | null;
  phoneCountryCode?: string;
}

/** `POST …/members/{memberId}/backup-codes`: shown once; they replace every earlier code. */
export type BackupCodes = Schemas['MemberBackupCodesResponseDto'];

/**
 * One membership of a workspace, as `GET /admin/members` lists it and `PATCH …/members/{memberId}` answers
 * (backend `shapeMembers`): the membership with the person, their unit, live 2-step state and profile.
 */
export interface WorkspaceMember {
  _id: string;
  globalIdentityId: string;
  tenantId: string;
  role: MemberRole;
  type: 'internal' | 'guest';
  status: MemberStatus;
  ouPath?: string | null;
  ou: MemberUnit | null;
  person: MemberPerson | null;
  profile: MemberProfile;
  twoStep: MemberTwoStep;
  lastSignInAt: string | null;
  /** Where the sign-in details of a created account went. */
  inviteSentTo: string | null;
  /** A guest's guest ID, which is also their `person.email`; `null` for a guest from before guest IDs. Guest rows only. */
  guestAddress?: string | null;
  /** A guest's real email, where their invitation, password resets and sign-in codes go, worked out from the guest ID. Guest rows only. */
  realEmail?: string | null;
  /** Where a guest was invited from. Guest rows only. */
  inviteSource?: GuestInviteSource | null;
  inviteExpiresAt?: string | null;
  /** Who invited them: a guest's row names them (`MemberRef`, or `null` when unknown); any other row carries the id. */
  invitedBy?: string | MemberRef | null;
  joinedAt?: string | null;
  suspendedAt?: string | null;
  /** Recently deleted rows only: when they were deleted, and until when they can be restored (`null` when they can't). */
  removedAt?: string | null;
  restorableUntil?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** `GET …/members/{memberId}`: one member, with their password state. */
export interface WorkspaceMemberDetails extends WorkspaceMember {
  security: MemberSecurity;
}

/** The stored membership, as suspend, reactivate and a unit move answer: no unit, live 2-step state or resolved manager. */
export type MembershipRecord = Pick<WorkspaceMember, '_id' | 'globalIdentityId' | 'tenantId' | 'role' | 'type' | 'status' | 'ouPath' | 'inviteExpiresAt' | 'invitedBy' | 'joinedAt' | 'suspendedAt' | 'createdAt' | 'updatedAt'> & {
  person?: MemberPerson | null;
  lastSignInAt?: string | null;
  inviteSentTo?: string | null;
};

/**
 * The body of `PATCH …/members/{memberId}`. Only what is sent changes; `null` clears a field. The name changes only for
 * an account the workspace owns. Hand-written: the description types the nullable strings as objects.
 */
export interface UpdateMemberBody {
  firstName?: string;
  lastName?: string | null;
  role?: 'ADMIN' | 'MEMBER' | 'GUEST';
  profile?: {
    contact?: {
      email?: string | null;
      phone?: string | null;
      /** The country of a national phone number; not stored. */
      phoneCountryCode?: string;
      address?: Partial<MemberProfileAddress> | null;
    } | null;
    employee?: {
      employeeId?: string | null;
      jobTitle?: string | null;
      type?: string | null;
      /** The sign-in address of an active or suspended member of this workspace, other than this person. */
      managerEmail?: string | null;
      department?: string | null;
      costCenter?: string | null;
      location?: Partial<MemberProfile['employee']['location']> | null;
    } | null;
  };
}

export type MemberSortKey = 'name' | 'createdAt' | 'lastSignInAt';

/** What `GET /admin/members` can be asked for. Every filter runs on the server; without `status`, removed people are left out. */
export interface MemberListQuery extends ListQuery {
  /** A prefix of the name or the address. */
  search?: string;
  ouIds?: readonly string[];
  /** Whether `ouIds` counts the units inside them; the server's default is yes. */
  includeSubUnits?: boolean;
  status?: MemberStatus;
  role?: MemberRole;
  type?: 'internal' | 'guest';
  isTwoStepEnrolled?: boolean;
  sort?: MemberSortKey;
  /** Whole days, ISO 8601 (`2026-12-01`); the server uses a range only when both ends are sent. */
  createdFrom?: string;
  createdTo?: string;
  lastSignInFrom?: string;
  lastSignInTo?: string;
}

// --- guests ---
// Hand-written from the backend's guest accounts (`TenantsService.inviteGuests`, `shapeMembers`) until `pnpm api:sync`
// brings the invite and export routes into the committed description.

/** A guest's status: the invitation is pending, accepted, or their access is suspended. */
export type GuestStatus = 'invited' | 'active' | 'suspended';

/**
 * A guest as `GET /admin/members?type=guest` lists them: a member of type guest, owned by the organisation, with the
 * guest ID they sign in with and their real email. Until they set a name, their name is their real email.
 */
export interface GuestMember extends Omit<WorkspaceMember, 'invitedBy' | 'guestAddress' | 'realEmail' | 'inviteSource'> {
  type: 'guest';
  /** The guest ID: the address they sign in with, built from their real email and the organisation's primary domain. `null` for a guest from before guest IDs. */
  guestAddress: string | null;
  /** Their real email, where the invitation, password resets and sign-in codes go; `null` only when the account has no address. */
  realEmail: string | null;
  /** Who invited them, as a former member is named (`MemberRef`); `null` for a guest from before this was kept. */
  invitedBy: MemberRef | null;
  /** Where they were invited from; `null` when not known. */
  inviteSource: GuestInviteSource | null;
}

/** Where a guest was invited from: the product that asked (the backend's `NotificationProduct`); `platform` is the Admin console. */
export type GuestInviteSource = 'platform' | 'drive' | 'chat' | 'calendar' | 'mail' | 'meet';

/** What the Guests page asks the members list and its export for; the client adds `type=guest`. */
export interface GuestListQuery extends ListQuery {
  /** Part of the name or the guest ID; a term with an `@` also finds a guest by their real email. */
  search?: string;
  status?: GuestStatus;
  createdFrom?: string;
  createdTo?: string;
  lastSignInFrom?: string;
  lastSignInTo?: string;
  sort?: MemberSortKey;
}

/** One person to invite; without a name, the account is named after the email until they set one. */
export interface GuestInvite {
  email: string;
  firstName?: string;
  lastName?: string;
}

/**
 * Why an email can't be a guest: an address on the organisation's own domains, or on a domain another organisation has
 * verified (which one isn't said), invitations off, the free allowance used, or already a member.
 */
export type GuestRefusal = 'own_domain' | 'other_organisation' | 'guests_disabled' | 'limit_reached' | 'is_member';

/** The most characters an invitation's note may have. */
export const GUEST_NOTE_LIMIT = 500;

/** What happened to one email of an invitation. */
export type GuestInviteResult =
  /** A guest account was made and invited, or they were already a guest and the invitation went again. */
  | { email: string; result: 'guest'; status: 'invited' | 'already_guest'; memberId: string; identityId: string; guestAddress: string | null }
  /** Nothing is made: they are an external user wherever they are shared with. The answer says nothing more about them. */
  | { email: string; result: 'external' }
  | { email: string; result: 'refused'; reason: GuestRefusal };

/** `POST /admin/members/guests/invite`: one result for each email, lowercased and each once, in the order sent. */
export interface GuestsInvited {
  items: GuestInviteResult[];
}
// --- end guests ---

/** Paging every list endpoint takes. `page` mode (the default) counts; `cursor` mode only says whether there is more. */
export interface ListQuery {
  order?: 'ASC' | 'DESC';
  paginationMode?: 'page' | 'cursor';
  page?: number;
  limit?: number;
  cursor?: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  /** Everything that matches, on every page. */
  total: number;
  totalPages: number;
  nextPage: number | null;
  previousPage: number | null;
}

export interface CursorMeta {
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

export interface CursorPage<T> {
  items: T[];
  meta: CursorMeta;
}

/** A list answer, by the mode it was asked in. */
export type ListOf<T, Query extends ListQuery> = Query extends { paginationMode: 'cursor' } ? CursorPage<T> : Page<T>;

/** What a bulk action answers: the ids that went through, and each refused one with the backend's code. */
export interface BulkResult {
  succeeded: string[];
  failed: { memberId: string; code: string }[];
}

/** `POST …/members/{memberId}/password-reset`. `password` and `resetId` come back only for a generated password, which is shown once. */
export interface PasswordReset {
  resetId: string | null;
  password?: string;
  requireChangeAtNextSignIn: boolean;
  /** Present when the person was signed out everywhere. */
  revokedSessions?: number;
}

/** `POST …/members/{memberId}/sign-out`. */
export interface SignedOut {
  revokedSessions: number;
}

export type MemberAlias = Schemas['MemberAliasResponseDto'];

/**
 * One organisational unit, as the admin unit routes answer it (`AdminOuResponseDto`). `memberCount` is the people directly
 * in it; `memberCountTotal`, on list items only, adds every unit below it. A name is at most 60 characters and a
 * description at most 150. The description declares `parentId`, `description` and `createdBy` as objects; the backend
 * sends the ids as strings and the description as text.
 */
export interface WorkspaceUnit extends Omit<Schemas['AdminOuResponseDto'], 'parentId' | 'description' | 'createdBy'> {
  parentId: string | null;
  description?: string | null;
  createdBy?: string | null;
}

type GroupSchema = Schemas['GroupResponseDto'];
export type GroupLabel = GroupSchema['labels'][number];
/** Worked out by the server from the access matrix; `custom` when it matches no preset. */
export type GroupAccessType = GroupSchema['accessType'];
export type GroupJoinPolicy = GroupSchema['joinPolicy'];
export type GroupAccessPermission = 'contactOwners' | 'viewConversations' | 'post' | 'viewMembers' | 'manageMembers';
export type GroupAccessAudience = 'owners' | 'managers' | 'members' | 'entireOrg' | 'external';

/**
 * Who may do what in a group: each permission, then each audience, ticked or not (backend `AccessMatrix`).
 * Hand-written: the description types the matrix as an empty object. The server always ticks `owners`.
 */
export type GroupAccessMatrix = Record<GroupAccessPermission, Record<GroupAccessAudience, boolean>>;

/**
 * One of a workspace's groups, as the admin group routes answer it. `memberCount` counts people, outside addresses and
 * nested groups (a nested group counts as one); `externalCount` is guests plus outside addresses.
 */
export type WorkspaceGroup = Omit<GroupSchema, 'accessSettings'> & { accessSettings: GroupAccessMatrix };

/**
 * The body of `POST /admin/groups`: the group, its first owners (membership ids; a guest is saved as manager, and the
 * creator is not added) and its access settings, all written in one transaction. Without `accessSettings` the group gets
 * the Public preset. Hand-written matrix: the description types it as an empty object.
 */
export type CreateGroupBody = Omit<Schemas['CreateGroupDto'], 'accessSettings'> & { accessSettings?: GroupAccessMatrix };

/** The body of `PATCH …/groups/{groupId}/access-settings`: the whole matrix, the join policy and the outside-member toggles. */
export type UpdateGroupAccessBody = Omit<Schemas['UpdateAccessSettingsDto'], 'accessSettings'> & { accessSettings: GroupAccessMatrix };

/** What `GET /admin/groups` can be asked for. */
export interface GroupListQuery extends ListQuery {
  /** Part of the name or of the address before the @. */
  search?: string;
  labels?: readonly GroupLabel[];
  accessType?: GroupAccessType;
  /** Only groups with guests or outside addresses (`true`), or only groups with none (`false`). */
  hasExternal?: boolean;
}

type GroupMemberSchema = Schemas['GroupMemberResponseDto'];
export type GroupRole = GroupMemberSchema['role'];
/** How a member gets the group's email: every message, a digest, or none. */
export type GroupDelivery = GroupMemberSchema['delivery'];
/** A person (`user`), an outside address (`external`) or a nested group (`group`). */
export type GroupMemberKind = GroupMemberSchema['kind'];
/** `direct` is the group's own members; `all` adds everyone in nested groups (Inspect groups). */
export type GroupMembershipScope = NonNullable<NonNullable<operations['AdminGroupsController_findAllMembers']['parameters']['query']>['scope']>;

/** The nested group a membership comes through. Hand-written: the description types the nullable name as an object. */
export interface GroupVia {
  _id: string;
  name: string | null;
}

/** How someone is in a group: as one of its own members, or through a nested group. */
export type GroupMembershipPath = 'direct' | { via: GroupVia };

/**
 * One member of a group, as the members routes list it. `subject` (`user:<id>`, `external:<address>` or `group:<id>#member`)
 * names it to change or remove it; `via` is there only with `scope=all`, `null` for a direct member.
 * Hand-written: the description types the nullable strings as objects.
 */
export interface GroupMember extends Omit<GroupMemberSchema, 'email' | 'memberId' | 'name' | 'via'> {
  email: string | null;
  /** The membership id, for people in this organisation. */
  memberId: string | null;
  name: string | null;
  via?: GroupVia | null;
}

/** The numbers on the members list's filter chips, after the search and before the other filters (backend `countGroupMembers`). */
export interface GroupMemberCounts {
  all: number;
  owners: number;
  managers: number;
  members: number;
  external: number;
  groups: number;
}

/** What `GET …/groups/{groupId}/members` can be asked for. Sorted by name; `order` defaults to `ASC`. */
export interface GroupMemberListQuery extends ListQuery {
  /** Part of the name or the address. */
  search?: string;
  role?: GroupRole;
  kind?: GroupMemberKind;
  /** Only guests and outside addresses (`true`), or only the others (`false`). */
  isExternal?: boolean;
  /** Defaults to `direct`. */
  scope?: GroupMembershipScope;
}

/**
 * A page of a group's members, with the chip counts in `meta.counts` in either paging mode. Hand-written: the backend's
 * `GroupMembersMetaResponseDto` is not referenced by the description.
 */
export type GroupMemberList<Query extends ListQuery> = ListOf<GroupMember, Query> & { meta: { counts: GroupMemberCounts } };

/** A member to add, by address: a person, a group or an outside address. `role` defaults to member, `delivery` to each. */
export type GroupMemberInput = Schemas['GroupMemberInputDto'];

/**
 * Why an address was not added: unknown (`NOT_FOUND`), outside addresses not allowed, a security group taking only people
 * inside the organisation or refusing nesting, or an outside address the server cannot store.
 */
export type GroupMemberSkipReason = Schemas['SkippedGroupMemberResponseDto']['reason'];

/** `POST …/groups/{groupId}/members`: what was added (or, on a dry run, would be), who was there already, and what was refused and why. */
export type GroupMembersAdded = Schemas['AddGroupMembersResponseDto'];

/** `POST …/groups/{groupId}/members/bulk-remove`: the subjects removed, and those that were not members. */
export type GroupMembersRemoved = Schemas['RemoveGroupMembersResponseDto'];

/** The body of `PATCH …/groups/{groupId}/members/{subject}`. A role is for people only; a guest given owner is saved as manager. */
export type UpdateGroupMemberBody = Schemas['UpdateGroupMemberDto'];

/**
 * `GET …/groups/{groupId}/members/{memberId}/membership`: whether a person is in the group and how; `how` and `role` are
 * `null` when not. Hand-written: the description types `how` as an object.
 */
export interface GroupMembershipCheck {
  isMember: boolean;
  how: GroupMembershipPath | null;
  role: GroupRole | null;
}

/** One group a person is in, as `GET /admin/members/{memberId}/groups` lists it. A membership through a nested group is always `member`. Hand-written: the description types `how` as an object. */
export interface PersonGroup extends Omit<Schemas['PersonGroupResponseDto'], 'how'> {
  how: GroupMembershipPath;
}

/** What `GET /admin/members/{memberId}/groups` can be asked for. Sorted by group name; `order` defaults to `ASC`. */
export interface PersonGroupListQuery extends ListQuery {
  /** Part of the group's name or address. */
  search?: string;
  /** Defaults to `direct`. */
  scope?: GroupMembershipScope;
}

/** What the viewer may do in a group, worked out by the server from its access settings and the viewer's role. */
export type GroupPermissions = Schemas['GroupPermissionsResponseDto'];

/** A group as people outside the Admin console see it. */
export type GroupSummary = Schemas['UserGroupRefResponseDto'];

/** `GET /groups/mine`: one of my groups, with my role, how I am in it, and what I can do. Hand-written: the description types `how` as an object. */
export interface MyGroup extends Omit<Schemas['MyGroupResponseDto'], 'how'> {
  how: GroupMembershipPath;
}

/** `GET /groups`: a group I can find (mine, or one open to joining or asking), with what I can do. */
export type FindableGroup = Schemas['FindableGroupResponseDto'];

/** `GET /groups/{groupId}`: one group I belong to or can find. Hand-written: the description types `how` as an object. */
export interface GroupDetail extends Omit<Schemas['UserGroupDetailResponseDto'], 'how'> {
  how: GroupMembershipPath | null;
}

/** What `GET /groups/mine` can be asked for. Sorted by name; `order` defaults to `ASC`. */
export type MyGroupListQuery = PersonGroupListQuery;

/** What `GET /groups` can be asked for. */
export interface FindableGroupListQuery extends ListQuery {
  /** Part of the name or of the address before the @. */
  search?: string;
}

/** A request to join a group, oldest first. `requestId` approves or declines it. Hand-written: the description types the nullable strings as objects. */
export interface GroupJoinRequest {
  requestId: string;
  memberId: string | null;
  name: string | null;
  email: string | null;
  message: string | null;
  requestedAt: string | null;
}

/** What joining, or an approved request, makes the person. */
export interface GroupJoined {
  role: GroupRole;
}

/** `POST …/join-requests`: accepted, whether or not the person had asked already. */
export interface GroupJoinRequested {
  requested: true;
}

/** `GET /admin/groups/email-availability`: the address before the @, and a verified domain of the workspace. */
export type GroupEmailQuery = NonNullable<paths['/api/v1/admin/groups/email-availability']['get']['parameters']['query']>;

/**
 * One target audience. `memberCount` counts people plus groups (a group counts as one), and for the default audience its
 * active and invited internal members; `usedIn` is the apps whose sharing settings offer it.
 */
export type TargetAudience = Schemas['TargetAudienceResponseDto'];

/** An app whose sharing settings can offer a target audience ("Used in"). */
export type TargetAudienceApp = TargetAudience['usedIn'][number];

/** What `GET /admin/target-audiences` can be asked for. */
export interface TargetAudienceListQuery extends ListQuery {
  /** Part of the name. */
  search?: string;
  /** Only the default audience, or only the others. */
  isDefault?: boolean;
}

/** What `GET …/target-audiences/{audienceId}/members` can be asked for. */
export interface AudienceMemberListQuery extends ListQuery {
  /** Part of the name or the address. */
  search?: string;
}

/**
 * One member of a target audience: a person or a whole group, listed alike (backend `findAllMembers`).
 * Hand-written: the description declares no response body for this route.
 */
export interface AudienceMember {
  _id: string;
  kind: 'user' | 'group';
  name: string;
  email: string;
  photoUrl: string | null;
}

/** An address added to or removed from an audience, with the authorisation subject it stands for (`user:<id>` or `group:<id>#member`). */
export interface AudienceSubject {
  email: string;
  subject: string;
}

/** `POST …/target-audiences/{audienceId}/members`. Hand-written: the description declares no response body. */
export interface AudienceMembersAdded {
  added: AudienceSubject[];
  /** Addresses that were members already. */
  alreadyMember: string[];
}

/** `POST …/target-audiences/{audienceId}/members/bulk-remove`. Hand-written: the description declares no response body. */
export interface AudienceMembersRemoved {
  removed: AudienceSubject[];
  /** Addresses that were not members. */
  notMember: string[];
}

/** The DNS record that proves a domain is the workspace's (`DomainVerificationInstructions`). `host` is `@` for the domain itself. */
export interface DomainVerificationRecord {
  method: 'TXT' | 'CNAME';
  host: string;
  value: string;
  ttlSeconds: number;
}

/** `POST /admin/domains`: the new domain and, once only, the record to publish. */
export interface AddedDomain {
  domain: WorkspaceDomain;
  verificationToken: string;
  instructions: DomainVerificationRecord;
}

/** `POST …/domains/{domainId}/verify` when the record is found. A record not found is a failure (`DOMAIN_NOT_VERIFIED`, or `SERVICE_UNAVAILABLE` while DNS cannot be read). */
export interface DomainVerified {
  domain: WorkspaceDomain;
  verified: true;
  becamePrimary: boolean;
  tenantActivated: boolean;
}

interface CredentialDescriptorJSON {
  id: string;
  type: 'public-key';
  transports?: string[];
}

/** WebAuthn request options as the backend's `@simplewebauthn/server` makes them. Binary values are base64url text. */
export interface WebAuthnRequestOptions {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: CredentialDescriptorJSON[];
  userVerification?: 'required' | 'preferred' | 'discouraged';
}

/** WebAuthn creation options as the backend's `@simplewebauthn/server` makes them. Binary values are base64url text. */
export interface WebAuthnCreationOptions {
  challenge: string;
  rp: { name: string; id?: string };
  user: { id: string; name: string; displayName: string };
  pubKeyCredParams: { alg: number; type: 'public-key' }[];
  timeout?: number;
  excludeCredentials?: CredentialDescriptorJSON[];
}

/** What a passkey `begin` answers: the options for the device, and the opaque token that names the challenge to `finish`. It lives 60 seconds. */
export interface PasskeyChallenge<Options> {
  options: Options;
  challengeToken: string;
}

/** A passkey sign-in, as the backend verifies it (`AuthenticationResponseJSON`): `id` and `rawId` are the same base64url text. */
export interface AuthenticationResponseJSON {
  id: string;
  rawId: string;
  type: 'public-key';
  response: { clientDataJSON: string; authenticatorData: string; signature: string; userHandle?: string };
  clientExtensionResults: Record<string, never>;
}

/** A new passkey, as the backend verifies it (`RegistrationResponseJSON`). */
export interface RegistrationResponseJSON {
  id: string;
  rawId: string;
  type: 'public-key';
  response: { clientDataJSON: string; attestationObject: string; transports?: string[] };
  /** Where the passkey lives; the backend's `kind` follows it first (`passkeyKindOf`). */
  authenticatorAttachment?: 'platform' | 'cross-platform';
  clientExtensionResults: Record<string, never>;
}

export interface PasskeyFinishBody<Response> {
  challengeToken: string;
  response: Response;
  /** How the passkey is labelled in the account's list. */
  deviceName?: string;
}

/** `POST /auth/passkey/authenticate/finish`: a session, or a phone check first, as a password sign-in can. */
export type PasskeySignInResult = AuthTokens | PhoneRequired;

/** `POST /auth/passkey/register/finish`. */
export interface PasskeyRegistered {
  credentialId: string;
  aaguid: string | null;
  deviceName: string | null;
}

export const isMfaRequired = (result: LoginResult): result is MfaRequired => 'mfaRequired' in result && result.mfaRequired === true;

export const isPhoneRequired = (result: object): result is PhoneRequired => 'phoneRequired' in result && (result as PhoneRequired).phoneRequired === true;

/**
 * What `POST /auth/register-business` answers: no session, but a phone challenge. The administrator's address is
 * taken as verified and no email is sent; the session comes once a texted code is checked. It also carries the DNS
 * instructions for proving the domain, which nothing reads yet and so is not typed here.
 */
export interface BusinessRegistration extends PhoneRequired {
  tenant: { id: string; slug: string; displayName: string; status: string };
  domain: { domain: string; status: string };
}

/** The body `POST /auth/register-business` takes: no date of birth is needed for a business, and `contactEmail` is a mailbox the person can open today. */
export type RegisterBusinessBody = Omit<Schemas['RegisterBusinessDto'], 'deviceName'>;

/** `POST /auth/phone-challenge/send`: the number to text the challenge's code to, international or national with `countryCode`. */
export type PhoneChallengeSendBody = Schemas['PhoneChallengeSendDto'];

/** `POST /auth/phone-challenge/verify`: the texted code (six letters or digits, case-sensitive). A right one issues the session. */
export type PhoneChallengeVerifyBody = Omit<Schemas['PhoneChallengeVerifyDto'], 'deviceName'>;

/** What `POST /auth/phone-challenge/send` answers: when another code can be asked for, and how many are left. */
export type PhoneChallengeSent = Schemas['PhoneChallengeSentResponseDto'];

/** A country as the backend lists it. `phonecode` is digits ("234"), or for some territories the calling code with an area code ("+1-876"). */
export type Country = Omit<Schemas['CountryResponseDto'], 'timezones'> & { timezones: { zoneName: string }[] };
export type CountryState = Schemas['StateResponseDto'];
export type City = Schemas['CityResponseDto'];

// --- Buildings ---
// Generated from the API description since the backend shipped buildings. The description declares the nullable text
// fields (`description`, `timeZone`, a location's `state`, `street`, `area`, `postalCode`, the tree's `city` and
// `state`) as objects; the backend sends text or `null`, so those few are typed here.

/** Where a building's entrance is. */
export type BuildingPin = Schemas['BuildingPinResponseDto'];

/** A building's location, with the country's and state's names resolved by the server. `state` is the ISO subdivision code (`RI`), `null` for a country without states. */
export interface BuildingLocation extends Omit<Schemas['BuildingLocationResponseDto'], 'state' | 'stateName' | 'street' | 'area' | 'postalCode' | 'pin'> {
  state: string | null;
  stateName: string | null;
  street: string | null;
  area: string | null;
  postalCode: string | null;
  pin: BuildingPin | null;
}

/** One floor of a building. Resources point at the floor's `_id`, so renaming a floor never moves them. */
export type BuildingFloor = Schemas['BuildingFloorResponseDto'];

/**
 * One building (`AdminBuildingResponseDto`). `location` is `null` on a building without an address, which the "no
 * address yet" banner is for; `code` is the building ID used in booking addresses (up to 12 capital letters, digits and
 * hyphens, `PHC-01`); `timeZone` is an IANA zone, one of the country's; floors are lowest first. The backend doesn't
 * send `timeZoneLabel` (the plan named it), so the app names the zone itself; it is read only if it ever arrives.
 */
export interface Building extends Omit<Schemas['AdminBuildingResponseDto'], 'description' | 'location' | 'timeZone'> {
  description: string | null;
  location: BuildingLocation | null;
  timeZone: string | null;
  timeZoneLabel?: string | null;
}

/** A building's location as it is sent: the country's ISO code, the state's subdivision code (required where the country has states). */
export type BuildingLocationInput = Schemas['BuildingLocationDto'];

/** A floor as it is sent: an existing floor keeps its `_id`; one without is new. */
export type BuildingFloorInput = Schemas['BuildingFloorDto'];

/** `POST /admin/buildings`. Without `code` the server makes one from the name; `timeZone` is always sent, one of the country's zones. */
export type CreateBuildingBody = Schemas['CreateBuildingDto'];

/** `PATCH /admin/buildings/{buildingId}`: only what is sent changes; `floors` replaces the list (floors sent with their `_id` are kept), and an empty `description` clears it. */
export type UpdateBuildingBody = Schemas['UpdateBuildingDto'];

/** What `GET /admin/buildings` can be asked for; lists are sent comma-separated. `states` are country-state pairs (`NG-LA`). */
export interface BuildingListQuery extends ListQuery {
  /** Part of the name, building ID, city, state or country. */
  search?: string;
  countries?: readonly string[];
  states?: readonly string[];
  hasAddress?: boolean;
  sort?: 'name' | 'createdAt';
}

/** A page of buildings, with how many in the whole organisation have no address in `meta`. */
export type BuildingList<Query extends ListQuery> = ListOf<Building, Query> & { meta: { missingAddressCount: number } };

/** A building in the picker's tree. */
export interface BuildingTreeBuilding extends Omit<Schemas['BuildingTreeBuildingResponseDto'], 'city'> {
  city: string | null;
}

export interface BuildingTreeState extends Omit<Schemas['BuildingTreeStateResponseDto'], 'state' | 'stateName' | 'buildings'> {
  /** `null` for a country without states. */
  state: string | null;
  stateName: string | null;
  buildings: BuildingTreeBuilding[];
}

export interface BuildingTreeCountry extends Omit<Schemas['BuildingTreeCountryResponseDto'], 'states'> {
  states: BuildingTreeState[];
}

/** `GET /admin/buildings/locations`: every building by country and state, most buildings first, with the counts the picker shows. */
export interface BuildingLocations extends Omit<Schemas['BuildingLocationTreeResponseDto'], 'countries' | 'withoutAddress'> {
  countries: BuildingTreeCountry[];
  withoutAddress: BuildingTreeBuilding[];
}

// --- Resources ---
// Generated from the API description since the backend shipped resources, features, room settings and the uploads
// (backend PR #143-#149). Hand-written only where the description is looser than the backend: `ResourceDetails` keeps
// the Calendar figures the backend doesn't send yet, and the upload report names its reason codes.

/** A meeting space (room, booth, desk) or something people borrow. */
export type ResourceCategory = Schemas['AdminResourceResponseDto']['category'];
export type ResourceFeatureType = Schemas['AdminResourceFeatureResponseDto']['type'];
export type BookingMaxDuration = NonNullable<Schemas['ResourceBookingResponseDto']['maxDuration']>;
export type BookingHorizon = Schemas['RoomBookingLimitsResponseDto']['horizon'];
export type NewResourceAccess = Schemas['RoomSettingsResponseDto']['newResourceAccess'];

/** One feature of the organisation's catalogue. `usedBy` counts the resources that have it. */
export type ResourceFeature = Schemas['AdminResourceFeatureResponseDto'];
export type ResourceFeatureRef = Schemas['ResourceFeatureRefResponseDto'];

/** What `GET /admin/resource-features` can be asked for. */
export interface ResourceFeatureListQuery extends ListQuery {
  search?: string;
  type?: ResourceFeatureType;
  sort?: 'name' | 'createdAt';
}

/** A resource's building as the server resolves it; `name` and `code` are `null` if the building has gone. */
export interface ResourceBuildingRef extends Omit<Schemas['ResourceBuildingRefResponseDto'], 'location'> {
  location: BuildingLocation | null;
}

/** Where a resource is. Equipment may have no building and no floor; a meeting space always has both. */
export interface ResourcePlace extends Omit<Schemas['ResourceLocationResponseDto'], 'building'> {
  building: ResourceBuildingRef | null;
}

/**
 * Who may book a resource, as the server answers: everyone in the organisation, a group (named), one outside person's
 * address, or everyone at an outside domain. The organisation and groups never come together.
 */
export type ResourceBooker = Schemas['ResourceBookerResponseDto'];
/** A booker as it is sent: a group by its id. */
export type ResourceBookerInput = Schemas['BookerInputDto'];

/** Who can book a resource, and its own longest booking (`null` is the organisation's). */
export type ResourceBooking = Schemas['ResourceBookingResponseDto'];

/**
 * One resource. `calendarName` and `email` are the server's: the name is rebuilt from the building, floor, section, name
 * and capacity; the booking address never changes once made.
 */
export interface Resource extends Omit<Schemas['AdminResourceResponseDto'], 'location'> {
  location: ResourcePlace;
}

/** `GET /admin/resources/{resourceId}`. Calendar's figures aren't sent until Calendar exists; missing reads as "later". */
export interface ResourceDetails extends Resource {
  upcomingBookings?: number | null;
  usage?: { bookedShare: number } | null;
}

/** `POST /admin/resources`. A meeting space needs a building, a floor and a capacity; equipment needs none of them. */
export type CreateResourceBody = Schemas['CreateResourceDto'];

/**
 * `PATCH /admin/resources/{resourceId}`: only what is sent changes, and `null` clears a place. `booking.bookers` replaces
 * the whole list; a `booking.maxDuration` longer than the organisation's is refused (`VALIDATION_ERROR`).
 */
export type UpdateResourceBody = Schemas['UpdateResourceDto'];

/** What `GET /admin/resources` and its grouped, counted and downloaded forms can be asked for. `states` are country-state pairs (`NG-LA`). */
export interface ResourceListQuery extends ListQuery {
  /** Part of the name, type or a feature. */
  search?: string;
  category?: ResourceCategory;
  buildingIds?: readonly string[];
  countries?: readonly string[];
  states?: readonly string[];
  /** `false`: only resources in no building (the grouped list's Others). */
  hasBuilding?: boolean;
  floorIds?: readonly string[];
  featureIds?: readonly string[];
  sort?: 'name' | 'createdAt';
}

/** `GET /admin/resources/by-building`: up to `perBuilding` resources (3 by default) in each building, paged over buildings. */
export interface ResourceGroupQuery extends ResourceListQuery {
  perBuilding?: number;
}

/** One building's slice of the grouped list: how many match there, and the first few. `building` is `null` for Others, which comes last. */
export interface ResourceGroup extends Omit<Schemas['ResourceBuildingGroupResponseDto'], 'building' | 'resources'> {
  building: ResourceBuildingRef | null;
  resources: Resource[];
}

/** `GET /admin/resources/counts`: the chips' numbers, each counted without its own filter. `byFloor` is `null` unless one building is chosen. */
export type ResourceCounts = Schemas['ResourceCountsResponseDto'];

/** Why the server skipped a row of an upload. Any upload can say the first three. */
export type ImportSkipReason =
  | 'duplicate_in_file'
  | 'missing_field'
  | 'invalid_value'
  | 'name_taken'
  | 'unknown_country'
  | 'unknown_state'
  | 'state_required'
  | 'time_zone_required'
  | 'invalid_time_zone'
  | 'invalid_coordinates'
  | 'unknown_resource'
  | 'unknown_building'
  | 'unknown_floor'
  | 'unknown_feature'
  | 'location_required'
  | 'capacity_required';

/** What an upload would do (a dry run) or did to one row. `row` counts from 1 under the heading; `key` names the row. */
export type ImportReportRow = Schemas['BulkRowResultDto'];

/** `POST …/import`: every row's outcome, with how many were created, updated, left as they were and skipped. */
export type ImportReport = Schemas['BulkImportResultDto'];

/** A downloaded file: its contents, and the name the server gave it when the browser may read it. */
export interface DownloadedFile {
  blob: Blob;
  filename: string | null;
}

/** A room that never releases, named. */
export type NeverReleaseRoom = Schemas['NeverReleaseRoomResponseDto'];

/** The organisation's room settings: stored now, enforced by Calendar once it exists. */
export type RoomSettings = Schemas['RoomSettingsResponseDto'];

/** `PATCH /admin/room-settings`: each part sent replaces that part whole; `release.neverRelease` is sent as ids. */
export type UpdateRoomSettingsBody = Schemas['UpdateRoomSettingsDto'];

/** `GET /v1/reference/platform-config`: Yahel's own mail domains. Resources' booking addresses are at `resourceEmailDomain`. */
export type PlatformConfig = Schemas['PlatformConfigResponseDto'];
// --- end buildings and resources ---

// --- directory settings ---
// Generated from the backend's description (backend PR #152). The description types each setting's value as an
// object, so the values are named here from the backend's value DTOs (`directory-setting-values.dto.ts`), and the
// fields it types loosely (a trace step's `priority`, a member's `displayName` and `email`) are re-declared.

/** The three settings set by unit (and two by group) in the URL: `/v1/admin/directory-settings/{setting}/…`. Sharing is the organisation's only. */
export type DirectorySettingKey = paths['/api/v1/admin/directory-settings/{setting}/units']['get']['parameters']['path']['setting'];

/** `directory.profile_editing`: which fields people can change themselves, as `GET /v1/me/profile-editing` names them. */
export type ProfileEditingValue = Schemas['ProfileEditingFieldsDto'];

/** The ten things people may change on their own profile. */
export type ProfileField = keyof ProfileEditingValue;

/** `directory.contents`: whether groups and shared contacts show up when people search the directory. */
export interface ContentsValue {
  groups: boolean;
  contacts: boolean;
}

/** `directory.visibility`: who people in a unit can find. `custom` names an existing custom directory; the others store `null`. */
export interface VisibilityValue {
  mode: 'none' | 'all' | 'custom';
  directory: string | null;
}

/** Each setting's value, by its key. Every value is sent whole. */
export interface DirectorySettingValues {
  'profile-editing': ProfileEditingValue;
  visibility: VisibilityValue;
  contents: ContentsValue;
}

/** `directory.sharing`, for the whole organisation. Contact sharing starts off; while it is off nobody can find anyone. */
export type DirectorySharing = Schemas['SharingValueDto'];

/** A unit or group as a setting names it. */
export type PolicyRef = Schemas['NamedRefDto'];

/**
 * Where a value comes from. `organisation`: the top level (`unit` is the root unit); `unit`: a unit's own setting;
 * `group`: a group's; `default`: nothing stored applies.
 */
export type PolicySource = Schemas['DirectorySettingSourceDto'];

/** One unit of `GET …/{setting}/units` (a plain array, top-down): what draws the tree's dot and the card's tags. */
export type PolicyUnitNode = Schemas['DirectoryUnitNodeDto'];

/** `GET`/`PUT`/`DELETE …/{setting}/units/{unitId}`: the unit, whether units sit inside it, and its value. */
export interface PolicyUnitView<Key extends DirectorySettingKey> extends Omit<Schemas['DirectoryUnitViewDto'], 'value'> {
  value: DirectorySettingValues[Key];
}

/** One field that would change: `from` what people there have now, `to` what they would get. */
export interface PolicyFieldChange<Key extends DirectorySettingKey> extends Omit<Schemas['PolicyValueChangeDto'], 'field' | 'from' | 'to'> {
  field: keyof DirectorySettingValues[Key] & string;
  from: unknown;
  to: unknown;
}

/** `GET …/{setting}/units/{unitId}/inherit-preview`: what following the direct parent again would change for people in the unit. */
export interface PolicyInheritPreview<Key extends DirectorySettingKey> extends Omit<Schemas['UnitInheritPreviewDto'], 'value' | 'parentValue' | 'changes'> {
  value: DirectorySettingValues[Key];
  /** What the unit would get. */
  parentValue: DirectorySettingValues[Key];
  /** Only the fields that differ; none when the values are the same. */
  changes: PolicyFieldChange<Key>[];
}

/** A group on a setting's priority list. */
export type PolicyGroupRef = Schemas['PriorityGroupRefDto'];

/** One entry of `GET …/{setting}/groups` (paged, highest priority first). A group added but not saved yet has no setting and no value, and is skipped when working out anyone's setting. */
export interface PolicyGroup<Key extends DirectorySettingKey> extends Omit<Schemas['PriorityGroupDto'], 'value'> {
  value: DirectorySettingValues[Key] | null;
}

export type PolicyGroupListQuery = ListQuery & Pick<NonNullable<paths['/api/v1/admin/directory-settings/{setting}/groups']['get']['parameters']['query']>, 'search'>;

/** `GET …/{setting}/groups/{groupId}/remove-preview`: how many people are in the group (nested groups counted), and per field how many would get something else. */
export interface PolicyRemovePreview<Key extends DirectorySettingKey> extends Omit<Schemas['GroupRemovalPreviewDto'], 'changes'> {
  changes: (PolicyFieldChange<Key> & Pick<Schemas['PolicyValueChangeCountDto'], 'count'>)[];
}

/** One step of "Why this applies": the person's groups with a setting by priority, then their unit up to the organisation. */
export interface PolicyTraceStep extends Omit<Schemas['DirectoryTraceStepDto'], 'priority'> {
  /** A group's place on the list. */
  priority: number | null;
}

/** `GET …/{setting}/users/{memberId}` (the membership id): what one person gets, read only, and why. */
export interface PolicyUserSetting<Key extends DirectorySettingKey> extends Omit<Schemas['DirectoryUserViewDto'], 'member' | 'value' | 'trace'> {
  member: Omit<Schemas['DirectoryUserMemberDto'], 'displayName' | 'email'> & { displayName: string | null; email: string | null };
  value: DirectorySettingValues[Key];
  trace: PolicyTraceStep[];
}

/** Where a setting is set apart from the top level: units by name, and how many groups have a saved setting. */
export type PolicyElsewhere = Schemas['SetDifferentlyInDto'];

/** `GET /v1/admin/directory-settings`: the overview's four rows. */
export interface DirectorySettingsOverview extends Omit<Schemas['DirectorySettingsOverviewDto'], 'profileEditing' | 'visibility' | 'contents'> {
  profileEditing: { value: ProfileEditingValue; setDifferentlyIn: PolicyElsewhere };
  visibility: { value: VisibilityValue; setDifferentlyIn: PolicyElsewhere };
  contents: { value: ContentsValue; setDifferentlyIn: PolicyElsewhere };
}

/** A custom directory's group. A deleted group is left out, so a directory can come back with none. */
export type CustomDirectoryGroup = Schemas['CustomDirectoryGroupDto'];

/** A custom directory: a named list of security groups whose members people in a unit can find. At most 100 per organisation; `usedBy` names the units whose saved Visibility uses it. */
export type CustomDirectory = Schemas['CustomDirectoryResponseDto'];

/** `POST …/custom-directories`: a name of at most 30 characters, new in the organisation (case ignored), and one or more security groups by id. */
export type CustomDirectoryBody = Schemas['CreateCustomDirectoryDto'];

/** `PATCH …/custom-directories/{directoryId}`: a new name, new groups, or both. */
export type UpdateCustomDirectoryBody = Schemas['UpdateCustomDirectoryDto'];

export type CustomDirectoryListQuery = ListQuery & Pick<NonNullable<paths['/api/v1/admin/directory-settings/custom-directories']['get']['parameters']['query']>, 'search'>;
// --- end directory settings ---

// --- security and sign-in (Yahel Account) ---
// Written from the backend's DTOs (`product/security`): the generated schema types nullable strings and dates as objects.

/** A place as the backend resolves it from an address; either part may be unknown. `country` is a two-letter code. */
export interface SecurityPlace {
  city: string | null;
  country: string | null;
}

/** A recovery contact asked for before the current rules and not usable yet. Values are masked. */
export interface PendingRecoveryContact {
  value: string | null;
  requestedAt: string | null;
  usableAt: string | null;
}

/** The ways back into an account, as `/me/recovery` returns them. Values are masked. */
export interface RecoveryMethods {
  recoveryEmail: { configured: boolean; verified?: boolean; value: string | null; lastUpdatedAt: string | null; pending: PendingRecoveryContact | null };
  phone: { configured: boolean; verified: boolean; value: string | null; lastUpdatedAt: string | null; pending: (PendingRecoveryContact & { verified: boolean }) | null };
}

/** A recovery email or phone as the Security page gives it. `active`: usable for recovery now. */
export interface SecurityContact {
  set: boolean;
  active: boolean;
  value: string | null;
  pending: (PendingRecoveryContact & { verified?: boolean }) | null;
  /** The recovery email only: a code sent there was entered. */
  verified?: boolean;
}

/** A phone that gets sign-in codes by text. A new one is ready (`usable`) 24 hours after it is added, from `usableAt`. */
export interface TwoStepPhone {
  id: string;
  /** Masked: `+234 *** *** 0142`. */
  phone: string;
  first: boolean;
  addedAt: string;
  usableAt: string;
  usable: boolean;
}

export type SecurityEventKind =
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

/** What an event added, which "No, secure account" can take back. */
export type SecurityEventRef = 'passkey' | 'totp' | 'twoStepPhone' | 'recoveryPhone' | 'recoveryEmail';

/** One item of "Security activity and alerts from the last 28 days". */
export interface SecurityEvent {
  id: string;
  kind: SecurityEventKind;
  createdAt: string;
  location: SecurityPlace | null;
  deviceName: string | null;
  os: string | null;
  browser: string | null;
  /** It came from the device this request came from: "Yes, it was me" is refused there. */
  fromThisDevice: boolean;
  /** Not opened yet. */
  isNew: boolean;
  state: 'open' | 'recognised' | 'secured';
  ref: { type: SecurityEventRef } | null;
}

/** One event with the device it came from, `null` once that device was signed out. */
export interface SecurityEventDetails extends SecurityEvent {
  device: { clientId: string; name: string | null; os: string | null; firstSeenAt: string | null; lastSeenAt: string | null; location: SecurityPlace | null; signedIn: boolean; recognisedAt: string | null } | null;
}

/** `POST /me/security/events/:id/secure`: the password is next; `kept` names a passwordless account's last way in, left in place. */
export interface SecurityEventSecured {
  next: 'password';
  kept: SecurityEventRef[];
}

export interface SecurityEventListQuery extends ListQuery {
  /** ISO 8601; never past the 28-day window. */
  createdFrom?: string;
  createdTo?: string;
}

export type SecurityRecommendationKind =
  | 'add_recovery_email'
  | 'add_recovery_phone'
  | 'verify_recovery_phone'
  | 'turn_on_two_step'
  | 'add_passkey'
  | 'get_backup_codes'
  | 'check_new_sign_ins'
  | 'review_activity'
  | 'review_linked_apps';

/** One thing the security checkup asks for, in the backend's order. The frontend words it. */
export interface SecurityRecommendation {
  kind: SecurityRecommendationKind;
  /** How many: new sign-ins, events or apps. */
  count?: number;
  /** Backup codes left. */
  left?: number;
}

/** `GET /me/security`: the Security page in one read. */
export interface SecuritySummary {
  password: { set: boolean; changedAt: string | null };
  twoStep: { on: boolean; methods: SecondStep[]; backupCodesLeft: number; onSince: string | null; phones: TwoStepPhone[] };
  passkeys: { count: number };
  backupCodes: BackupCodesSummary;
  recoveryEmail: SecurityContact;
  recoveryPhone: SecurityContact;
  /** Sessions signed in besides this one, outside apps' excluded. */
  otherSessions: number;
  /** The 3 newest events of the last 28 days. */
  recentEvents: SecurityEvent[];
  /** Events not opened yet. */
  newEventsCount: number;
  recommendations: SecurityRecommendation[];
}

export type CheckupStatus = 'ok' | 'needs_attention';

/** `GET /me/security/checkup`: the four sections of the security checkup. */
export interface SecurityCheckup {
  status: CheckupStatus;
  recommendations: SecurityRecommendation[];
  signInAndRecovery: { status: CheckupStatus; recommendations: SecurityRecommendation[] };
  devices: { status: CheckupStatus; toCheckCount: number; items: AccountDevice[] };
  activity: { status: CheckupStatus; toCheckCount: number; items: SecurityEvent[] };
  linkedApps: { status: CheckupStatus; toReviewCount: number; items: LinkedApp[] };
}

/** `GET /me/mfa/backup-codes`. */
export interface BackupCodesSummary {
  left: number;
  createdAt: string | null;
}

/** `POST /me/mfa/totp/confirm` and `/me/mfa/backup-codes/regenerate`: ten one-time codes ("4821 9073"), shown once. */
export interface NewBackupCodes {
  backupCodes: string[];
}

/** `POST /me/mfa/totp/enrol`: the authenticator app's secret, as text and as an `otpauth://` address for a QR code. */
export interface TotpEnrolment {
  secret: string;
  otpAuthUrl: string;
}

/** `POST /me/two-step/on` and `off`. */
export interface TwoStepSwitch {
  on: boolean;
  onSince: string | null;
}

/** Where the passkey lives: this device, another device reached by QR code, or a security key. `null` for one made before kinds. */
export type PasskeyKind = 'platform' | 'hybrid' | 'securityKey';

/** `GET /auth/passkey/list`: one passkey of the signed-in account. */
export interface PasskeyItem {
  credentialId: string;
  /** Its name: given when made, or by Rename (1 to 20 characters). */
  deviceName: string | null;
  aaguid: string | null;
  transports: string[];
  kind: PasskeyKind | null;
  /** The device (`clientId` in `GET /auth/devices`) it was made on. */
  createdFromClientId: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export type DeviceKind = 'computer' | 'phone' | 'tablet';

/** A live session on a device, in our own web or apps; `app` names one of our apps, `null` for a browser. */
export interface DeviceSession {
  sessionId: string;
  current: boolean;
  app: { clientId: string; name: string | null } | null;
  browser: string | null;
  os: string | null;
  location: SecurityPlace | null;
  signedInAt: string;
  lastActiveAt: string | null;
}

/** One device the account signed in from, as `GET /auth/devices` lists it. */
export interface AccountDevice {
  clientId: string;
  deviceName: string | null;
  os: string | null;
  kind: DeviceKind;
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  lastKnownIp: string | null;
  lastKnownLocation: { country?: string; city?: string } | null;
  trusted: boolean;
  trustedUntil: string | null;
  /** The device this request came from. */
  current: boolean;
  recognisedAt: string | null;
  /** Not used in 28 days. */
  inactive: boolean;
  /** An open new sign-in on it; never this device. */
  needsCheck: boolean;
  sessions: DeviceSession[];
  recentEvents: SecurityEvent[];
}

/** `GET /auth/devices?groupBy=kind`: computers, then phones, then tablets; empty kinds left out. */
export interface DeviceGroup {
  kind: DeviceKind;
  sessionCount: number;
  devices: AccountDevice[];
}

/** A Yahel prompt phone. None exist until the Yahel phone app does: the list is always empty. */
export interface PromptPhone {
  id: string;
  name: string;
}

/** A text was sent: where (masked), when another may be asked for and how many are left. */
export interface CodeSent {
  message: string;
  sentTo: string;
  resendInSeconds: number;
  sendsLeft: number;
}

/** How "Confirm it's you" can be answered, in the design's order, only those set up. */
export type ConfirmMethod = 'passkey' | 'prompt' | 'password' | 'totp' | 'sms' | 'backupCode';

/** `GET /me/confirm/challenges/:id`. */
export interface ConfirmChallenge {
  /** Masked: `k***@example.com`. */
  email: string;
  methods: ConfirmMethod[];
  /** Masked number a text goes to, `null` without `sms`. */
  smsTo: string | null;
  /** A passkey of this account was made on this device: the challenge opens on it. */
  passkeyOnThisDevice: boolean;
}

/** A challenge answered: where the shell continues. A path inside the shell, `/u/<slot>/…`. */
export interface ConfirmPassed {
  returnPath: string;
}
// --- end security and sign-in ---
