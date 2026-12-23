// The Yahel prompt (boards 64 and 65: Prompt, PromptNone) and the prototype's words. There is no Yahel phone app yet, so
// no phone gets prompts (`prompt-phones` is always empty): the page shows board 65, with "Get the Yahel app" (owner's
// decision).

export const promptMessages = {
  title: 'Yahel prompt',
  intro: ['When you sign in on a new device, Yahel can send a prompt to every phone where you’re already signed in. Tap ', 'Yes', ' to confirm it’s you. Nothing to type.'] as const,
  stopPrompts: 'To stop prompts on a phone, sign out of Yahel on that phone.',
  signedIn: 'You’re signed in on these phones, so they can get prompts.',
  devices: 'Your Yahel prompt devices',
  manageDevices: 'Manage devices',
  noneTitle: 'No phones can get prompts yet',
  noneText: 'Sign in to a Yahel app, like Yahel Mail, on your phone. It shows up here straight away.',
  getApp: 'Get the Yahel app',
  appTitle: 'Get the Yahel app',
  appText: 'The Yahel apps for phones aren’t out yet. Once they are, sign in on your phone and it shows up here.',
};
