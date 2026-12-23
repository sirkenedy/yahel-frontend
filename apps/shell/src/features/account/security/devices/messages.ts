import type { DeviceFamily } from '../security';

// Your devices and one device (boards 34 to 37: Devices, Device, Session, NotMe) and the prototype's words.

export const devicesMessages = {
  title: 'Your devices',
  lede: 'You’re signed in on these devices, or have been in the last 28 days. One device can have more than one session.',
  whatIsASession: 'What’s a session?',
  sessionExplained: 'A session starts each time you sign in on a browser or app, and lasts until you sign out. So one phone can have a session in Safari and another in Yahel Mail.',
  newSignIn: 'New sign-in. Was this you?',
  inactiveFor: (days: number) => `Inactive for more than ${days} days`,
  /** The browsers and apps after the first two: "Chrome, Yahel Drive… +2". */
  moreApps: (shown: string, more: number) => `${shown}… +${more}`,
  emptyTitle: 'No devices yet',
  emptyLede: 'Devices you sign in on show up here.',
  loadFailedTitle: 'Your devices couldn’t load',
  /** A kind of device, for a model the browser didn't report. */
  families: { mac: 'Mac computer', windows: 'Windows computer', computer: 'computer', iphone: 'iPhone', android: 'Android phone', phone: 'phone', tablet: 'tablet' } satisfies Record<DeviceFamily, string>,

  device: {
    unknown: 'Unknown device',
    wasThisYou: 'Was this you?',
    someone: (system: string | null, place: string | null, day: string) =>
      `Someone signed in on ${system ? `a ${system} device` : 'a device'}${place ? ` in ${place}` : ''} on ${day}.`,
    no: 'No, secure my account',
    yes: 'Yes, it was me',
    remembered: 'Thanks. We’ll remember this device.',
    rememberedName: (name: string) => `Thanks. We’ll remember ${name}.`,
    ownDevice: 'You’re using this device now, so it can’t vouch for itself. Check it from another device you use.',
    firstSignIn: (day: string) => `First sign-in: ${day}`,
    now: 'Now',
    at: (day: string, time: string) => `${day}, ${time}`,
    signOut: 'Sign out',
    findDevice: 'Find device',
    notRecognised: 'Don’t recognise something?',
    current: 'This is the device you’re using now. To sign out here, use the menu under your profile picture.',
    recentActivity: 'Recent activity',
    howWorkedOut: 'How locations and times are worked out',
    workedOut: 'Locations are approximate, based on the device’s internet address. Times are when Yahel last heard from the device.',
    appsTitle: 'Browsers, apps and services',
    appsNote: 'Browsers, apps and services with some access to your account on this device.',
    model: (model: string) => `Model: ${model}`,
    unknownModel: (kind: string) => `Unknown ${kind}`,
    notFoundTitle: 'This device isn’t signed in to your account',
    notFoundLede: 'It may have been signed out already.',
    backToList: 'Back to Your devices',
  },

  signOut: {
    title: (name: string) => `Sign out of ${name}?`,
    text: 'All Yahel apps on this device will sign out within an hour. You can sign in again any time.',
    confirm: 'Sign out',
    pending: 'Signing out…',
    done: (name: string) => `Signed out of ${name}.`,
  },
};
