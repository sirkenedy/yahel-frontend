import { ApiError } from './errors';
import type { paths } from './schema';
import type { AccountDevice, ConfirmedIdentity, NewBackupCodes, SecuritySummary, TotpEnrolment, Acknowledgement, ListOf, ListQuery, AuthContext, AuthenticationResponseJSON, AuthTokens, BusinessRegistration, City, ClientAccount, Country, CountryState, LoginResult, PasskeyChallenge, PasskeyFinishBody, PasskeyItem, PasskeyRegistered, PasskeySignInResult, RegistrationResponseJSON, WebAuthnCreationOptions, WebAuthnRequestOptions, PhoneChallengeSendBody, PhoneChallengeSent, PhoneChallengeVerifyBody, LinkedApp, LinkedAppDetail, LinkedAppPart, OAuthApproval, OAuthApprovalBody, OAuthDecision, OAuthRequest, Profile, RecoveryMethods, RefreshedTokens, RegisterBusinessBody, Schemas, FindableGroup, FindableGroupListQuery, GroupDelivery, GroupDetail, GroupJoined, GroupJoinRequest, GroupJoinRequested, GroupMember, GroupMemberInput, GroupMemberList, GroupMemberListQuery, GroupMembersAdded, GroupMembersRemoved, MyGroup, MyGroupListQuery } from './types';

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
  /** Sent as JSON; `FormData` is sent as it is, with the browser's own content type. */
  body?: unknown;
  params?: Record<string, string>;
  /** Appended to the address as `?key=value`. */
  query?: Record<string, string>;
  auth?: boolean;
  signal?: AbortSignal;
  /** A success is answered with the response itself, unread: a file. A failure is read as any other. */
  raw?: boolean;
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
export const queryOf = (query: object): Record<string, string> =>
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
    const form = request.body instanceof FormData;
    let response: Response;
    try {
      response = await doFetch(url(path, request.params, request.query), {
        method,
        // The browser's cookies (its secret and one refresh token per account) are the session; script never sees them.
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...CLIENT_HEADER,
          ...(request.body === undefined || form ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: form ? (request.body as FormData) : request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: request.signal,
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Network request failed' });
    }

    if (request.raw && response.ok) return { data: response };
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
    requestList,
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
        /** Needs a recent "Confirm it's you" (`CONFIRM_REQUIRED`). */
        remove: (credentialId: string) => request<null>('DELETE', '/api/v1/auth/passkey/{credentialId}', { auth: true, params: { credentialId } }),
      },
      /** Signs out every other session of this account, keeping this one. Outside apps are left to Linked apps. */
      revokeOtherSessions: () => request<Schemas['RevokeOtherSessionsResponseDto']>('POST', '/api/v1/auth/sessions/revoke-others', { auth: true }),
      /** The devices the account signed in from; `current` marks this one. */
      devices: {
        list: () => request<AccountDevice[]>('GET', '/api/v1/auth/devices', { auth: true }),
        /** Signs a device out: ends its sessions and clears its trust. */
        remove: (clientId: string) => request<null>('DELETE', '/api/v1/auth/devices/{clientId}', { auth: true, params: { clientId } }),
      },
    },
    me: {
      get: (signal?: AbortSignal) => request<Profile>('GET', '/api/v1/me', { auth: true, signal }),
      update: (body: Schemas['UpdateProfileDto']) => request<Profile>('PATCH', '/api/v1/me', { auth: true, body }),
      /** The Security page in one read: password, 2-Step Verification, passkeys, recovery contacts (masked) and other sessions. */
      security: () => request<SecuritySummary>('GET', '/api/v1/me/security', { auth: true }),
      /** Keeps this session signed in; `revokeOtherSessions` signs out the others. Asks for the current password, not a recent confirm. */
      changePassword: (body: Schemas['ChangePasswordDto']) => request<null>('PUT', '/api/v1/me/password', { auth: true, body }),
      /** "Confirm it's you": sensitive changes answer `CONFIRM_REQUIRED` without one in the last 10 minutes, on this session. */
      confirm: {
        password: (body: Schemas['ConfirmPasswordDto']) => request<ConfirmedIdentity>('POST', '/api/v1/me/confirm', { auth: true, body }),
        passkeyBegin: () => request<PasskeyChallenge<WebAuthnRequestOptions>>('POST', '/api/v1/me/confirm/passkey/begin', { auth: true }),
        passkeyFinish: (body: PasskeyFinishBody<AuthenticationResponseJSON>) => request<ConfirmedIdentity>('POST', '/api/v1/me/confirm/passkey/finish', { auth: true, body }),
      },
      /** The authenticator app. Starting, new backup codes and turning it off need a recent confirm; the last two also a code from the app. */
      mfa: {
        totpEnrol: () => request<TotpEnrolment>('POST', '/api/v1/me/mfa/totp/enrol', { auth: true }),
        /** The first right code turns 2-Step Verification on and answers the backup codes, once. */
        totpConfirm: (body: Schemas['MfaTotpCodeDto']) => request<NewBackupCodes>('POST', '/api/v1/me/mfa/totp/confirm', { auth: true, body }),
        regenerateBackupCodes: (body: Schemas['MfaTotpCodeDto']) => request<NewBackupCodes>('POST', '/api/v1/me/mfa/backup-codes/regenerate', { auth: true, body }),
        disableTotp: (body: Schemas['MfaTotpCodeDto']) => request<null>('DELETE', '/api/v1/me/mfa/totp', { auth: true, body }),
      },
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
    /**
     * Groups for the people in them (`/v1/groups`). What the viewer may do in each group comes back as `can`, and the server
     * decides every action by it; a group the viewer may not find answers 404.
     */
    groups: {
      /** My groups, directly or (`scope: 'all'`) through nested groups, with my role, how I am in each and `can`. */
      mine: <Query extends MyGroupListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<MyGroup, Query>('/api/v1/groups/mine', query, { auth: true, signal }),
      /** Groups I can find: mine, and groups open to joining or asking. Guests find only their own. */
      find: <Query extends FindableGroupListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<FindableGroup, Query>('/api/v1/groups', query, { auth: true, signal }),
      get: (groupId: string, signal?: AbortSignal) => request<GroupDetail>('GET', '/api/v1/groups/{groupId}', { auth: true, params: { groupId }, signal }),
      members: {
        /** When `can.viewMembers`; as the admin list, with `meta.counts`. */
        list: <Query extends GroupMemberListQuery = Record<never, never>>(groupId: string, query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<GroupMember, Query>('/api/v1/groups/{groupId}/members', query, { auth: true, params: { groupId }, signal }) as Promise<GroupMemberList<Query>>,
        /** When `can.manageMembers`; outside addresses only with `can.inviteExternal`, and only an owner makes owners. */
        add: (groupId: string, members: readonly GroupMemberInput[], { dryRun = false }: { dryRun?: boolean } = {}) =>
          request<GroupMembersAdded>('POST', '/api/v1/groups/{groupId}/members', { auth: true, params: { groupId }, query: dryRun ? { dryRun: 'true' } : undefined, body: { members: [...members] } }),
        /** When `can.manageMembers`; a manager cannot remove owners. */
        remove: (groupId: string, subjects: readonly string[]) => request<GroupMembersRemoved>('POST', '/api/v1/groups/{groupId}/members/bulk-remove', { auth: true, params: { groupId }, body: { subjects: [...subjects] } }),
      },
      /** When `can.join`. */
      join: (groupId: string) => request<GroupJoined>('POST', '/api/v1/groups/{groupId}/join', { auth: true, params: { groupId } }),
      /** When `can.askToJoin`; the owners and managers are told. */
      requestToJoin: (groupId: string, message?: string) => request<GroupJoinRequested>('POST', '/api/v1/groups/{groupId}/join-requests', { auth: true, params: { groupId }, body: { message } }),
      /** Open requests to join, for the group's owners and managers. */
      joinRequests: {
        list: <Query extends ListQuery = Record<never, never>>(groupId: string, query: Query = {} as Query, signal?: AbortSignal) =>
          requestList<GroupJoinRequest, Query>('/api/v1/groups/{groupId}/join-requests', query, { auth: true, params: { groupId }, signal }),
        approve: (groupId: string, requestId: string) => request<GroupJoined>('POST', '/api/v1/groups/{groupId}/join-requests/{requestId}/approve', { auth: true, params: { groupId, requestId } }),
        decline: (groupId: string, requestId: string) => request<null>('POST', '/api/v1/groups/{groupId}/join-requests/{requestId}/decline', { auth: true, params: { groupId, requestId } }),
      },
      /** A group I am directly in; the last owner cannot leave (`GROUP_LAST_OWNER`). */
      leave: (groupId: string) => request<null>('POST', '/api/v1/groups/{groupId}/leave', { auth: true, params: { groupId } }),
      /** My own email delivery, for a direct member. */
      updateMe: (groupId: string, body: { delivery: GroupDelivery }) => request<{ delivery: GroupDelivery }>('PATCH', '/api/v1/groups/{groupId}/me', { auth: true, params: { groupId }, body }),
    },
    /** An app's sign-in hand-off. The request id comes from the authorize redirect; an unknown or expired one answers `OAUTH_REQUEST_EXPIRED`. */
    oauth: {
      /** Public: which app the sign-in is for. */
      request: (requestId: string, signal?: AbortSignal) => request<OAuthRequest>('GET', '/api/v1/oauth2/requests/{requestId}', { params: { requestId }, signal }),
      /** What the signed-in account must see before the app is let in: blocked, a warning, consent, or nothing. */
      decision: (requestId: string) => request<OAuthDecision>('GET', '/api/v1/oauth2/requests/{requestId}/decision', { auth: true, params: { requestId } }),
      /** Lets the app in as the signed-in account, with the `scopes` ticked from `toGrant`; the browser then goes to `redirectTo`. */
      approve: (requestId: string, body: OAuthApprovalBody = {}) => request<OAuthApproval>('POST', '/api/v1/oauth2/requests/{requestId}/approve', { auth: true, params: { requestId }, body }),
      /** Public: refuses the sign-in; `redirectTo` is the app's address carrying `access_denied`. */
      deny: (requestId: string) => request<OAuthApproval>('POST', '/api/v1/oauth2/requests/{requestId}/deny', { params: { requestId } }),
    },
    /** Outside apps the signed-in account let in. A client id it has not linked answers `OAUTH_GRANT_NOT_FOUND`. */
    linkedApps: {
      list: () => request<LinkedApp[]>('GET', '/api/v1/me/linked-apps', { auth: true }),
      get: (clientId: string) => request<LinkedAppDetail>('GET', '/api/v1/me/linked-apps/{clientId}', { auth: true, params: { clientId } }),
      /** Takes away `part` and ends the app's sessions. */
      remove: (clientId: string, part: LinkedAppPart) => request<null>('DELETE', '/api/v1/me/linked-apps/{clientId}', { auth: true, params: { clientId }, query: { part } }),
    },
    tenants: {
      /** Whether a domain a business says it owns can still be claimed by a new workspace. Advice: registering decides. */
      checkDomainClaim: (body: Schemas['DomainClaimDto'], signal?: AbortSignal) => request<Schemas['DomainClaimResponseDto']>('POST', '/api/v1/tenants/domain-claims/check', { body, signal }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
