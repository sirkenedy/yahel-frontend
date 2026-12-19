export const appAccessMessages = {
  pageTitle: (heading: string) => `${heading} · Yahel`,

  loading: 'Getting the app’s request…',
  expired: 'This sign-in link has expired. Go back to the app and try again.',
  expiredTitle: 'This sign-in link has expired',
  expiredLede: 'Go back to the app and try again.',
  unavailableTitle: 'This sign-in can’t open right now',
  notSignedIn: (app: string) => `You’re not signed in to ${app} yet`,
  tryAgain: 'Try again',
  blockedByAdmin: 'Your organisation hasn’t approved this app, so it can’t use your account.',

  checked: 'Checked by Yahel',
  notChecked: 'Not checked by Yahel',
  chipLabel: { before: 'Signed in as', after: '. Choose another account' },
  cancel: 'Cancel',
  continue: 'Continue',

  continueTo: 'to continue to ',
  chooserPolicy: {
    before: (app: string) => `Before you use ${app}, you can read its `,
    privacy: 'privacy policy',
    and: ' and ',
    terms: 'terms of service',
    after: '.',
  },

  signInHeading: 'Sign in to ',
  sharesIntro: (app: string) => `If you continue, Yahel shares this with ${app}:`,
  shareName: 'Your name and profile photo',
  shareEmail: (email: string) => `Your email address, ${email}`,
  shareLanguage: (language: string) => `Your language, ${language}`,
  signInFinePrint: {
    before: (app: string) => `It can’t read your mail, files or calendar. See ${app}’s `,
    middle: '. You can stop signing in with Yahel any time in your ',
    account: 'Yahel Account',
    after: '.',
  },

  wantsAccess: ' wants access to your Yahel Account',
  wantsMoreAccess: ' wants more access to your Yahel Account',
  chooseWhat: (app: string) => `Choose what ${app} can use`,
  willBeAbleTo: (app: string) => `${app} will be able to:`,
  selectAll: 'Select all',
  permissions: 'Permissions',
  newPermissions: 'New permissions',
  nothingTicked: (app: string) => `Nothing ticked. ${app} only gets your name, email address and photo, and some of its features may not work.`,
  alsoSees: (app: string) => `${app} will also see your name, email address and profile photo.`,
  alreadyHas: (app: string) => `${app} already has some access`,
  basicAccess: 'Your name, email address and profile photo',
  trustHeading: (app: string) => `Make sure you trust ${app}`,
  trust: {
    before: 'You may be sharing private information with this app. Read its ',
    middle: ' to see how it handles your data. You can see or remove its access any time in your ',
  },

  developer: 'Developer',
  website: 'Website',
  usingSince: 'Using Yahel since',
  checkedNote: 'Yahel checked who makes this app and how it uses the information it asks for.',
  notCheckedNote: 'Yahel hasn’t checked this app. Its developer has not asked for a review yet.',
  close: 'Close',
  newTab: 'opens in a new tab',

  signingIn: (app: string) => `Signing you in to ${app}`,
  signingInLede: 'Taking you back to the app. This only takes a moment.',
  goingBack: (app: string) => `Going back to ${app}`,
  goingBackLede: 'Nothing was shared.',

  unverifiedHeading: 'Yahel hasn’t checked this app',
  unverified: {
    asking: (app: string, example: string | null) => `${app} is asking for private information in your Yahel Account${example ? `, such as ${example}` : ''}. Yahel hasn’t checked who made it or how it handles your data. `,
    untilDeveloper: 'Until the developer, ',
    hasItChecked: ', has it checked, you shouldn’t use it.',
    noDeveloper: 'Until its developer has it checked, you shouldn’t use it.',
  },
  unverifiedWarning: 'Continue only if you know the developer and trust this app. Anyone can make an app that looks real to steal your information.',
  goUnsafe: (app: string) => `Go to ${app} (unsafe)`,
  advanced: 'Advanced',
  hideDetails: 'Hide details',
  backToSafety: 'Back to safety',

  blockedHeading: (organisation: string | null, app: string) => (organisation ? `Access blocked: ${organisation} hasn’t approved ${app}` : `Access blocked: your organisation hasn’t approved ${app}`),
  blockedLede: (organisation: string | null, app: string) =>
    `${organisation ?? 'Your organisation'} chooses which apps can use your work account. ${app} isn’t one of them yet, so it can’t see any of your information.`,
  errorCode: 'Error 400:',
  useAnotherAccount: 'Use another account',

  invalidHeading: 'Access blocked: this app’s request isn’t valid',
  invalidLede: 'You can’t sign in because this app sent a request Yahel doesn’t accept. Nothing was shared. Try again later, or contact the app’s developer.',
  invalidHint: 'If you made this app, open Error details.',
  errorDetails: 'Error details',
  errorExplained: {
    redirect_uri_mismatch: 'The address this app asked Yahel to send you back to isn’t one its developer registered. If you’re the developer, add it to the app’s redirect addresses.',
    invalid_client: 'Yahel doesn’t know this app, or it has been turned off. If you’re the developer, check the client_id the app sends.',
    other: 'Yahel couldn’t accept this request. If you’re the developer, check what the app sends to Yahel.',
  },
  clientIdLabel: 'client_id',
  redirectUriLabel: 'redirect_uri',
  requestDetails: 'Request details. The app’s developer wrote these; Yahel hasn’t checked them.',
};

/** Where an app's data goes, by the first part of a scope's name, for "such as your mail". */
export const productNouns: Record<string, string> = {
  mail: 'your mail',
  calendar: 'your calendar',
  drive: 'your files',
  contacts: 'your contacts',
};
