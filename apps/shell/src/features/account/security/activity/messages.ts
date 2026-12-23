// Recent security activity (boards 68 and 69: Activity, ActivityUnfam) and the prototype's words.

export const activityMessages = {
  title: 'Recent security activity',
  lede: 'Security activity and alerts from the last 28 days.',
  today: (day: string) => `Today · ${day}`,
  yesterday: (day: string) => `Yesterday · ${day}`,
  noneTitle: 'All quiet',
  noneText: 'No security activity or alerts in the last 28 days.',
  more: 'Show more activity',
  moreLoading: 'Getting more activity…',
  moreFailed: 'More activity couldn’t load.',
  unfamiliar: {
    open: 'See unfamiliar activity?',
    title: 'See something you don’t recognise?',
    text: 'Someone else might be using your account. We’ll walk you through securing it:',
    points: ['Sign out of devices you don’t know', 'Change your password', 'Check your recovery details and second steps'],
    confirm: 'Secure your account',
  },
};
