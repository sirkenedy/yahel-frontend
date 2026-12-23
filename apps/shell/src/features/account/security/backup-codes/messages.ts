import { plural } from '../messages';

// Backup codes (boards 77 to 79: Codes, CodesList, CodesNew) and the prototype's words. The codes are shown once, when
// they are made (owner's decision): the server keeps them hashed, so the board's list with used codes crossed out can't
// be shown again.

export const backupCodesMessages = {
  title: 'Backup codes',
  intro: 'Print or save a list of one-time codes you can use to sign in if you lose your phone. Keep them somewhere safe but easy to reach.',
  get: 'Get backup codes',
  getting: 'Getting codes…',
  yours: 'Your backup codes',
  left: (count: number) => `${plural(count, 'backup code', 'backup codes')} left`,
  created: (when: string) => `Created ${when}`,
  justNow: 'just now',
  getNew: 'Get new codes',
  delete: 'Delete codes',
  newCodes: 'Your new backup codes',
  print: 'Print codes',
  download: 'Download codes',
  shownOnce: 'Each code works once. Save them now: you won’t see these codes again.',
  notShown: 'Codes are shown only once, when they’re made. If you’ve lost yours, get new codes.',
  newTitle: 'Get new backup codes?',
  newText: 'Your old codes stop working straight away. Save the new ones before you close the page.',
  deleteTitle: 'Delete your backup codes?',
  deleteText: 'None of your codes will work. If you lose your phone, you’ll need another second step to get in.',
  deleteConfirm: 'Delete',
  deleting: 'Deleting…',
  made: 'Backup codes created. Print or download them now.',
  renewed: 'New codes created. Your old codes no longer work.',
  deleted: 'Backup codes deleted.',
  fileName: 'yahel-backup-codes.txt',
  file: (email: string, codes: readonly string[]) => `Yahel backup codes for ${email}\nEach code works once.\n\n${codes.join('\n')}\n`,
};
