import type { ContentsValue, DirectorySharing, ProfileField, VisibilityValue } from '@yahel/api-client';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** "a", "a and b", "a, b and c". */
export const joinNames = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The profile switches, in the three groups the page draws them in. */
export const profileSections: readonly { name: string; items: readonly { key: ProfileField; label: string; about: string }[] }[] = [
  {
    name: 'About them',
    items: [
      { key: 'name', label: 'Name', about: 'First and last name' },
      { key: 'pron', label: 'Name pronunciation', about: 'How to say their name' },
      { key: 'photo', label: 'Profile photo', about: 'Shown across Yahel apps' },
      { key: 'gender', label: 'Gender', about: 'Shown on their profile if they add it' },
      { key: 'pronouns', label: 'Pronouns', about: 'They choose who sees them. Some countries have laws about gender expression, so think about people who travel.' },
    ],
  },
  {
    name: 'Personal',
    items: [
      { key: 'bday', label: 'Birthday', about: 'Date of birth' },
      { key: 'intro', label: 'Introduction', about: 'A short bio on their profile' },
      { key: 'other', label: 'Other personal details', about: 'Contact details, work history and more' },
    ],
  },
  {
    name: 'Work and discovery',
    items: [
      { key: 'loc', label: 'Work location', about: 'Building, floor or working remotely' },
      { key: 'disc', label: 'Profile discovery', about: 'Their own setting for who can find their profile' },
    ],
  },
];

/** Directory contents' two switches. */
export const contentsSections: readonly { name: string; items: readonly { key: keyof ContentsValue; label: string; about: string }[] }[] = [
  {
    name: 'Shown in the directory',
    items: [
      { key: 'groups', label: 'Groups', about: 'Groups people can find in the directory, Mail and Calendar' },
      { key: 'contacts', label: 'Shared contacts', about: 'Outside contacts an admin added for everyone' },
    ],
  },
];

const fieldLabel = Object.fromEntries([...profileSections, ...contentsSections].flatMap((section) => section.items.map((item) => [item.key, item.label]))) as Record<ProfileField | keyof ContentsValue, string>;

/** "Name pronunciation, birthday and work location", "Nothing". */
const profileList = (fields: readonly ProfileField[]) => (fields.length ? capital(joinNames(fields.map((field) => fieldLabel[field].toLowerCase()))) : 'Nothing');

const visibilityWords = (organisation: string): Record<VisibilityValue['mode'], string> => ({ none: 'No one', all: `Everyone in ${organisation}`, custom: 'A custom directory' });

export const directorySettingsMessages = {
  title: 'Directory settings',
  lede: (organisation: string) => `Choose what people in ${organisation} can see about each other, and what they can change about themselves.`,
  back: 'Directory settings',
  loading: 'Loading…',
  failedLoad: 'Directory settings didn’t load. Check your connection and try again.',
  tryAgain: 'Try again',
  close: 'Close',
  cancel: 'Cancel',
  savedFor: (name: string) => `Saved for ${name}. Takes effect within a few minutes.`,

  overview: {
    label: 'Directory settings',
    footnote: 'A unit’s setting applies to the units inside it too, unless one of them has its own. A security group’s setting beats the unit.',
    sharing: { title: 'Sharing', scope: 'Whole organisation', about: (organisation: string) => `How contact details are shared inside ${organisation} and with outside apps.`, key1: 'Contact sharing', key2: 'Outside apps can see' },
    profile: { title: 'Profile editing', scope: 'By unit or group', about: 'What people can change on their own profile.', key1: 'People can change' },
    visibility: { title: 'Visibility', scope: 'By unit', about: 'Who people in each unit can see in the directory.', key1: 'Who people see' },
    contents: { title: 'Directory contents', scope: 'By unit or group', about: 'Whether groups and shared contacts show up in the directory.', key1: 'Shown' },
    setDifferently: 'Set differently in',
    on: 'On',
    off: 'Off',
    nowhereElse: 'Nowhere else',
    elsewhere: (units: readonly string[], groups: number) => [...units, ...(groups ? [plural(groups, 'group', 'groups')] : [])].join(', '),
    profileList,
    contentsList: (value: ContentsValue) => (value.groups && value.contacts ? 'Groups and shared contacts' : value.groups ? 'Groups' : value.contacts ? 'Shared contacts' : 'Nothing'),
    visibilityWord: (value: VisibilityValue, organisation: string) => visibilityWords(organisation)[value.mode],
  },

  sharing: {
    title: 'Sharing',
    lede: (organisation: string) => `How contact details are shared inside ${organisation} and with outside apps. These apply to everyone: they can’t be set for one unit or group.`,
    contactSharing: 'Contact sharing',
    contactSharingAbout: (organisation: string) => `People see each other’s contact details in Mail, Calendar and Contacts. Nothing is shared outside ${organisation}.`,
    contactSharingSwitch: (organisation: string) => `Share contacts inside ${organisation}`,
    on: 'On',
    off: 'Off',
    addresses: 'Addresses people can see',
    addressOptions: [
      { value: 'all', label: 'Every address', about: 'Main address, aliases and other addresses' },
      { value: 'aliases', label: 'Aliases and other addresses', about: 'Their main address only if they have nothing else' },
      { value: 'primary', label: 'Main address only', about: 'Only the address they sign in with' },
      { value: 'own_domain', label: 'Addresses on their own domain only', about: 'Hides addresses on other domains you own' },
    ] satisfies readonly { value: DirectorySharing['addresses']; label: string; about: string }[],
    listing: 'What the Contacts directory lists',
    listingOptions: (organisation: string) =>
      [
        { value: 'people', label: 'People only', about: `Everyone with a ${organisation} account` },
        { value: 'shared_contacts', label: 'Shared contacts only', about: 'Outside contacts an admin added for everyone' },
        { value: 'people_and_shared_contacts', label: 'People and shared contacts', about: 'Both, in one list' },
      ] satisfies readonly { value: DirectorySharing['contactsDirectory']; label: string; about: string }[],
    outside: 'Outside apps',
    outsideAbout: 'What an app can see when someone signs in to it with their Yahel account and allows it.',
    outsideLabel: 'What outside apps can see',
    outsideOptions: (organisation: string) =>
      [
        { value: 'basic_profile', label: 'Their basic profile only', about: 'Name, photo and email address, so the sign-in works. Nobody else’s details are shared.' },
        { value: 'directory_and_basic_profile', label: 'Directory and basic profile', about: `Their basic profile, plus what they can see in the ${organisation} directory, including shared contacts.` },
      ] satisfies readonly { value: DirectorySharing['externalApps']; label: string; about: string }[],
    outsideWord: (value: DirectorySharing['externalApps']) => (value === 'basic_profile' ? 'Their basic profile only' : 'Directory and basic profile'),
    saved: 'Sharing saved. It takes effect within a few minutes.',
  },

  scoped: {
    profile: { title: 'Profile editing', lede: 'What people can change on their own profile. Admins can always change everything.' },
    contents: { title: 'Directory contents', lede: 'Whether groups and shared contacts show up when people search the directory in Mail, Calendar and Contacts.' },
    visibility: { title: 'Visibility', lede: 'Who people in each unit can find in the directory, in Mail, Calendar and Contacts. Admins can always see everyone.' },
  },

  appliesTo: {
    label: 'Applies to',
    tabs: 'Applies to',
    units: 'Units',
    groups: 'Groups',
    users: 'Users',
    kindUnit: 'Unit',
    kindGroup: 'Group',
    kindUser: 'User',
    change: 'Change',
    chooseGroup: 'Choose a group',
    findUser: 'Find a user',
    searchUnits: 'Search units',
    unitsTree: 'Organisational units',
    unitsFound: 'Matching units',
    toggleUnit: (name: string, isOpen: boolean) => (isOpen ? `Hide units inside ${name}` : `Show units inside ${name}`),
    noUnits: 'No units match.',
    ownMark: 'Different from the unit above',
    ownMarkGuests: (organisation: string) => `Different from ${organisation} (Guests start with their own setting)`,
    addGroup: 'Add a security group',
    groupsFound: 'Matching groups',
    security: 'Security',
    notSecurity: 'Not a security group.',
    makeOne: 'Make it one',
    add: (name: string) => `Add ${name}`,
    added: (name: string) => `${name} is already added`,
    noGroups: 'No groups match.',
    groupsEmpty: 'No groups have a setting yet. Search above to add one.',
    priority: 'Priority',
    dragHint: 'Drag to reorder',
    priorityList: 'Groups, highest priority first',
    reorder: (name: string, priority: number) => `Reorder ${name}, priority ${priority}. Drag, or use the up and down arrow keys.`,
    remove: (name: string) => `Remove ${name}`,
    set: 'Set',
    notSet: 'Not set yet',
    searchUsers: 'Search for a user',
    usersFound: 'Matching users',
    noUsers: 'No users match.',
    clearUser: (name: string) => `Clear ${name}`,
    usersHelp: 'You can see what applies to one user. To change it, change their unit or a group.',
    searching: 'Searching',
    formerMember: 'Former member',
  },

  card: {
    topLevel: 'Top level',
    differentFrom: (parent: string) => `Different from ${parent}`,
    sameAs: (source: string) => `Same as ${source}`,
    priorityOf: (priority: number, total: number) => `Priority ${priority} of ${total}`,
    notSet: 'Not set yet',
    viewOnly: 'View only',
    from: (name: string) => `From ${name}`,
    guestDefault: 'the guest default',
    builtInDefault: 'the default',
    introTop: (organisation: string) => `Everyone in ${organisation} gets this, unless their unit or a group sets something different.`,
    introOwn: (unit: string) => `${unit} has its own setting. Units inside it follow it.`,
    introFollows: (source: string, unit: string) => `Follows ${source}. Change anything and ${unit} gets its own setting.`,
    introGroup: (several: boolean) => `Members get this, whatever their unit says.${several ? ' If someone is in more than one group here, the higher one wins.' : ''}`,
    introGroupNotSet: (organisation: string) => `Starts from ${organisation}’s setting. Save to give members this setting, whatever their unit says.`,
    introUserProfile: (first: string) => `What ${first} can change on their profile. To change it, open the group or unit it comes from.`,
    introUserContents: (first: string) => `What ${first} sees in the directory. To change it, open the group or unit it comes from.`,
    introGuests: (organisation: string) => `Guests always have their own setting. Nothing you set for ${organisation} reaches them.`,
    introGuestsContents: (organisation: string) => `What guests can find in the directory. Nothing you set for ${organisation} reaches them.`,
    guestsNote: 'Guests aren’t covered by this. They have their own setting, and start with nothing shown.',
    openGuests: 'Open Guests',
    useParent: (parent: string) => `Use ${parent}’s setting`,
    removeSetting: 'Remove setting',
    canChange: 'Can change',
    cantChange: 'Can’t change',
    shown: 'Shown',
    hidden: 'Hidden',
    switchProfile: (label: string) => `Let people change ${label}`,
    switchContents: (label: string) => `Show ${label}`,
    changed: 'Changed',
    pickGroup: 'Choose a group',
    pickGroupText: 'Choose a group to see or change its setting.',
    noGroups: 'No groups yet',
    noGroupsText: 'Add a security group to give its members a different setting from their unit.',
    lookUp: 'Look someone up',
    lookUpProfile: 'Search for a user to see what they can change on their profile, and which unit or group decides it.',
    lookUpContents: 'Search for a user to see what shows up in their directory, and which unit or group decides it.',
  },

  why: {
    title: 'Why this applies',
    applies: 'Applies',
    open: 'Open',
    openStep: (name: string) => `Open ${name}`,
    group: (name: string) => `Group: ${name}`,
    unit: (name: string) => `Unit: ${name}`,
    groupWins: (priority: number) => `Priority ${priority}, their highest group with a setting. Groups come before units.`,
    groupLoses: (higher: string) => `Also has a setting, but ${higher} is higher.`,
    groupNotSet: 'Added, but not set yet, so it’s skipped.',
    unitNone: 'No setting of its own. It follows the unit above.',
    unitOwn: 'Their own unit has its own setting.',
    unitNearest: 'The nearest unit above them with a setting.',
    unitLosesToGroup: 'Has a setting, but a group wins.',
    unitLosesToUnit: 'Has a setting, but a unit nearer to them wins.',
    guestsNone: 'No setting stored yet. Guests never follow the organisation.',
    defaultGuest: 'Guest default',
    defaultGuestDetail: 'Guests get this until the Guests unit has its own setting.',
    defaultAll: 'Default',
    defaultAllDetail: 'Nothing above sets it, so the built-in setting applies.',
  },

  save: {
    label: 'Unsaved changes',
    count: (count: number) => plural(count, 'unsaved change', 'unsaved changes'),
    willOwn: (unit: string) => `${unit} will get its own setting`,
    notSet: 'Not set yet · save to apply it to members',
    save: 'Save',
    saveFor: (name: string) => `Save for ${name}`,
    discard: 'Discard',
    saving: 'Saving…',
  },

  leave: {
    title: 'Discard unsaved changes?',
    switches: 'You changed some switches but didn’t save them.',
    visibility: (unit: string) => `You changed who people in ${unit} can find but didn’t save it.`,
    sharing: 'You changed how contacts are shared but didn’t save it.',
    keep: 'Keep editing',
    discard: 'Discard',
  },

  inherit: {
    title: (parent: string, unit: string) => `Use ${parent}’s setting for ${unit}?`,
    text: (unit: string, parent: string, hasSubUnits: boolean, changes: boolean) => `${unit} will follow ${parent} again${hasSubUnits ? ', and so will the units inside it' : ''}.${changes ? ' For people there, this changes:' : ''}`,
    same: 'The settings are the same, so nothing changes for anyone.',
    confirm: (parent: string) => `Use ${parent}’s setting`,
    done: (unit: string, parent: string) => `${unit} follows ${parent} again.`,
    whoTheyFind: 'Who they can find',
    directory: (name: string) => `Directory: ${name}`,
    from: (value: string) => `Was ${value}`,
    to: (value: string) => `now ${value}`,
  },

  unset: {
    title: (group: string) => `Remove ${group}’s setting?`,
    text: (group: string, members: number, changes: boolean) =>
      `${group} comes off the priority list. Its ${members} ${members === 1 ? 'member gets' : 'members get'} their unit’s setting again, or the next group they’re in.${changes ? ' This changes:' : ' Nobody’s setting changes.'}`,
    change: (label: string, people: number) => `${label} · ${plural(people, 'person', 'people')}`,
    confirm: 'Remove setting',
    done: (group: string) => `${group} removed. Its members get their unit’s setting, or their next group’s.`,
  },

  groups: {
    added: (group: string, priority: number) => `${group} added at priority ${priority}. Choose its setting and save.`,
    moved: (group: string, priority: number) => `${group} is now priority ${priority}.`,
    makeTitle: (group: string) => `Make ${group} a security group?`,
    makeText: 'Its members stay; outside members aren’t allowed in security groups. You can’t undo this.',
    makeConfirm: 'Make it a security group',
    made: (group: string) => `${group} is now a security group. You can add it.`,
  },

  visibility: {
    sharingOffTitle: 'Contact sharing is off',
    sharingOffText: (organisation: string) => `Nobody can find anyone in the directory until it’s on, whatever you choose here. It applies to all of ${organisation}.`,
    turnOn: 'Turn it on',
    turnOnTitle: (organisation: string) => `Turn on contact sharing for ${organisation}?`,
    turnOnText: 'People will be able to find each other in the directory.',
    turnOnConfirm: 'Turn it on',
    turnedOn: (organisation: string) => `Contact sharing is on for ${organisation}.`,
    whoTheyFind: 'Who they can find',
    modes: (unit: string, organisation: string) =>
      [
        { value: 'none', label: 'No one', about: `People in ${unit} can’t find anyone in the directory.` },
        { value: 'all', label: `Everyone in ${organisation}`, about: 'They can find everyone whose contact details are shared.' },
        { value: 'custom', label: 'Only people in a custom directory', about: 'They can find members of the groups you choose, and no one else.' },
      ] satisfies readonly { value: VisibilityValue['mode']; label: string; about: string }[],
    introGuests: 'Guests start with their own setting: they can’t find anyone until you choose otherwise.',
    introTop: (organisation: string) => `Who everyone in ${organisation} can find in Mail, Calendar and Contacts, unless their unit has its own setting.`,
    introFollows: (source: string, unit: string) => `Follows ${source}. Change it and ${unit} gets its own setting.`,
    words: visibilityWords,
    directory: 'Directory',
    chooseDirectory: 'Choose a directory',
    directories: 'Directories',
    searchDirectories: 'Search directories',
    searchCount: (count: number) => `Search ${plural(count, 'directory', 'directories')}`,
    noMatch: (query: string) => `No directory matches “${query}”.`,
    createNew: 'Create new directory',
    createNamed: (name: string) => `Create “${name}”`,
    usedBy: (units: readonly string[]) => `Used by ${joinNames(units)}`,
    editDirectory: 'Edit directory',
    deleteDirectory: 'Delete',
    deleteDirectoryLabel: (name: string) => `Delete ${name}`,
    needDirectory: 'Choose a directory, or create one, to save this setting.',
  },

  form: {
    newTitle: 'New directory',
    editTitle: 'Edit directory',
    name: 'Name',
    count: (length: number, limit: number) => `${length} / ${limit}`,
    namePlaceholder: 'For example, Lagos leadership',
    groups: 'Groups people can find',
    groupsPlaceholder: 'Search groups',
    groupsFound: 'Matching groups',
    removeGroup: (name: string) => `Remove ${name}`,
    addPrefix: 'Add',
    noGroups: 'No groups match.',
    onlySecurity: 'Only security groups can be in a directory.',
    notSecurity: 'Not a security group',
    usedByWarning: (units: readonly string[]) => `Used by ${joinNames(units)}; this changes it for them too.`,
    nameMissing: 'Give the directory a name.',
    groupsMissing: 'Add at least one group.',
    nameTaken: 'A directory with that name already exists.',
    limit: (limit: number) => `You have ${limit} directories, the most an organisation can have. Delete one you don’t use first.`,
    create: 'Create directory',
    creating: 'Creating…',
    save: 'Save directory',
    saving: 'Saving…',
    created: (name: string) => `${name} created and chosen. Save to apply it.`,
    updated: (name: string) => `${name} updated.`,
  },

  remove: {
    title: (name: string) => `Delete ${name}?`,
    text: 'No unit uses it, so nobody’s directory changes.',
    blockedTitle: (name: string) => `Can’t delete ${name} yet`,
    blockedText: (units: readonly string[]) => `${joinNames(units)} ${units.length > 1 ? 'use' : 'uses'} it. Choose another setting for ${units.length > 1 ? 'them' : 'it'} first, then delete it.`,
    confirm: 'Delete',
    done: (name: string) => `${name} deleted.`,
  },

  failed: {
    offline: 'You’re offline. Check your connection and try again.',
    server: 'Something went wrong. Try again.',
    forbidden: 'You can’t change this. Only admins can.',
    secondStep: 'This change needs your second step. Sign in again with your second step, then try again.',
    gone: 'That isn’t there any more. It may have been removed. Reload and try again.',
    notSecurity: 'Only security groups can have a setting. Make it a security group first.',
    securityBlocked: 'This group has outside members or lets them join, so it can’t be a security group. Remove them in Groups first.',
    busy: 'Too many changes at once. Wait a moment and try again.',
    guestsFixed: 'Guests always have their own setting, so they can’t follow another unit’s.',
    orderChanged: 'Someone else changed the order meanwhile. This is the order now; move the group again.',
    invalid: 'That didn’t work. Check what you chose and try again.',
  },
};

/** The words for one field's value: "Can change", "Hidden". */
export const fieldValueWord = (contents: boolean, on: boolean) => {
  const c = directorySettingsMessages.card;
  if (contents) return on ? c.shown : c.hidden;
  return on ? c.canChange : c.cantChange;
};

export const fieldLabelOf = (field: string) => fieldLabel[field as ProfileField] ?? field;
