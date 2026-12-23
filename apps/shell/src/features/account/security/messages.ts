import type { DeviceKind, SecurityEventKind } from '@yahel/api-client';

// Words for Security and sign-in shared by its pages, as the updated "Yahel Account" boards (19 to 79) and their prototype
// (`account/Account.dc.html`) word them; each area's own words are in its folder's `messages.ts`. Lines no board shows
// (a load that failed, a wait) follow the area's style.

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const securityMessages = {
  title: 'Security and sign-in',
  back: 'Back',
  loading: 'Getting your security settings…',
  loadFailedTitle: 'Your security settings couldn’t load',
  loadFailedLede: 'Check your connection, then try again.',
  tryAgain: 'Try again',
  close: 'Close',
  cancel: 'Cancel',
  next: 'Next',
  done: 'Done',
  save: 'Save',
  remove: 'Remove',
  failed: 'That didn’t go through. Check your connection and try again.',
  tooMany: 'Too many tries. Wait a few minutes, then try again.',
  confirmFailed: 'We couldn’t take you to confirm it’s you. Check your connection and try again.',
  confirming: 'Taking you to confirm it’s you…',
  checkThis: 'Check this',
  newTag: 'New',
  thisDevice: 'Your current session',
  unknownDevice: 'Unknown device',

  /** Security events, as the activity list, the overview and the checkup title them (prototype `mkEv`). */
  events: {
    title: (kind: SecurityEventKind, device: string | null) =>
      ({
        new_sign_in: device ? `New sign-in on ${device}` : 'New sign-in',
        password_changed: 'Password changed',
        two_step_on: '2-Step Verification turned on',
        two_step_off: '2-Step Verification turned off',
        passkey_added: 'Sign-in step added: Passkey',
        passkey_removed: 'Sign-in step removed: Passkey',
        authenticator_added: 'Sign-in step added: Authenticator',
        authenticator_changed: 'Sign-in step changed: Authenticator',
        authenticator_removed: 'Sign-in step removed: Authenticator',
        backup_codes_created: 'Backup codes created',
        two_step_phone_added: 'Sign-in step added: Phone number',
        two_step_phone_removed: 'Sign-in step removed: Phone number',
        two_step_phone_first: 'Sign-in step changed: Phone number',
        recovery_email_changed: 'Recovery email changed',
        recovery_phone_changed: 'Recovery phone changed',
      })[kind],
    when: (day: string, place: string | null) => [day, place].filter(Boolean).join(' · '),
  },

  /** Devices by kind, as the overview and Your devices head them. */
  deviceKinds: {
    sessions: (count: number, kind: DeviceKind, os: string | null) => {
      const where = { computer: os && /mac/i.test(os) ? 'Mac computer' : os && /windows/i.test(os) ? 'Windows computer' : 'computer', phone: os && /ios|iphone/i.test(os) ? 'iPhone(s)' : os && /android/i.test(os) ? 'Android phone' : 'phone', tablet: 'tablet' }[kind];
      return `${plural(count, 'session', 'sessions')} on ${where}`;
    },
  },

  overview: {
    recommendationsTitle: 'You have security recommendations',
    recommendationsText: (count: number) => `${plural(count, 'recommended action', 'recommended actions')} found in the security checkup`,
    allGoodTitle: 'Your account is protected',
    allGoodText: 'The security checkup found no recommended actions',
    activityTitle: 'Recent security activity',
    reviewActivity: 'Review security activity',
    newEvents: (count: number) => `${plural(count, 'event', 'events')} not opened yet`,
    noActivity: 'No security activity in the last 28 days',
    howTitle: 'How you sign in to Yahel',
    howLede: 'Your password is always the first step. Keep these up to date so you can always get into your account.',
    twoStep: '2-Step Verification',
    on: 'On',
    off: 'Off',
    passkeys: 'Passkeys and security keys',
    passkeysNone: 'Use your fingerprint, face or screen lock',
    passkeysCount: (count: number) => plural(count, 'passkey', 'passkeys'),
    password: 'Password',
    lastChanged: (day: string) => `Last changed ${day}`,
    noPassword: 'You sign in without a password',
    prompt: 'Yahel prompt',
    promptNone: 'Sign in on a phone to get prompts',
    authenticator: 'Authenticator',
    addAuthenticator: 'Add authenticator app',
    addedOn: (day: string) => `Added ${day}`,
    phones: '2-Step Verification phones',
    addPhone: 'Add a phone number',
    phonesList: (first: string, more: number) => (more ? `${first} and ${more} more` : first),
    backupCodes: 'Backup codes',
    getBackupCodes: 'Get backup codes',
    codesLeft: (count: number) => `${plural(count, 'code', 'codes')} left`,
    recoveryPhone: 'Recovery phone',
    addRecoveryPhone: 'Add a mobile phone number',
    recoveryEmail: 'Recovery email',
    addRecoveryEmail: 'Add a recovery email',
    verifyRecoveryEmail: (email: string) => `Verify ${email}`,
    devicesTitle: 'Your devices',
    devicesAside: 'Where you’re signed in',
    findDevice: 'Find a lost device',
    manageDevices: 'Manage all devices',
    devicesFailed: 'Your devices couldn’t load.',
    appsTitle: 'Your linked apps',
    appsAside: 'Keep track of the apps that use your Yahel Account',
    seeApps: 'See all linked apps',
    appsFailed: 'Your linked apps couldn’t load.',
    count: (count: number) => String(count),
  },

  /** The security checkup's recommendations: the one list the overview, the checkup and Home share. */
  recommendations: {
    verifyRecoveryEmail: { title: 'Verify your recovery email', text: (email: string) => `Confirm ${email} so we can reach you there`, action: 'Verify' },
    addRecoveryEmail: { title: 'Add a recovery email', text: 'We can email you if there’s unusual activity, or if you’re locked out', action: 'Add email' },
    addRecoveryPhone: { title: 'Add a recovery phone', text: 'We can text you a code if you’re ever locked out', action: 'Add phone' },
    verifyRecoveryPhone: { title: 'Add your recovery phone again', text: 'It was never checked. Save it again and you can use it straight away', action: 'Add phone' },
    turnOnTwoStep: { title: 'Turn on 2-Step Verification', text: 'Ask for a second step after your password', action: 'Turn on' },
    addPasskey: { title: 'Add a passkey', text: 'Sign in with your fingerprint, face or screen lock', action: 'Add passkey' },
    getBackupCodes: { title: 'Get new backup codes', text: (left: number) => `You have ${plural(left, 'backup code', 'backup codes')} left`, action: 'Get codes' },
    checkNewSignIns: { title: (count: number) => `${plural(count, 'new sign-in', 'new sign-ins')} to check`, text: 'Make sure it was you who signed in', action: 'Review' },
    reviewActivity: { title: (count: number) => `${plural(count, 'event', 'events')} to check`, text: 'Look over your recent security activity', action: 'Review' },
    reviewLinkedApps: { title: (count: number) => `${plural(count, 'app', 'apps')} to review`, text: 'Remove access from apps you no longer use or trust', action: 'Review' },
    count: (count: number) => plural(count, 'recommendation', 'recommendations'),
  },
};
