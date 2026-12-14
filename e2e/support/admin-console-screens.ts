import type { Page } from '@playwright/test';
import type { Screen } from './accounts-screens';
import { settled } from './accounts-screens';
import { openAdminConsole } from './admin-console';
import type { AdminConsoleOptions } from './admin-console';
import { audiences, deletedPeople, groups, ifeGuest, northwind, people, units } from './admin-console-fixtures';
import { bankIds, boardIds, csvUpload } from './admin-resources';

/** Opens a console page as Amara and hands it over once its heading is `heading`, its data has loaded and its entrance has finished. */
const consolePage = (name: string, path: string, heading: string | RegExp, options: AdminConsoleOptions = {}, then?: (page: Page) => Promise<void>): Screen => ({
  name: `admin console ${name}`,
  open: async (page: Page) => {
    await openAdminConsole(page, path, options);
    await page.getByRole('heading', { level: 1, name: heading }).waitFor();
    await page.locator('.ws-skeleton').first().waitFor({ state: 'detached' });
    if (then) await then(page);
    await settled(page);
  },
});

/** Ticks two people on the Users list, as the Selected board does. */
const tickTwo = async (page: Page) => {
  for (const name of ['Kofi Mensah', 'Tunde Bakare']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  // Ticking scrolls the rows into view; the board shows the page from its top.
  await page.evaluate(() => window.scrollTo(0, 0));
};

// --- resources ---
const resourceUpload = (path: string, title: string) =>
  consolePage(`${title}, checked`, path, 'Buildings and resources', {}, async (page) => {
    const dialog = page.getByRole('dialog', { name: title });
    const file = title.endsWith('resources')
      ? `Resource ID,Name,Building ID,Kind,Floor,Capacity\n${boardIds.lagoon},Lagoon,LOS-HQ,meeting_space,Floor 2,10\n,Creek,LOS-HQ,meeting_space,Floor 2,6\n,Mezz,LOS-HQ,meeting_space,4,4\n`
      : 'Building ID,Name,Floors,City,State,Country\nABV-WS2,Wuse 2,"Ground floor,Floor 1",Abuja,FC,Nigeria\n,Kumasi office,Ground floor,Kumasi,,Ghana\n';
    await dialog.getByLabel('CSV file').setInputFiles(csvUpload('list.csv', file));
    await dialog.getByRole('list', { name: 'Rows in the file' }).waitFor();
  });

/** Buildings and resources: each tab, both organisations, the forms, the picker, the uploads and the phone's sheets. */
const resourcesScreens: Screen[] = [
  consolePage('resources', '/resources', 'Buildings and resources'),
  consolePage('resources, first visit', '/resources', 'Buildings and resources', { resources: 'empty' }),
  consolePage('resources, one building and a floor', `/resources?b=${boardIds.hq}`, 'Buildings and resources'),
  consolePage('resources, row actions', '/resources', 'Buildings and resources', {}, async (page) => {
    await page.getByRole('button', { name: 'Lagoon actions' }).click();
    await page.getByRole('menu').waitFor();
  }),
  consolePage('resources, thirty buildings', '/resources', 'Buildings and resources', { resources: 'bank' }),
  consolePage('resources, not in a building', '/resources?others=true', 'Buildings and resources', { resources: 'bank' }),
  consolePage('resource, equipment in no building', `/resources/${bankIds.van}`, 'Delivery van', { resources: 'bank' }),
  consolePage('resources, building picker', '/resources', 'Buildings and resources', { resources: 'bank' }, async (page) => {
    await page.getByRole('button', { name: /^Building:/ }).click();
    const picker = page.getByRole('dialog', { name: 'Choose buildings' });
    await picker.getByRole('button', { name: 'Show states in Nigeria' }).click();
    await picker.getByRole('checkbox', { name: 'All of Lagos' }).click();
  }),
  consolePage('buildings', '/resources?tab=buildings', 'Buildings and resources'),
  consolePage('buildings, missing address', '/resources?tab=buildings', 'Buildings and resources', { resourcesMissingAddress: true }),
  consolePage('buildings, thirty', '/resources?tab=buildings', 'Buildings and resources', { resources: 'bank' }),
  consolePage('add a building', '/resources?tab=buildings&open=building', 'Buildings and resources', {}, async (page) => {
    const dialog = page.getByRole('dialog', { name: 'Add a building' });
    await dialog.getByRole('button', { name: 'Add building' }).click();
    await dialog.getByRole('button', { name: 'Add street address and map pin' }).click();
  }),
  consolePage('features', '/resources?tab=features', 'Buildings and resources'),
  consolePage('insights', '/resources?tab=insights', 'Buildings and resources'),
  consolePage('room settings', '/resources?tab=settings', 'Buildings and resources'),
  resourceUpload('/resources?open=upload-resources', 'Upload a list of resources'),
  resourceUpload('/resources?tab=buildings&open=upload-buildings', 'Upload a list of buildings'),
  consolePage('add a resource, problems to fix', '/resources/create', 'Add a resource', {}, async (page) => {
    await page.getByRole('button', { name: 'Add resource' }).click();
    await page.getByText('Add how many people it seats.').waitFor();
    // Pressing the button scrolls a feature chip under the sticky bar; the board shows the form from its top.
    await page.evaluate(() => window.scrollTo(0, 0));
  }),
  consolePage('resource page', `/resources/${boardIds.lagoon}`, 'Lagoon'),
  consolePage('resource, edit details', `/resources/${boardIds.lagoon}?edit=true`, 'Lagoon', {}, async (page) => {
    await page.getByRole('dialog', { name: 'Edit Lagoon' }).getByRole('textbox', { name: 'Capacity' }).waitFor();
  }),
  consolePage('resource, add people or domains', `/resources/${boardIds.lagoon}`, 'Lagoon', {}, async (page) => {
    await page.getByRole('button', { name: 'Add people or domains' }).click();
    await page.getByRole('textbox', { name: 'Email addresses or domains' }).fill('partner.example, nonsense');
  }),
  consolePage('resource, delete', `/resources/${boardIds.lagoon}`, 'Lagoon', {}, async (page) => {
    await page.getByRole('button', { name: 'Delete resource' }).click();
    await page.getByRole('alertdialog', { name: 'Delete Lagoon?' }).waitFor();
  }),
  consolePage('add a resource, features picker', '/resources/create', 'Add a resource', { resources: 'bank' }, async (page) => {
    await page.getByRole('button', { name: 'Add features' }).click();
    const picker = page.getByRole('dialog', { name: 'Choose features' });
    await picker.getByRole('button', { name: /^Video conferencing/ }).click();
    await picker.getByRole('checkbox', { name: /^Air conditioning/ }).click();
  }),
  consolePage('add a resource, features picker searched', '/resources/create', 'Add a resource', { resources: 'bank' }, async (page) => {
    await page.getByRole('button', { name: 'Add features' }).click();
    await page.getByRole('dialog', { name: 'Choose features' }).getByRole('searchbox', { name: 'Find a feature' }).fill('screen');
  }),
  consolePage('room settings, rooms picker', '/resources?tab=settings', 'Buildings and resources', { resources: 'bank' }, async (page) => {
    await page.getByRole('button', { name: 'Choose rooms' }).click();
    const picker = page.getByRole('dialog', { name: 'Choose rooms that never release' });
    await picker.getByRole('searchbox', { name: 'Find a room or building' }).fill('marina');
    await picker.getByRole('checkbox', { name: /^Niger/ }).click();
  }),
  consolePage('features, thirty', '/resources?tab=features', 'Buildings and resources', { resources: 'bank' }, async (page) => {
    await page.getByRole('navigation', { name: 'Pagination' }).waitFor();
  }),
  consolePage('features, nothing matches', '/resources?tab=features', 'Buildings and resources', { resources: 'bank' }, async (page) => {
    await page.getByRole('searchbox', { name: 'Find a feature' }).fill('zzz');
    await page.getByRole('button', { name: 'Clear search and filters' }).waitFor();
  }),
];
// --- end resources ---

/** The Users list in each state its boards draw. */
const usersScreens: Screen[] = [
  consolePage('users', '/users', 'Users'),
  consolePage('users, invited', '/users?status=invited', 'Users'),
  consolePage('users, no match', '/users?q=zainab', 'Users'),
  consolePage('users, in the design team', `/users?units=${units.design._id}`, 'Users'),
  consolePage('users, several units', `/users?units=${units.design._id},${units.guests._id}&pick=several`, 'Users'),
  consolePage('users, units open', '/users', 'Users', {}, async (page) => {
    const show = page.getByRole('button', { name: 'Show units' });
    if (await show.isVisible()) await show.click();
    await page.getByRole('radiogroup', { name: 'Unit tree' }).waitFor();
  }),
  consolePage('users, people selected', '/users', 'Users', {}, tickTwo),
  consolePage('users, refused', '/users', 'Users', { bulkRefusals: [{ memberId: people.tunde._id, code: 'VALIDATION_ERROR' }] }, async (page) => {
    await tickTwo(page);
    await page.getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click();
    await page.getByRole('alert').filter({ hasText: '1 of 2 changed' }).waitFor();
  }),
];

/** Every step of Home's setup available, `done` of them finished, as on the Home boards. */
const setupOf = (...done: string[]) => (['account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail'] as const).map((id) => ({ id, available: true, done: done.includes(id) }));

/** Waits two frames so a dialog's entrance has started and `settled` can wait it out. */
const twoFrames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const kofiPage = `/users/${people.kofi._id}`;
const kofiSecurityPage = `${kofiPage}?tab=security`;
/** The Security tab has its own requests: its keys and devices are listed once they come. */
export const securityLoaded = async (page: Page) => {
  await page.getByText('Passkey on iPhone').waitFor();
  await page.getByText('Chrome on Mac').waitFor();
};

/**
 * Screens with a menu or dialog open. React Aria's visually hidden "Dismiss" buttons at the edges of each popover
 * and dismissable dialog are not touch targets, and the layout check skips them (`e2e/support/touch-targets.ts`).
 */
const overlayScreens: Screen[] = [
  consolePage('users, move to unit', '/users', 'Users', {}, async (page) => {
    await tickTwo(page);
    await page.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Design team' }).waitFor();
  }),
  consolePage('users, download', '/users', 'Users', {}, async (page) => {
    await tickTwo(page);
    await page.getByRole('button', { name: 'Download' }).click();
    await page.getByRole('dialog', { name: 'Download people' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('users, more', '/users', 'Users', {}, async (page) => {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: /Recently deleted/ }).waitFor();
  }),
  consolePage('users, recently deleted', '/users', 'Users', {}, async (page) => {
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: /Recently deleted/ }).click();
    await page.getByRole('dialog', { name: 'Recently deleted' }).getByRole('button', { name: 'Restore' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, edit details', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('button', { name: 'Edit name and address' }).click();
    await page.getByRole('dialog', { name: 'Edit Kofi’s details' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, addresses', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('region', { name: 'Addresses', exact: true }).getByRole('button', { name: 'Manage' }).click();
    await page.getByRole('dialog', { name: 'Addresses for Kofi' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, backup codes', kofiSecurityPage, 'Kofi Mensah', {}, async (page) => {
    await securityLoaded(page);
    await page.getByRole('button', { name: 'Get backup codes' }).click();
    await page.getByRole('alertdialog', { name: 'Get new backup codes for Kofi?' }).getByRole('button', { name: 'Get new codes' }).click();
    await page.getByRole('dialog', { name: 'Backup codes for Kofi' }).getByRole('list', { name: 'Backup codes' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, recovery details', kofiSecurityPage, 'Kofi Mensah', {}, async (page) => {
    await securityLoaded(page);
    await page.getByRole('button', { name: 'Edit recovery details' }).click();
    await page.getByRole('dialog', { name: 'Recovery details for Kofi' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, confirm new backup codes', kofiSecurityPage, 'Kofi Mensah', {}, async (page) => {
    await securityLoaded(page);
    await page.getByRole('button', { name: 'Get backup codes' }).click();
    await page.getByRole('alertdialog', { name: 'Get new backup codes for Kofi?' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, remove a key', kofiSecurityPage, 'Kofi Mensah', {}, async (page) => {
    await securityLoaded(page);
    await page.getByRole('button', { name: 'Remove YubiKey 5' }).click();
    await page.getByRole('alertdialog', { name: 'Remove YubiKey 5?' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, reset password', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name: 'Reset password' }).click();
    await page.getByRole('dialog', { name: 'Reset Kofi’s password' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, delete or archive', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('button', { name: 'Remove user' }).click();
    await page.getByRole('dialog', { name: 'Kofi Mensah' }).getByRole('button', { name: 'Continue to delete' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, delete', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('button', { name: 'Remove user' }).click();
    await page.getByRole('button', { name: 'Continue to delete' }).click();
    await page.getByRole('dialog', { name: 'Kofi Mensah' }).getByRole('button', { name: 'Delete Kofi' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, being deleted', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('button', { name: 'Remove user' }).click();
    await page.getByRole('button', { name: 'Continue to delete' }).click();
    await page.getByRole('checkbox', { name: /^I understand Kofi’s account/ }).check();
    await page.getByRole('button', { name: 'Delete Kofi' }).click();
    await page.getByRole('dialog', { name: 'Kofi Mensah' }).getByRole('button', { name: 'Undo' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('person, deleted', `/users/${deletedPeople.emeka._id}`, 'Emeka Obi', { members: [...Object.values(people), deletedPeople.emeka] }, async (page) => {
    await page.getByRole('region', { name: 'Emeka was deleted' }).waitFor();
  }),
];

// Each module's screens, in its own section, so parallel changes don't touch the same lines.
// --- groups ---
const support = `/groups/${groups[3]!._id}`;
const finance = `/groups/${groups[4]!._id}`;
const design = `/groups/${groups[2]!._id}`;
/** The group page's head has loaded once its quick actions show. */
const groupLoaded = (then?: (page: Page) => Promise<void>) => async (page: Page) => {
  await page.getByRole('toolbar', { name: 'Quick actions' }).waitFor();
  if (then) await then(page);
};
const openGroupDialog = (button: string, dialog: string | RegExp) =>
  groupLoaded(async (page) => {
    await page.getByRole('button', { name: button, exact: true }).first().click();
    await page.getByRole(/^Delete|^Make/.test(button) || button === 'Remove' ? 'alertdialog' : 'dialog', { name: dialog }).waitFor();
    await twoFrames(page);
  });
const fillDetails = async (page: Page) => {
  await page.getByRole('textbox', { name: 'Group name' }).fill('Field marketers');
  await page.getByRole('textbox', { name: 'Group address' }).fill('field-marketers');
  await page.getByRole('button', { name: 'Next: access' }).click();
  await page.getByRole('radiogroup', { name: 'Access type' }).waitFor();
};
const groupsScreens: Screen[] = [
  consolePage('groups', '/groups', 'Groups', {}, async (page) => {
    await page.getByRole('table', { name: 'Groups' }).getByText('Support', { exact: true }).waitFor();
  }),
  consolePage('groups, security', '/groups?filter=security', 'Groups'),
  consolePage('groups, no match', '/groups?q=zz', 'Groups', {}, async (page) => {
    await page.getByText('No groups match “zz”').waitFor();
  }),
  consolePage('groups, row actions', '/groups', 'Groups', {}, async (page) => {
    await page.getByRole('button', { name: 'Actions for Support' }).click();
    await page.getByRole('menuitem', { name: 'Delete group' }).waitFor();
  }),
  consolePage('create group', '/groups/create', 'Create a group'),
  consolePage('create group, problems', '/groups/create', 'Create a group', {}, async (page) => {
    await page.getByRole('textbox', { name: 'Group address' }).fill('support');
    await page.getByRole('button', { name: 'Next: access' }).click();
    await page.getByText('Give the group a name.').waitFor();
  }),
  consolePage('create group, access', '/groups/create', 'Create a group', {}, fillDetails),
  consolePage('create group, ready', '/groups/create', 'Create a group', {}, async (page) => {
    await fillDetails(page);
    await page.getByRole('button', { name: 'Create group' }).click();
    await page.getByRole('heading', { level: 1, name: 'Field marketers is ready' }).waitFor();
  }),
  consolePage('group', support, 'Support', {}, groupLoaded()),
  consolePage('group, security', finance, 'Finance', {}, groupLoaded()),
  consolePage('group, members', `${support}?tab=members`, 'Support', {}, groupLoaded(async (page) => {
    await page.getByRole('list', { name: 'Members' }).waitFor();
  })),
  consolePage('group, access', `${support}?tab=access`, 'Support', {}, groupLoaded()),
  consolePage('group, editing access', `${support}?tab=access&edit=true`, 'Support', {}, groupLoaded(async (page) => {
    await page.getByRole('radiogroup', { name: 'Access type' }).waitFor();
  })),
  consolePage('group, rename', support, 'Support', {}, openGroupDialog('Rename group', 'Rename group')),
  consolePage('group, add members', `${support}?dialog=add`, 'Support', {}, groupLoaded(async (page) => {
    await page.getByRole('dialog', { name: 'Add members to Support' }).waitFor();
    await twoFrames(page);
  })),
  consolePage('group, upload a list', `${support}?dialog=upload`, 'Support', {}, groupLoaded(async (page) => {
    await page.getByRole('dialog', { name: 'Upload a list of members' }).waitFor();
    await twoFrames(page);
  })),
  consolePage('group, email delivery', `${support}?tab=members`, 'Support', {}, groupLoaded(async (page) => {
    await page.getByRole('button', { name: 'Email delivery for Amara Okafor' }).click();
    await page.getByRole('dialog', { name: 'Email delivery for Amara' }).waitFor();
    await twoFrames(page);
  })),
  consolePage('group, make security', design, 'Design', {}, openGroupDialog('Make it a security group', 'Make Design a security group?')),
  consolePage('group, security blocked', support, 'Support', {}, openGroupDialog('Make it a security group', 'Make Support a security group?')),
  consolePage('group, delete', support, 'Support', {}, openGroupDialog('Delete group', 'Delete Support?')),
  consolePage('inspect groups', '/groups/inspect', 'Inspect groups'),
  consolePage('inspect groups, results', `/groups/inspect?group=${groups[3]!._id}`, 'Inspect groups', {}, async (page) => {
    await page.getByRole('button', { name: 'List members' }).click();
    await page.getByText('4 people in Support').waitFor();
  }),
];
// --- end groups ---
// --- target-audiences ---
const managersPage = `/audiences/${audiences.managers._id}`;
/** Junior employees, just made: no members and not used yet, as the audience-page boards draw it. */
const juniorOptions: AdminConsoleOptions = { audiences: [...Object.values(audiences), { ...audiences.managers, _id: '64f000000000000000000a03', name: 'Junior employees', description: 'Everyone below level 5', usedIn: [] }] };
const managersDialog = (button: string, dialog: string | RegExp, role: 'dialog' | 'alertdialog' = 'dialog') => async (page: Page) => {
  await page.getByRole('toolbar', { name: 'Audience actions' }).getByRole('button', { name: button }).click();
  await page.getByRole(role, { name: dialog }).waitFor();
  await twoFrames(page);
};
const audiencesScreens: Screen[] = [
  consolePage('target audiences', '/audiences', 'Target audiences'),
  consolePage('target audiences, row actions', '/audiences', 'Target audiences', {}, async (page) => {
    await page.getByRole('button', { name: 'Team managers actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit details' }).waitFor();
  }),
  consolePage('create target audience', '/audiences/create', 'Create a target audience'),
  consolePage('target audience created', '/audiences/create', 'Create a target audience', {}, async (page) => {
    await page.getByRole('textbox', { name: 'Name' }).fill('Junior employees');
    await page.getByRole('textbox', { name: 'Description' }).fill('Everyone below level 5');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('heading', { level: 1, name: 'Junior employees is ready' }).waitFor();
  }),
  consolePage('target audience', managersPage, 'Team managers'),
  consolePage('target audience, no members', '/audiences/64f000000000000000000a03', 'Junior employees', juniorOptions),
  consolePage('target audience, members selected', managersPage, 'Team managers', {}, async (page) => {
    for (const name of ['Kofi Mensah', 'Design']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    await page.getByRole('toolbar', { name: 'Selected members' }).waitFor();
  }),
  consolePage('target audience, edit', managersPage, 'Team managers', {}, managersDialog('Edit details', 'Edit Team managers')),
  consolePage('target audience, add members', managersPage, 'Team managers', {}, async (page) => {
    await managersDialog('Add members', 'Add members to Team managers')(page);
    await page.getByRole('checkbox', { name: /Amara Okafor/ }).waitFor();
  }),
  consolePage('target audience, can’t delete', managersPage, 'Team managers', {}, managersDialog('Delete', 'Can’t delete Team managers yet', 'alertdialog')),
  consolePage('target audience, delete', '/audiences/64f000000000000000000a03', 'Junior employees', juniorOptions, managersDialog('Delete', 'Delete Junior employees?', 'alertdialog')),
];
// --- end target-audiences ---
// --- units ---
const unitsList = (page: Page) => page.getByRole('list', { name: 'Organisational units' });
const unitAction = async (page: Page, unit: string, action: string) => {
  await unitsList(page).getByRole('listitem').filter({ has: page.getByText(unit, { exact: true }) }).getByRole('button', { name: `${unit} actions` }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${action}`) }).click();
};
const peopleOfDesign = async (page: Page) => {
  await unitAction(page, 'Design team', 'People in this unit');
  await page.getByRole('dialog', { name: 'People in Design team' }).getByRole('list', { name: 'People in Design team' }).waitFor();
};
const pickBothInDesign = async (page: Page) => {
  await peopleOfDesign(page);
  await page.getByRole('checkbox', { name: 'Select everyone in Design team' }).check();
};
const chooseForBoth = async (page: Page) => {
  await pickBothInDesign(page);
  await page.getByRole('button', { name: 'Move to another unit' }).click();
  await page.getByRole('dialog', { name: 'Move 2 people to…' }).getByRole('radio', { name: /^Lagos office/ }).click();
};
const emptyUnit = { _id: '64f000000000000000000304', tenantId: northwind.tenantId, name: 'Media unit', path: '/lagos/design/media', parentId: units.design._id, isGuest: false, memberCount: 0 };
const unitsScreens: Screen[] = [
  consolePage('organisational units', '/units', 'Organisational units'),
  consolePage('units, row actions', '/units', 'Organisational units', {}, async (page) => {
    await unitsList(page).getByRole('button', { name: 'Lagos office actions' }).click();
    await page.getByRole('menuitem', { name: /^Add a sub-unit/ }).waitFor();
  }),
  consolePage('units, search', '/units', 'Organisational units', {}, async (page) => {
    await page.getByRole('searchbox', { name: 'Search units' }).fill('des');
    await page.getByText('1 unit matches “des”').waitFor();
  }),
  consolePage('create unit', '/units', 'Organisational units', {}, async (page) => {
    await page.getByRole('button', { name: 'Create unit' }).click();
    await page.getByRole('dialog', { name: 'Create an organisational unit' }).waitFor();
  }),
  consolePage('create unit, choose where', '/units', 'Organisational units', {}, async (page) => {
    await page.getByRole('button', { name: 'Create unit' }).click();
    await page.getByRole('button', { name: 'Change where the unit goes' }).click();
    await page.getByRole('dialog', { name: 'Choose where it goes' }).waitFor();
  }),
  consolePage('create unit, name taken', '/units', 'Organisational units', {}, async (page) => {
    await page.getByRole('button', { name: 'Create unit' }).click();
    const dialog = page.getByRole('dialog', { name: 'Create an organisational unit' });
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Lagos office');
    await dialog.getByRole('button', { name: 'Create unit' }).click();
    await dialog.getByText('Pick a different name.', { exact: false }).waitFor();
  }),
  consolePage('edit unit', '/units', 'Organisational units', {}, async (page) => {
    await unitAction(page, 'Design team', 'Edit details');
    await page.getByRole('dialog', { name: 'Edit Design team' }).waitFor();
  }),
  consolePage('move unit, choose a place', '/units', 'Organisational units', { units: [...Object.values(units), emptyUnit] }, async (page) => {
    await unitAction(page, 'Media unit', 'Move');
    await page.getByRole('dialog', { name: 'Move Media unit' }).getByRole('radio', { name: /^Northwind Studio/ }).click();
  }),
  consolePage('move unit, check changes', '/units', 'Organisational units', { units: [...Object.values(units), emptyUnit] }, async (page) => {
    await unitAction(page, 'Media unit', 'Move');
    const dialog = page.getByRole('dialog', { name: 'Move Media unit' });
    await dialog.getByRole('radio', { name: /^Northwind Studio/ }).click();
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('dialog', { name: 'Move Media unit to Northwind Studio?' }).waitFor();
  }),
  consolePage('delete unit', '/units', 'Organisational units', { units: [...Object.values(units), emptyUnit] }, async (page) => {
    await unitAction(page, 'Media unit', 'Delete');
    await page.getByRole('alertdialog', { name: 'Delete Media unit?' }).waitFor();
  }),
  consolePage('can’t delete unit', '/units', 'Organisational units', {}, async (page) => {
    await unitAction(page, 'Lagos office', 'Delete');
    await page.getByRole('alertdialog', { name: 'Can’t delete Lagos office yet' }).waitFor();
  }),
  consolePage('people in a unit', '/units', 'Organisational units', {}, peopleOfDesign),
  consolePage('people in a unit, selected', '/units', 'Organisational units', {}, pickBothInDesign),
  consolePage('people in a unit, choose where', '/units', 'Organisational units', {}, chooseForBoth),
  consolePage('people in a unit, confirm the move', '/units', 'Organisational units', {}, async (page) => {
    await chooseForBoth(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('dialog', { name: 'Move 2 people to Lagos office?' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('people in a unit, unit empty', '/units', 'Organisational units', {}, async (page) => {
    await unitAction(page, 'Design team', 'Delete');
    await page.getByRole('button', { name: 'Move people' }).click();
    await page.getByRole('checkbox', { name: 'Select everyone in Design team' }).check();
    await page.getByRole('button', { name: 'Move to another unit' }).click();
    await page.getByRole('radio', { name: /^Lagos office/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Move 2 people' }).click();
    await page.getByText('No one is in Design team now').waitFor();
    await twoFrames(page);
  }),
];
// --- end units ---
// --- members unit move ---
const pickDesignTeam = async (page: Page) => {
  await page.getByRole('button', { name: 'Unit: Lagos office. Change unit' }).click();
  await page.getByRole('dialog', { name: 'Move Kofi to another unit' }).getByRole('radio', { name: /^Design team/ }).click();
};
const unitMoveScreens: Screen[] = [
  consolePage('person, change unit', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await pickDesignTeam(page);
    await twoFrames(page);
  }),
  consolePage('person, confirm unit change', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await pickDesignTeam(page);
    await page.getByRole('button', { name: 'Move to Design team' }).click();
    await page.getByRole('dialog', { name: 'Move Kofi Mensah to Design team?' }).waitFor();
    await twoFrames(page);
  }),
  consolePage('users, confirm bulk move', '/users', 'Users', {}, async (page) => {
    for (const name of ['Tunde Bakare', 'Priya Nair']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Move to unit' }).click();
    await page.getByRole('menuitem', { name: 'Lagos office' }).click();
    await page.getByRole('dialog', { name: 'Move 2 people to Lagos office?' }).waitFor();
    await twoFrames(page);
  }),
];
// --- end members unit move ---
// --- member groups ---
const memberGroupsScreens: Screen[] = [
  consolePage('person, groups', kofiPage, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('region', { name: 'Groups', exact: true }).getByRole('button', { name: 'Manage' }).click();
    await page.getByRole('dialog', { name: 'Groups for Kofi' }).getByRole('checkbox', { name: /^Everyone/ }).waitFor();
    await twoFrames(page);
  }),
];
// --- end member groups ---

// --- users row actions ---
const usersRowScreens: Screen[] = [
  consolePage('users, row actions', '/users', 'Users', {}, async (page) => {
    await page.getByRole('button', { name: 'More actions for Kofi Mensah' }).click();
    await page.getByRole('menu').waitFor();
    await twoFrames(page);
  }),
  consolePage('users, add selected to a group', '/users', 'Users', {}, async (page) => {
    await tickTwo(page);
    await page.getByRole('toolbar', { name: 'Actions for the selected people' }).getByRole('button', { name: 'Add to group' }).click();
    await page.getByRole('menu').waitFor();
    await twoFrames(page);
  }),
  consolePage('users, people added', '/users/add', 'Add people', {}, async (page) => {
    await page.getByRole('textbox', { name: 'First name, row 1' }).fill('Femi');
    await page.getByRole('textbox', { name: 'Send sign-in details to, row 1' }).fill('femi.a@mail.example');
    await page.getByRole('textbox', { name: 'First name, row 2' }).fill('Kwame');
    await page.getByRole('button', { name: 'Add 2 people' }).click();
    await page.getByRole('heading', { level: 1, name: '2 people added' }).waitFor();
  }),
];
// --- end users row actions ---
// --- guests ---
/** The Guests board's two guests: Chidi, active, and Ife, invited and not named yet. */
const withGuests: AdminConsoleOptions = { members: [...Object.values(people), ifeGuest] };
const inviting = async (page: Page, addresses: string) => {
  await page.getByRole('button', { name: 'Invite guests' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Invite guests' });
  await dialog.getByRole('textbox', { name: 'Email addresses' }).fill(addresses);
  await dialog.getByRole('textbox', { name: 'Email addresses' }).press('Enter');
  await twoFrames(page);
  return dialog;
};
const guestsScreens: Screen[] = [
  consolePage('guests', '/guests', 'Guests', withGuests),
  consolePage('guests, none yet', '/guests', 'Guests', { members: Object.values(people).filter((one) => one.type !== 'guest') }),
  consolePage('guests, invite', '/guests', 'Guests', withGuests, async (page) => {
    await inviting(page, 'ada@client.example femi@acme.example');
  }),
  consolePage('guests, invite, addresses that can’t be invited', '/guests', 'Guests', withGuests, async (page) => {
    await inviting(page, `ada@client.example tunde@${northwind.domain} ola`);
  }),
  consolePage('guests, row actions', '/guests', 'Guests', withGuests, async (page) => {
    await page.getByRole('button', { name: 'More actions for ife.balogun@studio.example' }).click();
    await page.getByRole('menu').waitFor();
    await twoFrames(page);
  }),
  consolePage('guests, selected', '/guests', 'Guests', withGuests, async (page) => {
    for (const name of ['Chidi Eze', 'ife.balogun@studio.example']) await page.getByRole('checkbox', { name: `Select ${name}` }).check();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('toolbar', { name: 'Actions for the selected guests' }).waitFor();
  }),
  consolePage('guests, download', '/guests', 'Guests', withGuests, async (page) => {
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    await page.getByRole('dialog', { name: 'Download guests' }).getByText('2 guests, every status').waitFor();
    await twoFrames(page);
  }),
];
// --- end guests ---
// --- directory settings ---
const ds: AdminConsoleOptions = { directorySettings: 'board' };
/** "Applies to": the panel on a wide screen, the sheet its button opens on a narrow one. */
const appliesTo = async (page: Page) => {
  const button = page.getByRole('button', { name: /^Applies to:/ });
  if (await button.isVisible()) {
    await button.click();
    return page.getByRole('dialog', { name: 'Applies to' });
  }
  return page.getByRole('complementary', { name: 'Applies to' });
};
const closeSheet = async (page: Page) => {
  const sheet = page.getByRole('dialog', { name: 'Applies to' });
  if (await sheet.isVisible()) await sheet.getByRole('button', { name: 'Close' }).click();
};
const dsCard = (page: Page) => page.locator('.ds-setting-card');
const flip = (page: Page, name: string) => page.getByRole('switch', { name, exact: true }).click();
const choose = (page: Page, name: string) => dsCard(page).getByRole('radio', { name: new RegExp(`^${name}`) }).click();
const dirs = (title: string, path: string, then?: (page: Page) => Promise<void>, options: AdminConsoleOptions = ds) => consolePage(`directory settings: ${title}`, `/directory-settings${path}`, /./, options, then);

/** Directory settings: the overview, Sharing, and each per-unit page in the states the boards draw. */
const directorySettingsScreens: Screen[] = [
  dirs('overview', ''),
  dirs('sharing', '/sharing'),
  dirs('sharing, unsaved', '/sharing', async (page) => {
    await flip(page, 'Share contacts inside Northwind Studio');
    await page.getByRole('radio', { name: /^Main address only/ }).click();
  }),
  dirs('profile editing, top level', '/profile-editing'),
  dirs('profile editing, applies to', '/profile-editing', async (page) => {
    await appliesTo(page);
  }),
  dirs('profile editing, unit unsaved', `/profile-editing?unit=${units.lagos._id}`, async (page) => {
    await flip(page, 'Let people change Other personal details');
  }),
  dirs('profile editing, use the parent’s setting', `/profile-editing?unit=${units.lagos._id}`, async (page) => {
    await flip(page, 'Let people change Other personal details');
    await page.getByRole('button', { name: 'Save for Lagos office' }).click();
    await dsCard(page).getByRole('button', { name: 'Use Northwind Studio’s setting' }).click();
    await page.getByRole('alertdialog', { name: /^Use Northwind Studio’s setting/ }).getByRole('listitem').first().waitFor();
  }),
  dirs('profile editing, unit search', '/profile-editing', async (page) => {
    await (await appliesTo(page)).getByRole('searchbox', { name: 'Search units' }).fill('des');
  }),
  dirs('profile editing, add a group', '/profile-editing?tab=groups', async (page) => {
    const panel = await appliesTo(page);
    await panel.getByRole('searchbox', { name: 'Add a security group' }).fill('n');
    await panel.getByRole('list', { name: 'Matching groups' }).getByRole('listitem').first().waitFor();
  }),
  dirs('profile editing, a group', `/profile-editing?tab=groups&group=${groups[4]!._id}`),
  dirs('profile editing, users', '/profile-editing?tab=users'),
  dirs('profile editing, one user', `/profile-editing?tab=users&user=${people.kofi._id}`, async (page) => {
    await page.getByRole('region', { name: 'Why this applies' }).waitFor();
  }),
  dirs('profile editing, discard question', `/profile-editing?unit=${units.lagos._id}`, async (page) => {
    await flip(page, 'Let people change Birthday');
    await (await appliesTo(page)).getByRole('radio', { name: /^Guests/ }).click();
    await page.getByRole('alertdialog', { name: 'Discard unsaved changes?' }).waitFor();
  }),
  dirs('profile editing, make it one', '/profile-editing?tab=groups', async (page) => {
    const panel = await appliesTo(page);
    await panel.getByRole('searchbox', { name: 'Add a security group' }).fill('every');
    await panel.getByRole('button', { name: 'Make it one' }).click();
    await page.getByRole('alertdialog', { name: 'Make Everyone a security group?' }).waitFor();
  }),
  dirs('visibility, top level', '/visibility'),
  dirs('visibility, guests', `/visibility?unit=${units.guests._id}`),
  dirs('visibility, turn it on', '/visibility', async (page) => {
    await dsCard(page).getByRole('button', { name: 'Turn it on' }).click();
    await page.getByRole('alertdialog', { name: /^Turn on contact sharing/ }).waitFor();
  }),
  dirs('visibility, directory list', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('listbox', { name: 'Directories' }).waitFor();
  }),
  dirs('visibility, no matching directory', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('searchbox', { name: 'Search directories' }).fill('Design leads');
  }),
  dirs('visibility, new directory with a problem', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('button', { name: 'Create new directory' }).click();
    await dsCard(page).getByRole('button', { name: 'Create directory' }).click();
    await dsCard(page).getByRole('alert').waitFor();
  }),
  dirs('visibility, new directory filled in', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('button', { name: 'Create new directory' }).click();
    await dsCard(page).getByRole('textbox', { name: 'Name' }).fill('Design leads');
    await dsCard(page).getByRole('searchbox', { name: 'Groups people can find' }).fill('fin');
    await dsCard(page).getByRole('button', { name: /^Add Finance/ }).click();
    await dsCard(page).getByRole('searchbox', { name: 'Groups people can find' }).fill('des');
    await dsCard(page).getByRole('list', { name: 'Matching groups' }).waitFor();
  }),
  dirs('visibility, directory chosen', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('option', { name: /^Client-facing teams/ }).click();
  }),
  dirs('visibility, edit a directory in use', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('option', { name: /^Client-facing teams/ }).click();
    await page.getByRole('button', { name: 'Save for Design team' }).click();
    await dsCard(page).getByText('Different from Lagos office').waitFor();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await dsCard(page).getByRole('button', { name: 'Edit directory' }).click();
    await dsCard(page).getByRole('note').filter({ hasText: 'Used by' }).waitFor();
    // Opening the form scrolls it into view on the next frame; the check reads the page from its top, as the other screens do.
    await page.evaluate(async () => {
      for (let i = 0; i < 3; i += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
      window.scrollTo(0, 0);
    });
  }),
  dirs('visibility, directory in use', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('option', { name: /^Client-facing teams/ }).click();
    await page.getByRole('button', { name: 'Save for Design team' }).click();
    await dsCard(page).getByText('Different from Lagos office').waitFor();
    await page.getByRole('button', { name: 'Dismiss' }).click();
    await dsCard(page).getByRole('button', { name: 'Delete Client-facing teams' }).click();
    await page.getByRole('alertdialog', { name: 'Can’t delete Client-facing teams yet' }).waitFor();
  }),
  dirs('visibility, no directories yet', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('heading', { name: 'New directory' }).waitFor();
  }, { directorySettings: 'empty' }),
  dirs('visibility, a hundred directories', `/visibility?unit=${units.design._id}`, async (page) => {
    await choose(page, 'Only people in a custom directory');
    await dsCard(page).getByRole('listbox', { name: 'Directories' }).waitFor();
  }, { directorySettings: 'bank' }),
  dirs('directory contents, top level', '/contents'),
  dirs('directory contents, guests', `/contents?unit=${units.guests._id}`),
  dirs('directory contents, nested unit unsaved', `/contents?unit=${units.design._id}`, async (page) => {
    await flip(page, 'Show Shared contacts');
  }),
  dirs('directory contents, one user', `/contents?tab=users&user=${people.amara._id}`, async (page) => {
    await page.getByRole('region', { name: 'Why this applies' }).waitFor();
  }),
  dirs('directory contents, a group unsaved', `/contents?tab=groups&group=${groups[4]!._id}`, async (page) => {
    await flip(page, 'Show Shared contacts');
  }),
  dirs('directory contents, remove a group’s setting', `/contents?tab=groups&group=${groups[4]!._id}`, async (page) => {
    await dsCard(page).getByRole('button', { name: 'Remove setting' }).click();
    await page.getByRole('alertdialog', { name: 'Remove Finance’s setting?' }).getByRole('listitem').first().waitFor();
  }),
  dirs('directory contents, no groups', `/contents?tab=groups&group=${groups[4]!._id}`, async (page) => {
    await dsCard(page).getByRole('button', { name: 'Remove setting' }).click();
    await page.getByRole('alertdialog', { name: 'Remove Finance’s setting?' }).getByRole('button', { name: 'Remove setting' }).click();
    await page.getByText('No groups yet').waitFor();
    await closeSheet(page);
  }),
  dirs('profile editing, thirty units', '/profile-editing', async (page) => {
    await appliesTo(page);
  }, { directorySettings: 'bank' }),
];

/** The Directory settings screens also checked at 200% text and right to left. */
export const directorySettingsLayoutScreens = directorySettingsScreens;
// --- end directory settings ---

/**
 * The Admin console's screens in the accessibility and layout checks (`quality.spec.ts`), signed in as Amara with
 * Northwind Studio's six people (`admin-console-fixtures.ts`). A screen joins once it passes on every project.
 */
export const adminConsoleScreens: Screen[] = [
  consolePage('home', '/', 'Welcome, Amara'),
  consolePage('home, setup to do', '/', 'Welcome, Amara', { setup: setupOf('account', 'add_team') }),
  consolePage('home, setup complete', '/', 'Welcome, Amara', { setup: setupOf('account', 'verify_domain', 'switch_on_mail', 'add_team', 'protect_mail') }),
  consolePage('home, trial ended', '/', 'Welcome, Amara', { billing: { status: 'trial_ended', trial: { plan: 'business', startedAt: null, endsAt: null, daysLeft: 0, ended: true, convertedAt: null } } }),
  consolePage('home, account menu open', '/', 'Welcome, Amara', {}, async (page) => {
    await page.getByRole('button', { name: /^Account: / }).click();
    await page.getByRole('dialog', { name: 'Accounts' }).waitFor();
  }),
  // On a desktop the menu folds to its icons; on a phone or tablet it opens as a drawer.
  consolePage('home, menu toggled', '/', 'Welcome, Amara', {}, async (page) => {
    await page.getByRole('button', { name: /^(Hide menu|Show menu)$/ }).first().click();
  }),
  consolePage('home, menu footer hidden', '/', 'Welcome, Amara', {}, async (page) => {
    const hide = page.getByRole('button', { name: 'Hide upgrade, feedback and legal links' });
    if (!(await hide.isVisible())) await page.getByRole('button', { name: 'Show menu' }).click();
    await hide.click();
  }),
  consolePage('billing', '/billing', 'Billing'),
  consolePage('start your free trial', '/', 'Billing', { billing: { status: 'none', trial: { plan: null, startedAt: null, endsAt: null, daysLeft: null, ended: false, convertedAt: null } }, subscriptionRequired: ['/v1/admin/dashboard', '/v1/admin/domains'] }),
  ...usersScreens,
  consolePage('person', `/users/${people.kofi._id}`, 'Kofi Mensah'),
  consolePage('person, invited', `/users/${people.tunde._id}`, 'Tunde Bakare'),
  consolePage('person, suspended', `/users/${people.ngozi._id}`, 'Ngozi Adeyemi'),
  consolePage('person, guest', `/users/${people.chidi._id}`, 'Chidi Eze'),
  consolePage('person, yourself', `/users/${people.amara._id}`, 'Amara Okafor'),
  consolePage('person, security', `/users/${people.kofi._id}?tab=security`, 'Kofi Mensah', {}, securityLoaded),
  consolePage('person, security, guest', `/users/${people.chidi._id}?tab=security`, 'Chidi Eze', {}, async (page) => {
    await page.getByText('Chidi signs in with their own Yahel account', { exact: false }).first().waitFor();
  }),
  consolePage('person, activity', `/users/${people.kofi._id}?tab=activity`, 'Kofi Mensah'),
  consolePage('add people', '/users/add', 'Add people'),
  consolePage('add people, done', '/users/add', 'Add people', {}, async (page) => {
    await page.getByRole('textbox', { name: 'First name, row 1' }).fill('Femi');
    await page.getByRole('textbox', { name: 'Last name, row 1' }).fill('Adebayo');
    await page.getByRole('button', { name: 'Add 1 person' }).click();
    await page.getByRole('heading', { level: 1, name: '1 person added' }).waitFor();
  }),
  consolePage('person, sign out everywhere', `/users/${people.kofi._id}`, 'Kofi Mensah', {}, async (page) => {
    await page.getByRole('toolbar', { name: 'Quick actions' }).getByRole('button', { name: 'Sign out everywhere' }).click();
    await page.getByRole('alertdialog', { name: 'Sign Kofi out everywhere?' }).waitFor();
  }),
  ...overlayScreens,
  consolePage('custom profile fields', '/users/fields', 'Custom profile fields'),
  consolePage('domains', '/domains', 'Domains'),
  consolePage('security', '/security', 'Security'),
  consolePage('apps', '/apps', 'Apps'),
  ...groupsScreens,
  ...audiencesScreens,
  ...unitsScreens,
  ...unitMoveScreens,
  ...memberGroupsScreens,
  ...resourcesScreens,
  ...guestsScreens,
  ...usersRowScreens,
  ...directorySettingsScreens,
];

/**
 * Screens that pass the accessibility check in every theme but not yet the layout check, kept ready for the
 * slices that fix them: each moves into `adminConsoleScreens` once it passes. Domain setup fails on phones only,
 * on its 40 px "Yahel Admin home" and "Exit setup".
 */
export const adminConsoleScreensToFix: Screen[] = [
  consolePage('domain setup', '/setup', `Let’s set up ${northwind.otherDomain}`),
];
