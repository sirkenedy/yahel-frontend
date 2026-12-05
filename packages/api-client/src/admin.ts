import type { ApiClient } from './client';
import type { AddedDomain, AdminDashboard, BackupCodes, BulkResult, DomainVerified, ListQuery, MemberAlias, MemberDevice, MemberListQuery, MemberPasskey, MemberRecovery, MemberSecurity, MemberSecurityOverview, MembershipRecord, Page, PasswordReset, Schemas, SignedOut, UpdateMemberBody, UpdateMemberRecoveryBody, Workspace, WorkspaceDomain, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit } from './types';

/**
 * The organisation administrator's methods (`/api/v1/admin/*`), apart from the base client so that only the Admin app
 * downloads them. They go through the base client's own `request`, so tokens, refresh and headers behave the same.
 */
export function createAdminClient({ request, requestList }: Pick<ApiClient, 'request' | 'requestList'>) {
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
        /** Sends a pending invitation again. Needs the acting administrator's second step (`MfaRequiredGuard`). */
        resendInvite: (memberId: string) => request<unknown>('POST', '/api/v1/admin/members/{memberId}/resend-invite', { auth: true, params: { memberId } }),
        /** Withdraws a pending invitation. Needs the acting administrator's second step. */
        cancelInvite: (memberId: string) => request<unknown>('DELETE', '/api/v1/admin/members/{memberId}/invite', { auth: true, params: { memberId } }),
        /** Moves one person into a unit. */
        changeUnit: (memberId: string, ouId: string) => request<MembershipRecord>('PATCH', '/api/v1/admin/members/{memberId}/ou', { auth: true, params: { memberId }, body: { ouId } satisfies Schemas['ChangeMemberOuDto'] }),
        /** Up to 100 people at once in each bulk action. The owner, yourself and the last administrator are refused one by one under `failed`; the rest go through. */
        bulkMove: (memberIds: readonly string[], ouId: string) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-move', { auth: true, body: { memberIds: [...memberIds], ouId } satisfies Schemas['BulkMoveMembersDto'] }),
        bulkSuspend: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-suspend', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkMemberIdsDto'] }),
        bulkReactivate: (memberIds: readonly string[]) => request<BulkResult>('POST', '/api/v1/admin/members/bulk-reactivate', { auth: true, body: { memberIds: [...memberIds] } satisfies Schemas['BulkMemberIdsDto'] }),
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
      },
      /** The signed-in workspace's organisational units: the organisation itself, Guests, and the units inside them. */
      units: {
        list: (signal?: AbortSignal) => request<WorkspaceUnit[]>('GET', '/api/v1/admin/organizational-units', { auth: true, signal }),
      },
      /** The signed-in workspace's groups, each with its own address. */
      groups: {
        list: (signal?: AbortSignal) => request<Schemas['GroupResponseDto'][]>('GET', '/api/v1/admin/groups', { auth: true, query: { limit: '100' }, signal }),
      },
    },
  };
}

export type AdminClient = ReturnType<typeof createAdminClient>;
