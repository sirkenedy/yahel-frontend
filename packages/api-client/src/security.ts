import type { ApiClient } from './client';
import type {
  AccountDevice,
  AuthenticationResponseJSON,
  BackupCodesSummary,
  CodeSent,
  ConfirmChallenge,
  ConfirmPassed,
  DeviceGroup,
  NewBackupCodes,
  PasskeyChallenge,
  PasskeyFinishBody,
  PasskeyItem,
  PasskeyRegistered,
  PromptPhone,
  RecoveryMethods,
  RegistrationResponseJSON,
  SecurityCheckup,
  SecurityEvent,
  SecurityEventDetails,
  SecurityEventListQuery,
  SecurityEventSecured,
  SecuritySummary,
  TotpEnrolment,
  TwoStepPhone,
  TwoStepSwitch,
  WebAuthnCreationOptions,
  WebAuthnRequestOptions,
} from './types';

/**
 * Security and sign-in for the signed-in account (Yahel Account, and the accounts app's "Confirm it's you"), apart from
 * the base client so that an app downloads it only with the screens that use it. It goes through the base client's own
 * `request`, so tokens, refresh and headers behave the same.
 *
 * Changes marked "confirm" answer 403 `CONFIRM_REQUIRED` without a recent "Confirm it's you" on this session;
 * `meta.needs: 'secondStep'` asks for one with a second step (`confirm.start({ secondStep: true })`).
 */
export function createSecurityClient({ request, requestList }: Pick<ApiClient, 'request' | 'requestList'>) {
  const auth = { auth: true } as const;
  return {
    /** The Security page in one read: sign-in, recovery, recommendations, the newest events and 2-Step phones. */
    summary: (signal?: AbortSignal) => request<SecuritySummary>('GET', '/api/v1/me/security', { ...auth, signal }),
    /** The security checkup's four sections. */
    checkup: (signal?: AbortSignal) => request<SecurityCheckup>('GET', '/api/v1/me/security/checkup', { ...auth, signal }),
    /** Confirm. Signs out every other browser session; keeps this one, outside apps and Yahel apps used in the last 28 days. */
    changePassword: (newPassword: string) => request<{ message: string }>('PUT', '/api/v1/me/password', { ...auth, body: { newPassword } }),
    events: {
      /** The last 28 days, newest first. */
      list: <Query extends SecurityEventListQuery = Record<never, never>>(query: Query = {} as Query, signal?: AbortSignal) => requestList<SecurityEvent, Query>('/api/v1/me/security/events', query, { ...auth, signal }),
      /** Opening it marks it seen. */
      get: (id: string, signal?: AbortSignal) => request<SecurityEventDetails>('GET', '/api/v1/me/security/events/{id}', { ...auth, params: { id }, signal }),
      /** "Yes, it was me". Refused from the device the activity came from (`SECURITY_EVENT_OWN_DEVICE`). */
      recognise: (id: string) => request<{ id: string; state: SecurityEvent['state'] }>('POST', '/api/v1/me/security/events/{id}/recognise', { ...auth, params: { id } }),
      /** Confirm. "No, secure account": signs the device out and takes back what the event added. */
      secure: (id: string) => request<SecurityEventSecured>('POST', '/api/v1/me/security/events/{id}/secure', { ...auth, params: { id } }),
    },
    twoStep: {
      /** Confirm. Needs a second step (`TWO_STEP_NEEDS_A_STEP`). */
      on: () => request<TwoStepSwitch>('POST', '/api/v1/me/two-step/on', auth),
      /** Confirm, with a second step while it is on. Refused while an organisation requires it. */
      off: () => request<TwoStepSwitch>('POST', '/api/v1/me/two-step/off', auth),
      /** Always empty until the Yahel phone app exists. */
      promptPhones: (signal?: AbortSignal) => request<{ items: PromptPhone[] }>('GET', '/api/v1/me/two-step/prompt-phones', { ...auth, signal }),
      phones: {
        list: (signal?: AbortSignal) => request<{ items: TwoStepPhone[] }>('GET', '/api/v1/me/two-step/phones', { ...auth, signal }),
        /** Confirm. `phone` in E.164; saved with no texted code and ready 24 hours later. */
        add: (phone: string) => request<TwoStepPhone>('POST', '/api/v1/me/two-step/phones', { ...auth, body: { phone } }),
        /** Confirm. Answers the list as it is now. */
        remove: (id: string) => request<{ items: TwoStepPhone[] }>('DELETE', '/api/v1/me/two-step/phones/{id}', { ...auth, params: { id } }),
        /** Confirm. "Use first". */
        makeFirst: (id: string) => request<{ items: TwoStepPhone[] }>('PATCH', '/api/v1/me/two-step/phones/{id}', { ...auth, params: { id }, body: { first: true } }),
      },
    },
    authenticator: {
      /** Confirm. While an app is on, this is "Change app": the new one replaces it once its first code is right. */
      enrol: () => request<TotpEnrolment>('POST', '/api/v1/me/mfa/totp/enrol', auth),
      /** The first right code adds the app; the first app also answers the backup codes, once. */
      confirm: (code: string) => request<NewBackupCodes | null>('POST', '/api/v1/me/mfa/totp/confirm', { ...auth, body: { code } }),
      /** Confirm. */
      remove: () => request<null>('DELETE', '/api/v1/me/mfa/totp', auth),
    },
    backupCodes: {
      get: (signal?: AbortSignal) => request<BackupCodesSummary>('GET', '/api/v1/me/mfa/backup-codes', { ...auth, signal }),
      /** Confirm. Ten new 8-digit codes, shown once; the old ones stop working. */
      regenerate: () => request<NewBackupCodes>('POST', '/api/v1/me/mfa/backup-codes/regenerate', auth),
      /** Confirm. */
      remove: () => request<null>('DELETE', '/api/v1/me/mfa/backup-codes', auth),
    },
    passkeys: {
      list: (signal?: AbortSignal) => request<PasskeyItem[]>('GET', '/api/v1/auth/passkey/list', { ...auth, signal }),
      /** Confirm. Lists the account's passkeys to exclude, so the device refuses a second one on itself. */
      registerBegin: () => request<PasskeyChallenge<WebAuthnCreationOptions>>('POST', '/api/v1/auth/passkey/register/begin', auth),
      registerFinish: (body: PasskeyFinishBody<RegistrationResponseJSON>) => request<PasskeyRegistered & Pick<PasskeyItem, 'kind' | 'createdFromClientId'>>('POST', '/api/v1/auth/passkey/register/finish', { ...auth, body }),
      /** 1 to 20 characters. */
      rename: (credentialId: string, name: string) => request<PasskeyItem>('PATCH', '/api/v1/auth/passkey/{credentialId}', { ...auth, params: { credentialId }, body: { name } }),
      /** "Try it out": checks a passkey of this account works, with no sign-in and no confirm. */
      testBegin: () => request<PasskeyChallenge<WebAuthnRequestOptions>>('POST', '/api/v1/auth/passkey/test/begin', auth),
      testFinish: (body: PasskeyFinishBody<AuthenticationResponseJSON>) => request<{ credentialId: string; ok: true }>('POST', '/api/v1/auth/passkey/test/finish', { ...auth, body }),
      /** Confirm. A passwordless account's last passkey is refused (`PASSKEY_LAST_SIGN_IN_METHOD`). */
      remove: (credentialId: string) => request<{ credentialId: string }>('DELETE', '/api/v1/auth/passkey/{credentialId}', { ...auth, params: { credentialId } }),
    },
    recovery: {
      get: (signal?: AbortSignal) => request<RecoveryMethods>('GET', '/api/v1/me/recovery', { ...auth, signal }),
      /** Confirm. Saved and usable at once, with no texted code. `phone` in E.164. */
      setPhone: (phone: string) => request<RecoveryMethods>('PUT', '/api/v1/me/recovery/phone', { ...auth, body: { phone } }),
      /** Confirm. */
      removePhone: () => request<RecoveryMethods>('DELETE', '/api/v1/me/recovery/phone', auth),
      /** Confirm. Emails a 6-digit code to `email`; `verifyEmail` sets it. */
      sendEmailCode: (email: string) => request<CodeSent>('POST', '/api/v1/me/recovery/email/send-code', { ...auth, body: { email } }),
      verifyEmail: (code: string) => request<RecoveryMethods>('POST', '/api/v1/me/recovery/email/verify', { ...auth, body: { code } }),
    },
    devices: {
      /** Each device with its sessions, newest events, and whether to ask about it. */
      list: (signal?: AbortSignal) => request<AccountDevice[]>('GET', '/api/v1/auth/devices', { ...auth, signal }),
      /** Computers, then phones, then tablets. */
      groups: (signal?: AbortSignal) => request<DeviceGroup[]>('GET', '/api/v1/auth/devices', { ...auth, query: { groupBy: 'kind' }, signal }),
      /** "Yes, it was me". Refused for this device (`SECURITY_EVENT_OWN_DEVICE`). */
      recognise: (clientId: string) => request<{ clientId: string; recognisedAt: string; recognisedEvents: number }>('POST', '/api/v1/auth/devices/{clientId}/recognise', { ...auth, params: { clientId } }),
      /** Confirm. Ends the device's sessions; refused for this device. */
      signOut: (clientId: string) => request<null>('DELETE', '/api/v1/auth/devices/{clientId}', { ...auth, params: { clientId } }),
      /** Confirm. One session; not this one. */
      endSession: (sessionId: string) => request<null>('DELETE', '/api/v1/auth/sessions/{sessionId}', { ...auth, params: { sessionId } }),
      /** Confirm. Every other session of ours; outside apps are left to Linked apps. */
      signOutOthers: () => request<{ revokedCount: number }>('POST', '/api/v1/auth/sessions/revoke-others', auth),
    },
    /** The security checkup's "Looks fine" for a linked app. */
    reviewLinkedApp: (clientId: string) => request<{ clientId: string; reviewedAt: string }>('POST', '/api/v1/me/linked-apps/{clientId}/reviewed', { ...auth, params: { clientId } }),
    /**
     * "Confirm it's you", started by Yahel Account and answered in the accounts app as the same account. Every answer
     * gives the shell path to go back to. An unknown, expired, used or another account's challenge answers
     * `CONFIRM_CHALLENGE_INVALID`.
     */
    confirm: {
      /** `returnPath`: `/u/<slot>/…`. `secondStep` leaves the password out, for a change while 2-Step is in effect. */
      start: (body: { returnPath: string; secondStep?: boolean }) => request<{ challengeId: string }>('POST', '/api/v1/me/confirm/challenges', { ...auth, body }),
      get: (id: string, signal?: AbortSignal) => request<ConfirmChallenge>('GET', '/api/v1/me/confirm/challenges/{id}', { ...auth, params: { id }, signal }),
      password: (id: string, password: string) => request<ConfirmPassed>('POST', '/api/v1/me/confirm/challenges/{id}/password', { ...auth, params: { id }, body: { password } }),
      passkeyBegin: (id: string) => request<PasskeyChallenge<WebAuthnRequestOptions>>('POST', '/api/v1/me/confirm/challenges/{id}/passkey/begin', { ...auth, params: { id } }),
      passkeyFinish: (id: string, body: PasskeyFinishBody<AuthenticationResponseJSON>) => request<ConfirmPassed>('POST', '/api/v1/me/confirm/challenges/{id}/passkey/finish', { ...auth, params: { id }, body }),
      totp: (id: string, code: string) => request<ConfirmPassed>('POST', '/api/v1/me/confirm/challenges/{id}/totp', { ...auth, params: { id }, body: { code } }),
      /** Texts a 6-digit code to the ready 2-Step phone. */
      smsSend: (id: string) => request<CodeSent>('POST', '/api/v1/me/confirm/challenges/{id}/sms/send', { ...auth, params: { id } }),
      sms: (id: string, code: string) => request<ConfirmPassed>('POST', '/api/v1/me/confirm/challenges/{id}/sms', { ...auth, params: { id }, body: { code } }),
      backupCode: (id: string, code: string) => request<ConfirmPassed>('POST', '/api/v1/me/confirm/challenges/{id}/backup-code', { ...auth, params: { id }, body: { code } }),
    },
  };
}

export type SecurityClient = ReturnType<typeof createSecurityClient>;
