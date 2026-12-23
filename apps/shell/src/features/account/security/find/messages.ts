// Find your phone (boards 38 to 43: Find, FindCheck, FindLock, FindCall, FindOut, FindOp) and the prototype's words.

export const findMessages = {
  title: 'Find your phone',
  pickTitle: 'Select a phone or tablet',
  pickText: 'Then try a few simple steps, like locking the screen or signing out, to help you secure it. For your security, you may need to confirm it’s you after you pick one.',
  where: (place: string | null, when: string) => [place, when].filter(Boolean).join(' · '),
  lastSeen: (day: string) => `last seen ${day}`,
  noneTitle: 'No phones found',
  noneText: 'Sign in to a Yahel app on your phone, so you can find it here if you ever lose it.',
  lastSynced: (when: string) => `Last synced: ${when}`,
  syncedToday: (since: string) => `Today (${since})`,
  whatIsSynced: 'What does last synced mean?',
  syncedExplained: 'The last time this phone checked in with Yahel. Its location is approximate.',
  signedOut: 'Signed out of your Yahel Account',
  stepsLabel: 'Steps to find and secure your phone',
  done: 'done',
  notFoundTitle: 'This phone isn’t signed in to your account',
  notFoundText: 'It may have been signed out already.',
  backToList: 'Back to Find your phone',

  steps: {
    check: {
      title: 'Check recent security activity for suspicious changes',
      text: 'If you’re worried your phone was stolen, check your recent security activity for changes you don’t recognise, like a new password or a new phone number.',
      review: 'Review events',
    },
    lock: {
      title: (iphone: boolean) => `Find and lock your ${iphone ? 'iPhone' : 'phone'}`,
      iphoneText: 'Yahel can’t lock an iPhone for you. Use Find My on iCloud.com to see it on a map, play a sound, or put it in Lost Mode.',
      iphoneLink: 'Open iCloud.com',
      otherText: 'Yahel can’t ring, find or lock your phone yet. Use your phone maker’s find service to see it on a map, ring it, lock it or erase it.',
      otherLink: 'Open Find My Device',
    },
    call: {
      title: 'Try calling your phone',
      text: 'Call your number from another phone. If you can’t remember it, ask a friend or look it up in Yahel Contacts. Even on silent, it may light up or buzz nearby.',
    },
    out: {
      title: 'Sign out on your phone',
      textBefore: 'Sign out of your Yahel Account',
      textAfter: 'on your lost phone, so no one else can get into it. Yahel apps on the phone sign out within an hour.',
      signOut: 'Sign out',
      signingOut: 'Signing out…',
      signedOut: (device: string) => `You’re signed out on ${device}. Change your password if you think someone saw it.`,
      thisPhone: 'This is the phone you’re using now. To sign out here, use the menu under your profile picture.',
    },
    network: {
      title: 'Contact your network',
      text: 'Your mobile network can block your SIM, give you a new SIM with the same number, or forward your calls to another phone.',
      fraud: 'This also helps protect you from fraud, since whoever has your phone could use your texts to get into your other accounts or make costly calls.',
    },
  },
  noThanks: 'No, thanks',
  nextStep: 'Next step',
  finish: 'Done',
  finished: 'Good work. If your phone turns up, just sign in again.',
  newTab: 'opens in a new tab',
};
