import { ApiError } from './errors';
import type { paths } from './schema';
import type { Acknowledgement, AddedDomain, AdminDashboard, BulkResult, ListOf, ListQuery, MemberAlias, MemberListQuery, MembershipRecord, MemberSecurity, MemberSecurityOverview, MemberRecovery, MemberPasskey, MemberDevice, UpdateMemberRecoveryBody, BackupCodes, Page, PasswordReset, SignedOut, UpdateMemberBody, WorkspaceMember, WorkspaceMemberDetails, WorkspaceUnit, AuthContext, DomainVerified, Workspace, WorkspaceDomain, AuthenticationResponseJSON, AuthTokens, BusinessRegistration, City, ClientAccount, Country, CountryState, LoginResult, PasskeyChallenge, PasskeyFinishBody, PasskeyItem, PasskeyRegistered, PasskeySignInResult, RegistrationResponseJSON, WebAuthnCreationOptions, WebAuthnRequestOptions, PhoneChallengeSendBody, PhoneChallengeSent, PhoneChallengeVerifyBody, Profile, RecoveryMethods, RefreshedTokens, RegisterBusinessBody, Schemas } from './types';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Path = keyof paths;

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null;
  /** Called once when an authenticated request returns 401. Resolve true if a new token is available. If it rejects, that failure is the answer to the request. */
  refreshSession?: () => Promise<boolean>;
  fetch?: typeof fetch;
}

interface RequestOptions {
  body?: unknown;
  params?: Record<string, string>;
  /** Appended to the address as `?key=value`. */
  query?: Record<string, string>;
  auth?: boolean;
  signal?: AbortSignal;
}

interface Envelope {
  success?: boolean;
  data?: unknown;
  code?: string;
  message?: string;
  error?: { code?: string; message?: string };
  /** On a list, the paging (`total`, `nextCursor`…) sits here beside the request's own details. */
  meta?: { requestId?: string; validationErrors?: string[] } & Record<string, unknown>;
}

const suggestionsOf = (value: unknown) => (Array.isArray(value) && value.every((one) => typeof one === 'string') ? value : undefined);

/** What the envelope's `meta` says about the request itself rather than the list. */
const REQUEST_DETAILS = new Set(['requestId', 'timestamp', 'validationErrors']);

/** The envelope's `meta` without the request's own details: on a list its paging, on a refusal what the refusal is about. */
const detailsOf = (envelope: Envelope) => Object.fromEntries(Object.entries(envelope.meta ?? {}).filter(([key]) => !REQUEST_DETAILS.has(key)));

/** A list query as the backend reads it: lists as comma-separated text, booleans as `true`/`false`, nothing for what is unset or empty. */
const queryOf = (query: object): Record<string, string> =>
  Object.fromEntries(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0))
      .map(([key, value]) => [key, Array.isArray(value) ? value.join(',') : String(value)]),
  );

/** The longest wait the client will pass on. A header that asks for more (a mistake, or something hostile in between) is cut to this, so nobody is shown an absurd time. */
export const MAX_RETRY_AFTER = 24 * 60 * 60;

/** `Retry-After` as seconds from now, at most a day: the header is either a number of seconds or a date. Readable only when the server exposes it to browsers. */
const retryAfterOf = (response: Response): number | undefined => {
  const header = response.headers?.get('Retry-After');
  if (!header) return undefined;
  const seconds = /^\d+$/.test(header.trim()) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, MAX_RETRY_AFTER) : undefined;
};

/** What the backend's auth guard answers, with 401, when the access token is missing, expired or revoked. */
const ACCESS_TOKEN_REFUSED = 'SESSION_EXPIRED';

/**
 * Says this is the web client. The backend refuses to sign a browser in without it, and the custom header
 * forces a CORS preflight that a page on another site cannot pass.
 */
export const CLIENT_HEADER = { 'X-Yahel-Client': 'web' } as const;

export function createApiClient(options: ApiClientOptions) {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  // Spec paths carry the global "/api" prefix; baseUrl already ends with it.
  const url = (path: Path, params?: Record<string, string>, query?: Record<string, string>) =>
    options.baseUrl.replace(/\/api\/?$/, '') + path.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(params?.[key] ?? '')) + (query && Object.keys(query).length ? `?${new URLSearchParams(query)}` : '');

  async function send(method: Method, path: Path, request: RequestOptions, retried: boolean): Promise<Envelope> {
    const token = request.auth ? options.getAccessToken?.() : null;
    let response: Response;
    try {
      response = await doFetch(url(path, request.params, request.query), {
        method,
        // The browser's cookies (its secret and one refresh token per account) are the session; script never sees them.
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...CLIENT_HEADER,
          ...(request.body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: request.signal,
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Network request failed' });
    }

    const envelope = (await response.json().catch(() => ({}))) as Envelope;

    if (response.ok) return envelope;

    const code = envelope.error?.code ?? envelope.code ?? 'UNKNOWN_ERROR';
    // Only the backend's own "the access token is no longer good" is answered by refreshing and asking again.
    // Any other 401 (a wrong code, say) is the answer to the request itself; asking again would spend a second attempt.
    if (response.status === 401 && code === ACCESS_TOKEN_REFUSED && request.auth && !retried && options.refreshSession && (await options.refreshSession())) {
      return send(method, path, request, true);
    }

    throw new ApiError({
      status: response.status,
      code,
      message: envelope.error?.message ?? envelope.message ?? response.statusText,
      requestId: envelope.meta?.requestId,
      validationErrors: envelope.meta?.validationErrors,
      retryAfter: retryAfterOf(response),
      suggestions: suggestionsOf(envelope.meta?.suggestions),
      details: detailsOf(envelope),
    });
  }

  const request = async <T>(method: Method, path: Path, requestOptions: RequestOptions = {}) => ((await send(method, path, requestOptions, false)).data ?? null) as T;

  /** A list with its paging: the backend sends the items as `data` and the paging in the envelope's `meta`. */
  const requestList = async <T, Query extends ListQuery>(path: Path, query: Query, requestOptions: Omit<RequestOptions, 'query'> = {}) => {
    const envelope = await send('GET', path, { ...requestOptions, query: queryOf(query) }, false);
    return { items: (envelope.data ?? []) as T[], meta: detailsOf(envelope) } as unknown as ListOf<T, Query>;
  };

  return {
    request,
    auth: {
      /** Whether a Yahel address (the part before the @) can still be had, with free ones like it. Advice only. */
      addressAvailability: (body: Schemas['AddressAvailabilityDto'], signal?: AbortSignal) => request<Schemas['AddressAvailabilityResponseDto']>('POST', '/api/v1/auth/address-availability', { body, signal }),
      register: (body: Schemas['RegisterDto']) => request<Acknowledgement>('POST', '/api/v1/auth/register', { body }),
      registerBusiness: (body: RegisterBusinessBody) => request<BusinessRegistration>('POST', '/api/v1/auth/register-business', { body }),
      /** Texts the code for a phone challenge to `phone`. */
      phoneChallengeSend: (body: PhoneChallengeSendBody) => request<PhoneChallengeSent>('POST', '/api/v1/auth/phone-challenge/send', { body }),
      /** Checks the texted code; a right one issues the session, as a sign-in does. */
      phoneChallengeVerify: (body: PhoneChallengeVerifyBody) => request<AuthTokens>('POST', '/api/v1/auth/phone-challenge/verify', { body }),
      login: (body: Schemas['LoginDto']) => request<LoginResult>('POST', '/api/v1/auth/login', { body }),
      /** A new access token for the account in `slot`, from that slot's refresh cookie. */
      refresh: (body: Schemas['RefreshTokenDto']) => request<RefreshedTokens>('POST', '/api/v1/auth/refresh', { body }),
      /** Signs the account in `slot` out of this browser. It stays listed, signed out. */
      logout: (body: Schemas['LogoutSlotDto']) => request<Schemas['ClientSlotResponseDto']>('POST', '/api/v1/auth/logout', { body }),
      /** Signs every account in this browser out, keeping them listed. */
      logoutBrowser: () => request<null>('POST', '/api/v1/auth/logout-browser'),
      /** The accounts this browser has used and not removed, by slot. Empty for a browser that never signed in. */
      accounts: (signal?: AbortSignal) => request<ClientAccount[]>('GET', '/api/v1/auth/accounts', { signal }),
      /** Forgets an account in this browser, signing it out first if need be. Removing one already gone succeeds. */
      removeAccount: (handle: string) => request<Schemas['ClientRemovedResponseDto']>('DELETE', '/api/v1/auth/accounts/{handle}', { params: { handle } }),
      /** Finishes a sign-in refused with `FIRST_LOGIN_PASSWORD_CHANGE_REQUIRED`: the new password, with the token that refusal carried, signs in as login does. */
      completePasswordChange: (body: Schemas['PasswordChangeRequiredDto']) => request<AuthTokens>('POST', '/api/v1/auth/password-change-required', { body }),
      mfaChallenge: (body: Schemas['MfaChallengeSubmitDto']) => request<AuthTokens>('POST', '/api/v1/auth/mfa/challenge', { body }),
      forgotPassword: (body: Schemas['ForgotPasswordDto']) => request<Acknowledgement>('POST', '/api/v1/auth/forgot-password', { body }),
      resetPassword: (body: Schemas['ResetPasswordDto']) => request<Acknowledgement>('POST', '/api/v1/auth/reset-password', { body }),
      verifyEmail: (body: Schemas['VerifyEmailDto']) => request<Acknowledgement>('POST', '/api/v1/auth/verify-email', { body }),
      resendVerification: (body: Schemas['ResendVerificationDto']) => request<Acknowledgement>('POST', '/api/v1/auth/verify-email/resend', { body }),
      sendPhoneOtp: (body: Schemas['SendPhoneOtpDto']) => request<Acknowledgement>('POST', '/api/v1/auth/phone/send-otp', { auth: true, body }),
      verifyPhoneOtp: (body: Schemas['VerifyPhoneOtpDto']) => request<Acknowledgement>('POST', '/api/v1/auth/phone/verify', { auth: true, body }),
      /** The personal and organisation contexts the session can act in; `isCurrent` marks the session's own. */
      contexts: (signal?: AbortSignal) => request<AuthContext[]>('GET', '/api/v1/auth/contexts', { auth: true, signal }),
      passkeys: {
        /** The signed-in account's passkeys. */
        list: (signal?: AbortSignal) => request<PasskeyItem[]>('GET', '/api/v1/auth/passkey/list', { auth: true, signal }),
        /** A sign-in challenge. The address only shares the sign-in rate limit; the server never says which passkeys it has. */
        authenticateBegin: (body: Schemas['PasskeyAuthenticateBeginDto']) => request<PasskeyChallenge<WebAuthnRequestOptions>>('POST', '/api/v1/auth/passkey/authenticate/begin', { body }),
        authenticateFinish: (body: PasskeyFinishBody<AuthenticationResponseJSON>) => request<PasskeySignInResult>('POST', '/api/v1/auth/passkey/authenticate/finish', { body }),
        /** A challenge to create a passkey for the signed-in account, bound to it. */
        registerBegin: () => request<PasskeyChallenge<WebAuthnCreationOptions>>('POST', '/api/v1/auth/passkey/register/begin', { auth: true }),
        registerFinish: (body: PasskeyFinishBody<RegistrationResponseJSON>) => request<PasskeyRegistered>('POST', '/api/v1/auth/passkey/register/finish', { auth: true, body }),
      },
    },
    me: {
      get: (signal?: AbortSignal) => request<Profile>('GET', '/api/v1/me', { auth: true, signal }),
      update: (body: Schemas['UpdateProfileDto']) => request<Profile>('PATCH', '/api/v1/me', { auth: true, body }),
      recovery: {
        /** The ways back in as they stand, masked. */
        get: (signal?: AbortSignal) => request<RecoveryMethods>('GET', '/api/v1/me/recovery', { auth: true, signal }),
        updateEmail: (body: Schemas['UpdateRecoveryEmailDto']) => request<RecoveryMethods>('PATCH', '/api/v1/me/recovery/email', { auth: true, body }),
        /** Stages the number and texts a code to it; `verifyPhone` confirms it. */
        updatePhone: (body: Schemas['UpdatePhoneDto']) => request<RecoveryMethods>('PATCH', '/api/v1/me/recovery/phone', { auth: true, body }),
        verifyPhone: (body: Schemas['VerifyRecoveryPhoneDto']) => request<RecoveryMethods>('POST', '/api/v1/me/recovery/phone/verify', { auth: true, body }),
        /** Invites someone the person trusts; they count once they accept from the email. */
        updateTrustedContact: (body: Schemas['UpdateTrustedContactDto']) => request<RecoveryMethods>('PATCH', '/api/v1/me/recovery/trusted-contact', { auth: true, body }),
      },
    },
    /** Countries, their states and their cities; public. An unknown country has no states. */
    reference: {
      countries: (signal?: AbortSignal) => request<Country[]>('GET', '/api/v1/countries/public', { signal }),
      states: (country: string, signal?: AbortSignal) => request<CountryState[]>('GET', '/api/v1/countries/public/{countryIsoCode}/states', { params: { countryIsoCode: country }, signal }),
      cities: (country: string, state: string, signal?: AbortSignal) =>
        request<City[]>('GET', '/api/v1/countries/public/{countryIsoCode}/states/{stateIsoCode}/cities', { params: { countryIsoCode: country, stateIsoCode: state }, signal }),
    },
    tenants: {
      /** Whether a domain a business says it owns can still be claimed by a new workspace. Advice: registering decides. */
      checkDomainClaim: (body: Schemas['DomainClaimDto'], signal?: AbortSignal) => request<Schemas['DomainClaimResponseDto']>('POST', '/api/v1/tenants/domain-claims/check', { body, signal }),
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
        security: (memberId: string, signal?: AbortSignal) => request<MemberSecurityOverview>('GET', '/api/v1/admin/members/{memberId}/security', { auth: true, params: { memberId }, signal }),
        /** A person's passkeys and security keys, newest first. */
        passkeys: <Query extends ListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<MemberPasskey, Query>('/api/v1/admin/members/{memberId}/passkeys', query, { auth: true, params: { memberId }, signal }),
        /** Removes one passkey by its `_id`; their 2-step state follows at once and their personal email is told. Not yourself or the owner. */
        removePasskey: (memberId: string, passkeyId: string) => request<null>('DELETE', '/api/v1/admin/members/{memberId}/passkeys/{passkeyId}', { auth: true, params: { memberId, passkeyId } }),
        /** The devices a person has signed in from and not removed, most recently seen first. */
        devices: <Query extends ListQuery = Record<never, never>>(memberId: string, query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<MemberDevice, Query>('/api/v1/admin/members/{memberId}/devices', query, { auth: true, params: { memberId }, signal }),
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

export type ApiClient = ReturnType<typeof createApiClient>;
