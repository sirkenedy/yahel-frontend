import { queryOf } from './client';
import type { ApiClient } from './client';
import type { GuestInvite, GuestListQuery, GuestMember, GuestsInvited } from './types';
import type { CustomDirectory, CustomDirectoryBody, CustomDirectoryListQuery, UpdateCustomDirectoryBody, DirectorySettingKey, DirectorySettingValues, DirectorySettingsOverview, DirectorySharing, PolicyGroup, PolicyGroupListQuery, PolicyInheritPreview, PolicyRemovePreview, PolicyUnitNode, PolicyUnitView, PolicyUserSetting } from './types';
import type { Building, BuildingList, BuildingListQuery, BuildingLocations, CreateBuildingBody, CreateResourceBody, DownloadedFile, ImportReport, ListOf, PlatformConfig, Resource, ResourceCounts, ResourceDetails, ResourceFeature, ResourceFeatureListQuery, ResourceFeatureType, ResourceGroup, ResourceGroupQuery, ResourceListQuery, RoomSettings, UpdateBuildingBody, UpdateResourceBody, UpdateRoomSettingsBody } from './types';
import type { AddedDomain, AdminDashboard, BackupCodes, BulkResult, DomainVerified, ListQuery, MemberAlias, MemberDevice, MemberListQuery, MemberPasskey, MemberRecovery, MemberSecurity, MemberSecurityOverview, MembershipRecord, Page, PasswordReset, Schemas, SignedOut, UpdateMemberBody, UpdateMemberRecoveryBody, Workspace, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit, AudienceMember, AudienceMemberListQuery, AudienceMembersAdded, AudienceMembersRemoved, GroupEmailQuery, GroupListQuery, TargetAudience, TargetAudienceListQuery, UpdateGroupAccessBody, WorkspaceGroup, CreateGroupBody, GroupMember, GroupMemberInput, GroupMemberList, GroupMemberListQuery, GroupMembersAdded, GroupMembershipCheck, GroupMembershipScope, GroupMembersRemoved, GroupRole, PersonGroup, PersonGroupListQuery, TargetAudienceApp, UpdateGroupMemberBody } from './types';

/**
 * The organisation administrator's methods (`/api/v1/admin/*`), apart from the base client so that only the Admin app
 * downloads them. They go through the base client's own `request`, so tokens, refresh and headers behave the same.
 */
export function createAdminClient({ request, requestList }: Pick<ApiClient, 'request' | 'requestList'>) {
  type Path = Parameters<ApiClient['request']>[1];
  /**
   * A guest route the backend serves that the committed API description does not have yet. `pnpm api:sync` adds the
   * routes to `paths` once a backend serving them is synced; then this cast goes.
   */
  const planned = (path: PlannedPath) => path as unknown as Path;
  const setting = <Key extends DirectorySettingKey>(key: Key) => ({
    /** Every unit, top-down, with whether it has its own setting and whose it follows: the tree's dots and the card's tags. */
    units: (signal?: AbortSignal) => request<PolicyUnitNode[]>('GET', '/api/v1/admin/directory-settings/{setting}/units', { auth: true, params: { setting: key }, signal }),
    /** One unit's value and where it comes from. */
    unit: (unitId: string, signal?: AbortSignal) => request<PolicyUnitView<Key>>('GET', '/api/v1/admin/directory-settings/{setting}/units/{unitId}', { auth: true, params: { setting: key, unitId }, signal }),
    /** Gives the unit its own setting, or changes it. The units inside it that follow it follow the new value. */
    setUnit: (unitId: string, value: DirectorySettingValues[Key]) =>
      request<PolicyUnitView<Key>>('PUT', '/api/v1/admin/directory-settings/{setting}/units/{unitId}', { auth: true, params: { setting: key, unitId }, body: { value } }),
    /** What following the parent again would change for people in the unit. */
    inheritPreview: (unitId: string, signal?: AbortSignal) =>
      request<PolicyInheritPreview<Key>>('GET', '/api/v1/admin/directory-settings/{setting}/units/{unitId}/inherit-preview', { auth: true, params: { setting: key, unitId }, signal }),
    /** "Use <parent>'s setting": removes the unit's own setting, so it follows its parent again. The organisation's is refused (`POLICY_TOP_LEVEL_FIXED`). */
    inherit: (unitId: string) => request<PolicyUnitView<Key>>('DELETE', '/api/v1/admin/directory-settings/{setting}/units/{unitId}', { auth: true, params: { setting: key, unitId } }),
    /** The groups on the priority list, highest first, paged; Visibility has none (`POLICY_SCOPE_NOT_ALLOWED`). */
    groups: <Query extends PolicyGroupListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) =>
      requestList<PolicyGroup<Key>, Query>('/api/v1/admin/directory-settings/{setting}/groups', query, { auth: true, params: { setting: key }, signal }),
    /** Adds a security group at the bottom of the list, not set yet. Any other group is refused with `GROUP_NOT_SECURITY`. */
    addGroup: (groupId: string) => request<PolicyGroup<Key>>('POST', '/api/v1/admin/directory-settings/{setting}/groups', { auth: true, params: { setting: key }, body: { groupId } }),
    /** The whole list in its new order, highest first; it applies at once. A list someone else changed meanwhile is refused with `POLICY_ORDER_MISMATCH`. */
    reorderGroups: (groupIds: readonly string[]) =>
      request<PolicyGroup<Key>[]>('PUT', '/api/v1/admin/directory-settings/{setting}/groups/order', { auth: true, params: { setting: key }, body: { groupIds: [...groupIds] } }),
    /** Saves the group's setting; its members get it, whatever their unit says. */
    setGroup: (groupId: string, value: DirectorySettingValues[Key]) =>
      request<PolicyGroup<Key>>('PUT', '/api/v1/admin/directory-settings/{setting}/groups/{groupId}', { auth: true, params: { setting: key, groupId }, body: { value } }),
    /** How many people are in the group, and what removing its setting would change for them. */
    removePreview: (groupId: string, signal?: AbortSignal) =>
      request<PolicyRemovePreview<Key>>('GET', '/api/v1/admin/directory-settings/{setting}/groups/{groupId}/remove-preview', { auth: true, params: { setting: key, groupId }, signal }),
    /** Takes the group off the list; its members get their unit's setting, or their next group's. */
    removeGroup: (groupId: string) => request<null>('DELETE', '/api/v1/admin/directory-settings/{setting}/groups/{groupId}', { auth: true, params: { setting: key, groupId } }),
    /** What one person (by membership id) gets and why, read only. */
    user: (memberId: string, signal?: AbortSignal) => request<PolicyUserSetting<Key>>('GET', '/api/v1/admin/directory-settings/{setting}/users/{memberId}', { auth: true, params: { setting: key, memberId }, signal }),
  });
  /** Sends one CSV file as the multipart field `file`, as the backend's uploads read it. */
  const upload = (path: Path, file: Blob, dryRun: boolean) => {
    const body = new FormData();
    body.append('file', file);
    return request<ImportReport>('POST', path, { auth: true, body, query: dryRun ? { dryRun: 'true' } : undefined });
  };
  /** A CSV the server streams. Its name comes from `Content-Disposition` only where the browser may read that header. */
  const download = async (path: Path, query?: object): Promise<DownloadedFile> => {
    const response = await request<Response>('GET', path, { auth: true, query: query ? queryOf(query) : undefined, raw: true });
    const filename = /filename="?([^";]+)"?/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? null;
    return { blob: await response.blob(), filename };
  };
  return {
    tenants: {
      /** The workspace of the signed-in organisation context, with its settings and billing; the backend takes it from the access token. The one admin read allowed before a trial starts. */
      get: (signal?: AbortSignal) => request<Workspace>('GET', '/api/v1/admin/tenants/me', { auth: true, signal }),
      /** Home in one answer: people, 2-step, the primary domain, the setup checklist and billing. */
      dashboard: (signal?: AbortSignal) => request<AdminDashboard>('GET', '/api/v1/admin/dashboard', { auth: true, signal }),
      /** The signed-in workspace's domains; an owner or admin only. */
      domains: {
        list: (signal?: AbortSignal) => request<WorkspaceDomain[]>('GET', '/api/v1/admin/domains', { auth: true, signal }),
        add: (body: Schemas['AddDomainDto']) => request<AddedDomain>('POST', '/api/v1/admin/domains', { auth: true, body }),
        /** Looks the record up in public DNS now. */
        verify: (domainId: string) => request<DomainVerified>('POST', '/api/v1/admin/domains/{domainId}/verify', { auth: true, params: { domainId } }),
        /** Only a verified domain can be primary. */
        setPrimary: (domainId: string) => request<WorkspaceDomain>('PATCH', '/api/v1/admin/domains/{domainId}/set-primary', { auth: true, params: { domainId } }),
        /** The primary domain cannot be removed (`PRIMARY_DOMAIN_LOCKED`). */
        remove: (domainId: string) => request<null>('DELETE', '/api/v1/admin/domains/{domainId}', { auth: true, params: { domainId } }),
      },
      /** The signed-in workspace's people; an owner or admin only. The owner cannot be suspended, removed or have their role changed (`FORBIDDEN`). */
      members: {
        /** People, filtered, sorted and paged on the server, with the paging in `meta` (`meta.total` in page mode). Removed people are left out unless `status` asks for them. `limit` is at most 100. */
        list: <Query extends MemberListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<WorkspaceMember, Query>('/api/v1/admin/members', query, { auth: true, signal }),
        /** People removed from the workspace, newest first. */
        listRemoved: (signal?: AbortSignal, limit = 100): Promise<Page<WorkspaceMember>> => requestList<WorkspaceMember, MemberListQuery>('/api/v1/admin/members', { limit, status: 'removed' }, { auth: true, signal }),
        get: (memberId: string, signal?: AbortSignal) => request<WorkspaceMemberDetails>('GET', '/api/v1/admin/members/{memberId}', { auth: true, params: { memberId }, signal }),
        /** Name (accounts the workspace owns), profile or role; only what is sent changes. Only ADMIN, MEMBER or GUEST can be given. */
        update: (memberId: string, body: UpdateMemberBody) => request<WorkspaceMember>('PATCH', '/api/v1/admin/members/{memberId}', { auth: true, params: { memberId }, body }),
        /** Creates up to 50 accounts at the workspace's verified domains: all or none. Each gets a temporary password, sent to `sendTo`. */
        create: (body: Schemas['CreateMembersDto']) => request<Schemas['CreateMembersResponseDto']>('POST', '/api/v1/admin/members', { auth: true, body }),
        /** Whether addresses at the workspace's verified domains are free, with up to 3 free suggestions each. Advice only: creating decides. */
        addressAvailability: (body: Schemas['MemberAddressesDto'], signal?: AbortSignal) => request<Schemas['MemberAddressesResponseDto']>('POST', '/api/v1/admin/members/address-availability', { auth: true, body, signal }),
        /** Only an active member can be suspended. */
        suspend: (memberId: string) => request<MembershipRecord>('POST', '/api/v1/admin/members/{memberId}/suspend', { auth: true, params: { memberId } }),
        /** Only a suspended member; refused with `SEAT_LIMIT_REACHED` when the plan is full. */
        reactivate: (memberId: string) => request<MembershipRecord>('POST', '/api/v1/admin/members/{memberId}/reactivate', { auth: true, params: { memberId } }),
        /** Removes the person from the workspace (a soft delete); nothing they own is moved. */
        remove: (memberId: string) => request<null>('DELETE', '/api/v1/admin/members/{memberId}', { auth: true, params: { memberId } }),
        /** Brings back someone deleted in the last 20 days, with the status, groups and audiences they had. `MEMBER_RESTORE_EXPIRED` after 20 days; `SEAT_LIMIT_REACHED` or `GUEST_LIMIT_REACHED` when there is no room. */
        restore: (memberId: string) => request<MembershipRecord>('POST', '/api/v1/admin/members/{memberId}/restore', { auth: true, params: { memberId } }),
        /** Emails a created account's sign-in details to `sendTo`, outside the organisation's own domains, with a new temporary password that is also returned; earlier ones stop working. Needs the acting administrator's second step. */
        sendSignInInstructions: (memberId: string, sendTo: string) =>
          request<Schemas['SendSignInInstructionsResponseDto']>('POST', '/api/v1/admin/members/{memberId}/sign-in-instructions', { auth: true, params: { memberId }, body: { sendTo } satisfies Schemas['SendSignInInstructionsDto'] }),
        /** Sends a pending invitation again. Needs the acting administrator's second step (`MfaRequiredGuard`). */
        resendInvite: (memberId: string) => request<unknown>('POST', '/api/v1/admin/members/{memberId}/resend-invite', { auth: true, params: { memberId } }),
        /** Withdraws a pending invitation. Needs the acting administrator's second step. */
        cancelInvite: (memberId: string) => request<unknown>('DELETE', '/api/v1/admin/members/{memberId}/invite', { auth: true, params: { memberId } }),
        /** Moves one person into a unit. Guests stay in Guests and nobody else moves there (`MEMBER_GUEST_UNIT_LOCKED`); a bulk move refuses them one by one under `failed`. */
        changeUnit: (memberId: string, ouId: string) => request<MembershipRecord>('PATCH', '/api/v1/admin/members/{memberId}/ou', { auth: true, params: { memberId }, body: { ouId } satisfies Schemas['ChangeMemberOuDto'] }),
        /** Up to 100 people at once in each bulk action. The owner, yourself and the last administrator are refused one by one under `failed`; the rest go through. */
        bulkMove: (memberIds: readonly string[], ouId: string) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-move', { auth: true, body: { memberIds: [...memberIds], ouId } satisfies Schemas['BulkMoveMembersDto'] }),
        bulkSuspend: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-suspend', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkMemberIdsDto'] }),
        bulkReactivate: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-reactivate', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkMemberIdsDto'] }),
        /** Up to 50 people deleted in the last 20 days; the seat and guest limits apply to the whole batch. */
        bulkRestore: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-restore', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkRestoreMembersDto'] }),
        bulkRemove: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-remove', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkMemberIdsDto'] }),
        /** Generates a password (shown once) or sets one, optionally asking for a new one at next sign-in and signing them out everywhere. */
        resetPassword: (memberId: string, body: Schemas['AdminPasswordResetDto']) => request<PasswordReset>('POST', '/api/v1/admin/members/{memberId}/password-reset', { auth: true, params: { memberId }, body }),
        /** Emails a generated password once, within 10 minutes of the reset, to the person's personal email or to you. */
        emailPassword: (memberId: string, resetId: string, body: Schemas['EmailTemporaryPasswordDto']) =>
          request<null>('POST', '/api/v1/admin/members/{memberId}/password-reset/{resetId}/email', { auth: true, params: { memberId, resetId }, body }),
        /** Asks for a new password at the next sign-in, or stops asking. Accounts the workspace owns only. */
        updateSecurity: (memberId: string, body: Schemas['UpdateMemberSecurityDto']) => request<Pick<MemberSecurity, 'requirePasswordChange'>>('PATCH', '/api/v1/admin/members/{memberId}/security', { auth: true, params: { memberId }, body }),
        /** Signs the person out on every device. */
        signOut: (memberId: string) => request<SignedOut>('POST', '/api/v1/admin/members/{memberId}/sign-out', { auth: true, params: { memberId } }),
        /** Changes the sign-in address: the old one is kept as an alias, the person is signed out everywhere, and someone who has not signed in yet is sent new sign-in details. */
        changePrimaryAddress: (memberId: string, body: Schemas['ChangePrimaryAddressDto']) =>
          request<Schemas['ChangePrimaryAddressResponseDto']>('PUT', '/api/v1/admin/members/{memberId}/primary-address', { auth: true, params: { memberId }, body }),
        /** A person's Security tab: password age, 2-step with backup codes left, recovery details in full, and how many passkeys and devices. Accounts the workspace owns only (`MEMBER_NOT_MANAGED`). */
        security: (memberId: string) => request<MemberSecurityOverview>('GET', '/api/v1/admin/members/{memberId}/security', { auth: true, params: { memberId } }),
        /** A person's passkeys and security keys, newest first. */
        passkeys: <Query extends ListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query) => requestList<MemberPasskey, Query>('/api/v1/admin/members/{memberId}/passkeys', query, { auth: true, params: { memberId } }),
        /** Removes one passkey by its `_id`; their 2-step state follows at once and their personal email is told. Not yourself or the owner. */
        removePasskey: (memberId: string, passkeyId: string) => request<null>('DELETE', '/api/v1/admin/members/{memberId}/passkeys/{passkeyId}', { auth: true, params: { memberId, passkeyId } }),
        /** The devices a person has signed in from and not removed, most recently seen first. */
        devices: <Query extends ListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query) => requestList<MemberDevice, Query>('/api/v1/admin/members/{memberId}/devices', query, { auth: true, params: { memberId } }),
        /** Sets or removes the recovery email and phone at once; a phone set here is unconfirmed until the person confirms it. Not yourself or the owner. */
        updateRecovery: (memberId: string, body: UpdateMemberRecoveryBody) => request<MemberRecovery>('PATCH', '/api/v1/admin/members/{memberId}/recovery', { auth: true, params: { memberId }, body }),
        /** New backup codes, shown once, for someone with an authenticator app (`TWO_STEP_NOT_ENROLLED` otherwise). Earlier codes stop working. */
        backupCodes: (memberId: string) => request<BackupCodes>('POST', '/api/v1/admin/members/{memberId}/backup-codes', { auth: true, params: { memberId } }),
        /** Other addresses that deliver to the person and never sign in; up to 30 each. Accounts the workspace owns only. */
        aliases: {
          list: <Query extends ListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query, signal?: AbortSignal) =>
            requestList<MemberAlias, Query>('/api/v1/admin/members/{memberId}/aliases', query, { auth: true, params: { memberId }, signal }),
          add: (memberId: string, body: Schemas['AddMemberAliasDto']) => request<MemberAlias>('POST', '/api/v1/admin/members/{memberId}/aliases', { auth: true, params: { memberId }, body }),
          remove: (memberId: string, aliasId: string) => request<null>('DELETE', '/api/v1/admin/members/{memberId}/aliases/{aliasId}', { auth: true, params: { memberId, aliasId } }),
        },
        /** Inspect groups, from the person's side: the groups they are in, directly or (`scope: 'all'`) through nested groups, with their role. */
        groups: <Query extends PersonGroupListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<PersonGroup, Query>('/api/v1/admin/members/{memberId}/groups', query, { auth: true, params: { memberId }, signal }),
        /**
         * Every group the person is directly in, with their role in each, saved in one transaction: groups left out are
         * removed, at most 200. A guest given owner is saved as manager. Needs the acting administrator's second step.
         * Hand-typed body and answer: the route is newer than the committed description, which `api:sync` brings in once
         * the backend serving it is current.
         */
        setGroups: (memberId: string, groups: readonly { groupId: string; role: GroupRole }[]) =>
          request<{ items: PersonGroup[] }>('PUT', '/api/v1/admin/members/{memberId}/groups', { auth: true, params: { memberId }, body: { groups: [...groups] } }),
        /**
         * Guests: accounts the organisation owns for people outside it, who sign in with a guest ID. Suspending,
         * restoring, removing and the invitation's resend and cancel are the member routes above.
         */
        guests: {
          /** The members list kept to guests (`type=guest`), with its filters, sorting and paging. */
          list: <Query extends GuestListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) =>
            requestList<GuestMember, Query>('/api/v1/admin/members', { ...query, type: 'guest' }, { auth: true, signal }),
          /**
           * Invites 1 to 50 people; sending a guest's email again sends their invitation again (`already_guest`). Each email
           * is answered on its own: a guest made or invited again, external (nothing made), or refused with why. Refused whole
           * with 422 `DOMAIN_NOT_VERIFIED` without a verified domain, and with 402 `GUEST_LIMIT_REACHED` only when another
           * invitation took the last free guests at the same moment (otherwise each address past them is refused on its
           * own as `limit_reached`). The optional note (at most `GUEST_NOTE_LIMIT` characters) goes into every
           * invitation email. Needs the acting administrator's second step (`MFA_REQUIRED`).
           */
          invite: (guests: readonly GuestInvite[], note?: string) =>
            request<GuestsInvited>('POST', planned('/api/v1/admin/members/guests/invite'), { auth: true, body: { guests: [...guests], ...(note ? { note } : {}) } }),
          /**
           * The members export kept to guests (`type=guest`): the guests the filters match, as CSV with first and last
           * name, guest ID, email, status, last signed in, added and invited by.
           */
          export: (query: GuestListQuery = {}) => download(planned('/api/v1/admin/members/export'), { ...query, type: 'guest' }),
        },
      },
      /**
       * The signed-in workspace's organisational units: the organisation itself, Guests, and the units inside them. The root and Guests cannot be edited, moved or deleted.
       * Guests cannot hold units (`OU_GUEST_NO_CHILDREN`), and a unit with people or units in it cannot be deleted (`OU_NOT_EMPTY`, see `isUnitNotEmpty`).
       */
      units: {
        list: (signal?: AbortSignal) => request<WorkspaceUnit[]>('GET', '/api/v1/admin/organizational-units', { auth: true, signal }),
        /** Without `parentId`, the unit goes directly under the organisation. */
        create: (body: Schemas['CreateOuDto']) => request<WorkspaceUnit>('POST', '/api/v1/admin/organizational-units', { auth: true, body }),
        get: (ouId: string) => request<WorkspaceUnit>('GET', '/api/v1/admin/organizational-units/{ouId}', { auth: true, params: { ouId } }),
        update: (ouId: string, body: Schemas['UpdateOuDto']) => request<WorkspaceUnit>('PATCH', '/api/v1/admin/organizational-units/{ouId}', { auth: true, params: { ouId }, body }),
        /** Moves the unit, with everything inside it, under another unit of the workspace that is not inside it. */
        move: (ouId: string, parentId: string) => request<WorkspaceUnit>('PATCH', '/api/v1/admin/organizational-units/{ouId}/move', { auth: true, params: { ouId }, body: { parentId } satisfies Schemas['MoveOuDto'] }),
        /** Only an empty unit: one with people or units inside it is refused with `OU_NOT_EMPTY`, whose details name them. */
        remove: (ouId: string) => request<null>('DELETE', '/api/v1/admin/organizational-units/{ouId}', { auth: true, params: { ouId } }),
      },
      /** The signed-in workspace's groups, each with its own address. */
      groups: {
        /** Groups, filtered and paged on the server, with the paging in `meta`. */
        list: <Query extends GroupListQuery = Record<never, never>>(query: Query = {} as Query) => requestList<WorkspaceGroup, Query>('/api/v1/admin/groups', query, { auth: true }),
        /** Whether an address can be had for a new group. Advice only: creating decides. */
        emailAvailability: (query: GroupEmailQuery, signal?: AbortSignal) =>
          request<Schemas['EmailAvailabilityResponseDto']>('GET', '/api/v1/admin/groups/email-availability', { auth: true, query: queryOf(query), signal }),
        /** The address's domain must be one of the workspace's verified domains. */
        create: (body: CreateGroupBody) => request<WorkspaceGroup>('POST', '/api/v1/admin/groups', { auth: true, body }),
        get: (groupId: string) => request<WorkspaceGroup>('GET', '/api/v1/admin/groups/{groupId}', { auth: true, params: { groupId } }),
        /** Name, description or labels; `labels` replaces the list, and Security stays once added. */
        update: (groupId: string, body: Schemas['UpdateGroupDto']) => request<WorkspaceGroup>('PATCH', '/api/v1/admin/groups/{groupId}', { auth: true, params: { groupId }, body }),
        /** Replaces who may do what; the server works out `accessType` from the matrix. */
        updateAccessSettings: (groupId: string, body: UpdateGroupAccessBody) => request<WorkspaceGroup>('PATCH', '/api/v1/admin/groups/{groupId}/access-settings', { auth: true, params: { groupId }, body }),
        remove: (groupId: string) => request<null>('DELETE', '/api/v1/admin/groups/{groupId}', { auth: true, params: { groupId } }),
        /** People, nested groups and outside addresses, named by their `subject`. Adding, changing and removing need the acting administrator's second step; at most 200 at a time. */
        members: {
          /** Sorted by name, with the filter chips' counts in `meta.counts`. `scope: 'all'` adds everyone in nested groups, each with `via`. */
          list: <Query extends GroupMemberListQuery = Record<never, never>>(groupId: string, query: Query = {} as Query, signal?: AbortSignal) =>
            requestList<GroupMember, Query>('/api/v1/admin/groups/{groupId}/members', query, { auth: true, params: { groupId }, signal }) as Promise<GroupMemberList<Query>>,
          /** Adds by address; `dryRun` checks every row and writes nothing (the upload preview). Refused rows come back under `skipped`, not as an error. */
          add: (groupId: string, members: readonly GroupMemberInput[], { dryRun = false }: { dryRun?: boolean } = {}) =>
            request<GroupMembersAdded>('POST', '/api/v1/admin/groups/{groupId}/members', { auth: true, params: { groupId }, query: dryRun ? { dryRun: 'true' } : undefined, body: { members: [...members] } satisfies Schemas['AddGroupMembersDto'] }),
          /** A role is for people only; a guest given owner is saved as manager. */
          update: (groupId: string, subject: string, body: UpdateGroupMemberBody) =>
            request<GroupMember>('PATCH', '/api/v1/admin/groups/{groupId}/members/{subject}', { auth: true, params: { groupId, subject }, body }),
          remove: (groupId: string, subjects: readonly string[]) =>
            request<GroupMembersRemoved>('POST', '/api/v1/admin/groups/{groupId}/members/bulk-remove', { auth: true, params: { groupId }, body: { subjects: [...subjects] } satisfies Schemas['RemoveGroupMembersDto'] }),
          /** Inspect groups: whether a person is in the group and how. The server's default scope is `all`. */
          membership: (groupId: string, memberId: string, scope?: GroupMembershipScope, signal?: AbortSignal) =>
            request<GroupMembershipCheck>('GET', '/api/v1/admin/groups/{groupId}/members/{memberId}/membership', { auth: true, params: { groupId, memberId }, query: scope ? { scope } : undefined, signal }),
        },
      },
      /** The signed-in workspace's target audiences: who sharing suggests. The default one holds everyone and its members cannot be listed or changed (`TARGET_AUDIENCE_PROTECTED`). */
      audiences: {
        list: <Query extends TargetAudienceListQuery = Record<never, never>>(query: Query = {} as Query) => requestList<TargetAudience, Query>('/api/v1/admin/target-audiences', query, { auth: true }),
        /** Whether a name is free in the workspace. Advice only: creating decides. */
        nameAvailability: (name: string, signal?: AbortSignal) =>
          request<Schemas['NameAvailabilityResponseDto']>('GET', '/api/v1/admin/target-audiences/name-availability', { auth: true, query: { name }, signal }),
        create: (body: Schemas['CreateTargetAudienceDto']) => request<TargetAudience>('POST', '/api/v1/admin/target-audiences', { auth: true, body }),
        get: (audienceId: string) => request<TargetAudience>('GET', '/api/v1/admin/target-audiences/{audienceId}', { auth: true, params: { audienceId } }),
        update: (audienceId: string, body: Schemas['UpdateTargetAudienceDto']) => request<TargetAudience>('PATCH', '/api/v1/admin/target-audiences/{audienceId}', { auth: true, params: { audienceId }, body }),
        /** Turns the audience on or off in an app's sharing settings ("Used in"), answering with the audience. Refused for the default audience; needs the acting administrator's second step. */
        setApp: (audienceId: string, app: TargetAudienceApp, on: boolean) =>
          request<TargetAudience>('PUT', '/api/v1/admin/target-audiences/{audienceId}/apps/{app}', { auth: true, params: { audienceId, app }, body: { on } satisfies Schemas['SetAudienceAppDto'] }),
        /** Refused while the audience is used in any app. */
        remove: (audienceId: string) => request<null>('DELETE', '/api/v1/admin/target-audiences/{audienceId}', { auth: true, params: { audienceId } }),
        /** People and groups, named by their addresses; up to 50 at a time. */
        members: {
          list: <Query extends AudienceMemberListQuery = Record<never, never>>(audienceId: string, query: Query = {} as Query) =>
            requestList<AudienceMember, Query>('/api/v1/admin/target-audiences/{audienceId}/members', query, { auth: true, params: { audienceId } }),
          add: (audienceId: string, emails: readonly string[]) =>
            request<AudienceMembersAdded>('POST', '/api/v1/admin/target-audiences/{audienceId}/members', { auth: true, params: { audienceId }, body: { members: emails.map((email) => ({ email })) } satisfies Schemas['AddMembersDto'] }),
          remove: (audienceId: string, emails: readonly string[]) =>
            request<AudienceMembersRemoved>('POST', '/api/v1/admin/target-audiences/{audienceId}/members/bulk-remove', { auth: true, params: { audienceId }, body: { members: emails.map((email) => ({ email })) } satisfies Schemas['RemoveMembersDto'] }),
        },
      },
      /**
       * The organisation's buildings, each with its location, time zone and ordered floors. A building with resources in
       * it can't be deleted (`BUILDING_NOT_EMPTY`, with `resourceCount`), and a floor in use can't be dropped (`FLOOR_IN_USE`).
       */
      buildings: {
        /** Buildings, searched and paged on the server; `meta.missingAddressCount` counts the organisation's buildings without an address. */
        list: <Query extends BuildingListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<Building, Query>('/api/v1/admin/buildings', query, { auth: true, signal }) as Promise<BuildingList<Query>>,
        /** Every building by country and state, with counts: the building picker's tree. */
        locations: (signal?: AbortSignal) => request<BuildingLocations>('GET', '/api/v1/admin/buildings/locations', { auth: true, signal }),
        get: (buildingId: string, signal?: AbortSignal) => request<Building>('GET', '/api/v1/admin/buildings/{buildingId}', { auth: true, params: { buildingId }, signal }),
        create: (body: CreateBuildingBody) => request<Building>('POST', '/api/v1/admin/buildings', { auth: true, body }),
        update: (buildingId: string, body: UpdateBuildingBody) => request<Building>('PATCH', '/api/v1/admin/buildings/{buildingId}', { auth: true, params: { buildingId }, body }),
        remove: (buildingId: string) => request<null>('DELETE', '/api/v1/admin/buildings/{buildingId}', { auth: true, params: { buildingId } }),
        /** Checks (`dryRun`) or applies a CSV of up to 500 rows (1 MB); a row whose building ID is in use updates that building, and floors are only added. Answers row by row; a file it can't read is refused whole (`VALIDATION_ERROR`). */
        import: (file: Blob, { dryRun }: { dryRun: boolean }) => upload('/api/v1/admin/buildings/import', file, dryRun),
        /** The upload's blank template, as CSV. */
        template: () => download('/api/v1/admin/buildings/import/template'),
        /** Every building as upload rows, as CSV ("Your buildings"). */
        export: (query: BuildingListQuery = {}) => download('/api/v1/admin/buildings/export', query),
      },
      /** Rooms and equipment people book in Calendar. Each has its own booking address, made once and never changed. */
      resources: {
        /** A flat list: one building, search results, or a small organisation's whole list. */
        list: <Query extends ResourceListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<Resource, Query>('/api/v1/admin/resources', query, { auth: true, signal }),
        /** The grouped list: buildings ordered by country, state and name, each with its first `perBuilding` resources, paged over buildings; resources in no building come last, as Others. */
        byBuilding: <Query extends ResourceGroupQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<ResourceGroup, Query>('/api/v1/admin/resources/by-building', query, { auth: true, signal }) as Promise<ListOf<ResourceGroup, Query>>,
        /** The filter chips' numbers for the same filters; paging is ignored. */
        counts: (query: ResourceListQuery = {}, signal?: AbortSignal) => request<ResourceCounts>('GET', '/api/v1/admin/resources/counts', { auth: true, query: queryOf(query), signal }),
        get: (resourceId: string, signal?: AbortSignal) => request<ResourceDetails>('GET', '/api/v1/admin/resources/{resourceId}', { auth: true, params: { resourceId }, signal }),
        /** The name must be new in its building (`RESOURCE_NAME_TAKEN`). The server makes the calendar name and the booking address. */
        create: (body: CreateResourceBody) => request<ResourceDetails>('POST', '/api/v1/admin/resources', { auth: true, body }),
        /** Details, place, features and who can book it (`booking.bookers`, the whole list). */
        update: (resourceId: string, body: UpdateResourceBody) => request<ResourceDetails>('PATCH', '/api/v1/admin/resources/{resourceId}', { auth: true, params: { resourceId }, body }),
        /** Removes it from Calendar and releases its booking address. */
        remove: (resourceId: string) => request<null>('DELETE', '/api/v1/admin/resources/{resourceId}', { auth: true, params: { resourceId } }),
        /** Checks (`dryRun`) or applies a CSV of up to 500 rows (1 MB): a row with a Resource ID updates that resource, any other adds one. */
        import: (file: Blob, { dryRun }: { dryRun: boolean }) => upload('/api/v1/admin/resources/import', file, dryRun),
        /** The upload's blank template, as CSV. */
        template: () => download('/api/v1/admin/resources/import/template'),
        /** The resources the filters match, as upload rows in CSV ("Your current list", "Download all"). */
        export: (query: ResourceListQuery = {}) => download('/api/v1/admin/resources/export', query),
      },
      /** The organisation's one list of features rooms can have; deleting one takes it off every resource. */
      resourceFeatures: {
        list: <Query extends ResourceFeatureListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<ResourceFeature, Query>('/api/v1/admin/resource-features', query, { auth: true, signal }),
        create: (body: { name: string; type: ResourceFeatureType }) => request<ResourceFeature>('POST', '/api/v1/admin/resource-features', { auth: true, body: body satisfies Schemas['CreateResourceFeatureDto'] }),
        update: (featureId: string, body: Schemas['UpdateResourceFeatureDto']) => request<ResourceFeature>('PATCH', '/api/v1/admin/resource-features/{featureId}', { auth: true, params: { featureId }, body }),
        /** Answers with how many resources it came off. */
        remove: (featureId: string) => request<Schemas['DeleteResourceFeatureResponseDto']>('DELETE', '/api/v1/admin/resource-features/{featureId}', { auth: true, params: { featureId } }),
      },
      /**
       * Directory settings: what people can see about each other and change about themselves. Sharing is the
       * organisation's; the others are set by unit, and Profile editing and Directory contents by security group too.
       */
      directorySettings: {
        /** The overview: Sharing, each setting's top-level value and where else it is set, and how many custom directories there are. */
        overview: (signal?: AbortSignal) => request<DirectorySettingsOverview>('GET', '/api/v1/admin/directory-settings', { auth: true, signal }),
        /** Only what is sent changes; it applies at once ("Turn it on" sends `contactSharing: true`). */
        updateSharing: (body: Schemas['UpdateSharingDto']) => request<DirectorySharing>('PATCH', '/api/v1/admin/directory-settings/sharing', { auth: true, body }),
        /** One setting's units, groups and user lookup: `setting('profile-editing')`, `setting('visibility')` (units only) or `setting('contents')`. */
        setting,
      },
      /** Named lists of security groups a unit's Visibility can point at. Each lists the units that use it. */
      customDirectories: {
        /** A–Z, paged; there are at most 100, so one page of 100 holds them all. */
        list: <Query extends CustomDirectoryListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<CustomDirectory, Query>('/api/v1/admin/directory-settings/custom-directories', query, { auth: true, signal }),
        /** Refused with `DIRECTORY_NAME_TAKEN`, `DIRECTORY_LIMIT_REACHED` (100) or `GROUP_NOT_SECURITY`. */
        create: (body: CustomDirectoryBody) => request<CustomDirectory>('POST', '/api/v1/admin/directory-settings/custom-directories', { auth: true, body }),
        /** Changes it for every unit that uses it, at once. */
        update: (directoryId: string, body: UpdateCustomDirectoryBody) =>
          request<CustomDirectory>('PATCH', '/api/v1/admin/directory-settings/custom-directories/{directoryId}', { auth: true, params: { directoryId }, body }),
        /** A directory a unit uses is refused with `DIRECTORY_IN_USE`, naming the units. */
        remove: (directoryId: string) => request<null>('DELETE', '/api/v1/admin/directory-settings/custom-directories/{directoryId}', { auth: true, params: { directoryId } }),
      },
      /** Room release, booking limits and who can book new resources, for the whole organisation. */
      roomSettings: {
        get: (signal?: AbortSignal) => request<RoomSettings>('GET', '/api/v1/admin/room-settings', { auth: true, signal }),
        update: (body: UpdateRoomSettingsBody) => request<RoomSettings>('PATCH', '/api/v1/admin/room-settings', { auth: true, body }),
      },
    },
    /** Public platform values only the Admin app needs, kept here so the other apps don't load them. */
    reference: {
      /** Yahel's own mail domains: resources' booking addresses are at `resourceEmailDomain`. */
      platformConfig: (signal?: AbortSignal) => request<PlatformConfig>('GET', '/api/v1/reference/platform-config', { signal }),
    },
  };
}

export type AdminClient = ReturnType<typeof createAdminClient>;

/** The guest routes the backend serves that the committed API description doesn't have yet. */
type PlannedPath = '/api/v1/admin/members/guests/invite' | '/api/v1/admin/members/export';
