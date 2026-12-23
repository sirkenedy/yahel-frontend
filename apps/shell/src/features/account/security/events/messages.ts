import type { SecurityEventKind } from '@yahel/api-client';
import type { SecurityPage } from '../security';

// One security event and securing the account (boards 63 to 67: Event, EventNotMe, EventPasskey, EventSecure,
// EventConfirmed, and Devices' NotMe) in the prototype's words (`mkEv`). The events' short titles are shared
// (`securityMessages.events`); what an event's own page says is here.

const someoneMayBeUsing = 'someone might be using your account.';

export const eventsMessages = {
  back: 'Security activity',
  today: 'Today',
  /** "9:47 PM · 12 December 2026", or "10:15 AM · Today". */
  when: (time: string, day: string) => `${time} · ${day}`,

  /** Each kind's heading and what it means if it wasn't the person, as `mkEv` words them. */
  detail: {
    new_sign_in: { heading: (device: string | null) => (device ? `New sign-in on ${device}` : 'New sign-in'), text: 'If this wasn’t you, someone else may know your password.' },
    password_changed: { heading: () => 'Your password was changed', text: 'If you didn’t change your password, someone else was using your account.' },
    two_step_on: { heading: () => '2-Step Verification was turned on', text: `If you didn’t turn it on, ${someoneMayBeUsing}` },
    two_step_off: { heading: () => '2-Step Verification was turned off', text: `If you didn’t turn it off, ${someoneMayBeUsing} Secure it now.` },
    passkey_added: { heading: () => 'New passkey added to your account', text: `If you didn’t add a passkey, ${someoneMayBeUsing}` },
    passkey_removed: { heading: () => 'A passkey was removed from your account', text: `If you didn’t remove it, ${someoneMayBeUsing}` },
    authenticator_added: { heading: () => 'Authenticator app added to your account', text: `If you didn’t add an authenticator, ${someoneMayBeUsing}` },
    authenticator_changed: { heading: () => 'Your authenticator app was changed', text: `If you didn’t change it, ${someoneMayBeUsing}` },
    authenticator_removed: { heading: () => 'Your authenticator app was removed', text: `If you didn’t remove it, ${someoneMayBeUsing}` },
    backup_codes_created: { heading: () => 'New backup codes were created', text: `If you didn’t create them, ${someoneMayBeUsing}` },
    two_step_phone_added: { heading: () => 'New 2-Step Verification phone added', text: `If you didn’t add this number, ${someoneMayBeUsing}` },
    two_step_phone_removed: { heading: () => 'A 2-Step Verification phone was removed', text: `If you didn’t remove it, ${someoneMayBeUsing}` },
    two_step_phone_first: { heading: () => 'Your first 2-Step Verification phone was changed', text: `If you didn’t change it, ${someoneMayBeUsing}` },
    recovery_email_changed: { heading: () => 'Your recovery email was changed', text: `If you didn’t change it, ${someoneMayBeUsing}` },
    recovery_phone_changed: { heading: () => 'Your recovery phone was changed', text: `If you didn’t change it, ${someoneMayBeUsing}` },
  } satisfies Record<SecurityEventKind, { heading: (device: string | null) => string; text: string }>,
  /** Added to a new sign-in's line while its device is still signed in elsewhere. */
  helpSignOut: 'We’ll help you sign this device out.',

  /** Where to manage what each kind changed, as the prototype's `MANAGE` names it. */
  manage: {
    new_sign_in: ['devices', 'Manage devices'],
    password_changed: ['password', 'Manage password'],
    two_step_on: ['two-step', 'Manage 2-Step Verification'],
    two_step_off: ['two-step', 'Manage 2-Step Verification'],
    passkey_added: ['passkeys', 'Manage passkeys'],
    passkey_removed: ['passkeys', 'Manage passkeys'],
    authenticator_added: ['two-step/authenticator', 'Manage authenticator'],
    authenticator_changed: ['two-step/authenticator', 'Manage authenticator'],
    authenticator_removed: ['two-step/authenticator', 'Manage authenticator'],
    backup_codes_created: ['two-step/backup-codes', 'Manage backup codes'],
    two_step_phone_added: ['two-step/phones', 'Manage 2-Step Verification phones'],
    two_step_phone_removed: ['two-step/phones', 'Manage 2-Step Verification phones'],
    two_step_phone_first: ['two-step/phones', 'Manage 2-Step Verification phones'],
    recovery_email_changed: ['recovery-email', 'Manage recovery email'],
    recovery_phone_changed: ['recovery-phone', 'Manage recovery phone'],
  } satisfies Record<SecurityEventKind, readonly [SecurityPage, string]>,

  thisDevice: 'This device',
  signedOut: 'Signed out',
  question: 'Do you recognise this activity?',
  no: 'No, secure account',
  yes: 'Yes, it was me',
  confirmed: 'You confirmed this was you. Thanks for checking.',
  thanks: 'Thanks for confirming.',
  ownDevice: 'This happened on the device you’re using now, so it can’t vouch for itself. Confirm it from another device you use.',
  securedHere: 'You secured your account after this activity.',
  securedGone: (device: string) => `We signed out ${device}. Change your password if you haven’t yet.`,
  notFoundTitle: 'This activity isn’t here',
  notFoundLede: 'It may be older than 28 days.',
  backToList: 'Back to Recent security activity',

  /** "No, secure …": the dialogs, and what is said on the way to the password. */
  secure: {
    title: 'Let’s secure your account',
    confirm: 'Sign out and continue',
    continue: 'Continue',
    pending: 'Securing…',
    otherDevice: (device: string) => [`We’ll sign out ${device} now`, 'Then you’ll change your password', 'Turn on 2-Step Verification after, so this can’t happen again'],
    otherDeviceNoPassword: (device: string) => [`We’ll sign out ${device} now`, 'Then you’ll check your passkeys and remove any you don’t recognise'],
    thisDevice: 'This happened on the device you’re using now, so someone may know your password or had this device. We’ll:',
    thisDevicePoints: (undo: string) => ['Sign you out everywhere else', 'Ask you to change your password', `Undo the change: ${undo}`],
    thisDevicePointsNoPassword: (undo: string) => ['Sign you out everywhere else', 'Ask you to check your passkeys', `Undo the change: ${undo}`],
    /** What the backend's secure takes back for each kind; a kind not here changes nothing but the sign-out. */
    undo: {
      passkey_added: 'remove the new passkey',
      authenticator_added: 'remove the authenticator',
      two_step_phone_added: 'remove the new phone number',
      recovery_phone_changed: 'put back your previous recovery phone',
      recovery_email_changed: 'put back your previous recovery email',
    } as Partial<Record<SecurityEventKind, string>>,
    undoNothing: 'check your recent changes',
    /** Added to another device's points when the event changed something the backend takes back. */
    otherDeviceUndo: (undo: string) => `We’ll undo the change: ${undo}`,
    signedOutDevice: (device: string) => `We signed out ${device}. Now change your password.`,
    signedOutDeviceNoPassword: (device: string) => `We signed out ${device}. Now check your passkeys.`,
    signedOutElsewhere: 'Signed out everywhere else. Now change your password.',
    signedOutElsewhereNoPassword: 'Signed out everywhere else. Now check your passkeys.',
    changePassword: 'Now change your password.',
    checkPasskeys: 'Now check your passkeys.',
    keptPasskey: 'We kept your passkey, as it’s how you sign in.',
  },
};
