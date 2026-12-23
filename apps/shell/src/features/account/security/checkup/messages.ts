import { plural } from '../messages';

// The security checkup (boards 74 to 79: Checkup, CheckupDevices, CheckupActivity, CheckupApps, CheckupDone) and the
// prototype's words. The recommendations' own words are shared (`securityMessages.recommendations`).

export const checkupMessages = {
  back: 'Security checkup',
  title: (count: number) => (count ? `You have ${plural(count, 'recommended action', 'recommended actions')}` : 'No issues found'),
  lede: (count: number) => (count ? 'Finish these to protect your account. It takes a few minutes.' : 'Your account is protected. Come back in a few months, or when something changes.'),
  sectionsLabel: 'Security checkup',
  continue: 'Continue to your Yahel Account',
  loadFailedTitle: 'The security checkup couldn’t load',

  signIn: {
    title: 'Sign-in & recovery',
    todo: (count: number) => `Complete ${plural(count, 'recommended action', 'recommended actions')}`,
    ok: 'Your recovery details and second steps are set',
  },
  devices: {
    title: 'Your devices',
    toCheck: (count: number) => `${plural(count, 'new sign-in', 'new sign-ins')} to check`,
    ok: (sessions: number, kinds: number) => `${plural(sessions, 'session', 'sessions')} on ${plural(kinds, 'kind of device', 'kinds of device')}`,
    signedIn: 'You’re signed in on these devices.',
    whatIsASession: 'What’s a session?',
    sessionExplained: 'A session starts each time you sign in on a device or browser, and lasts until you sign out. One phone can have a session in each Yahel app.',
    lastActive: (when: string) => `Last active ${when}`,
    yes: 'Yes',
    noSignOut: 'No, sign out',
    signOut: 'Sign out',
    manageAll: 'Manage all devices',
  },
  activity: {
    title: 'Recent security activity',
    toCheck: (count: number) => `${plural(count, 'event', 'events')} to check`,
    ok: 'No problems found in the last 28 days',
    none: 'No activity in the last 28 days',
    empty: 'No security activity in the last 28 days.',
    seeAll: 'See all activity',
  },
  apps: {
    title: 'Your linked apps',
    risky: (count: number) => `${count} ${count === 1 ? 'app has' : 'apps have'} risky access`,
    withData: (count: number) => `${count} ${count === 1 ? 'app has' : 'apps have'} access to your data`,
    none: 'No apps have access to your data',
    intro: 'Remove access from apps you no longer use or trust.',
    empty: 'No apps have access to your data.',
    readsEmail: 'Can read all your email',
    about: (app: string) => `About ${app}`,
    looksFine: 'Looks fine',
    seeAll: 'See all linked apps',
  },
};
