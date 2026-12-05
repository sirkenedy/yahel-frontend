import type { GroupAccessAudience, GroupAccessMatrix, GroupAccessPermission, GroupAccessType, GroupJoinPolicy } from '@yahel/api-client';

export const permissions: readonly GroupAccessPermission[] = ['contactOwners', 'viewConversations', 'post', 'viewMembers', 'manageMembers'];
export const audiences: readonly GroupAccessAudience[] = ['owners', 'managers', 'members', 'entireOrg', 'external'];
export const joinPolicies: readonly GroupJoinPolicy[] = ['anyone_can_ask', 'anyone_can_join', 'invited_only'];
export const accessTypes: readonly GroupAccessType[] = ['public', 'team', 'announcement_only', 'restricted', 'custom'];
export type AccessPreset = Exclude<GroupAccessType, 'custom'>;

/** The audiences each permission can be given to, as the grid draws them: nobody outside sees the member list, and only the group's own people manage it. */
export const cellsOf: Record<GroupAccessPermission, readonly GroupAccessAudience[]> = {
  contactOwners: audiences,
  viewConversations: audiences,
  post: audiences,
  viewMembers: ['owners', 'managers', 'members', 'entireOrg'],
  manageMembers: ['owners', 'managers', 'members'],
};

/** What the access settings decide together, as the backend saves and compares them. */
export interface AccessBundle {
  accessSettings: GroupAccessMatrix;
  joinPolicy: GroupJoinPolicy;
  allowExternalMembers: boolean;
  allowUserInviteExternal: boolean;
}

const row = (...given: GroupAccessAudience[]) => Object.fromEntries(audiences.map((audience) => [audience, audience === 'owners' || given.includes(audience)])) as Record<GroupAccessAudience, boolean>;

/** The backend's presets (`access-type-presets.util.ts`): Team and Restricted share a grid and differ in who can join. */
const presets: Record<AccessPreset, { accessSettings: GroupAccessMatrix; joinPolicy: GroupJoinPolicy }> = {
  public: {
    accessSettings: { contactOwners: row('managers', 'members', 'entireOrg', 'external'), viewConversations: row('managers', 'members', 'entireOrg'), post: row('managers', 'members', 'entireOrg'), viewMembers: row('managers', 'members', 'entireOrg'), manageMembers: row('managers') },
    joinPolicy: 'anyone_can_join',
  },
  team: {
    accessSettings: { contactOwners: row('managers', 'members', 'entireOrg', 'external'), viewConversations: row('managers', 'members'), post: row('managers', 'members'), viewMembers: row('managers', 'members'), manageMembers: row('managers') },
    joinPolicy: 'anyone_can_join',
  },
  announcement_only: {
    accessSettings: { contactOwners: row('managers', 'members', 'entireOrg', 'external'), viewConversations: row('managers', 'members', 'entireOrg'), post: row('managers'), viewMembers: row('managers'), manageMembers: row('managers') },
    joinPolicy: 'anyone_can_join',
  },
  restricted: {
    accessSettings: { contactOwners: row('managers', 'members', 'entireOrg', 'external'), viewConversations: row('managers', 'members'), post: row('managers', 'members'), viewMembers: row('managers', 'members'), manageMembers: row('managers') },
    joinPolicy: 'anyone_can_ask',
  },
};

const copy = (matrix: GroupAccessMatrix): GroupAccessMatrix => Object.fromEntries(permissions.map((permission) => [permission, { ...row(), ...matrix[permission], owners: true }])) as GroupAccessMatrix;

/** A preset's settings. Picking one turns external members off, as the backend's presets have them. */
export const presetOf = (preset: AccessPreset, isSecurity = false): AccessBundle => {
  const { accessSettings, joinPolicy } = presets[preset];
  return { accessSettings: isSecurity ? withoutOutside(copy(accessSettings)) : copy(accessSettings), joinPolicy, allowExternalMembers: false, allowUserInviteExternal: false };
};

/** The type the server will work out (`detectAccessType`): the preset the whole bundle matches, otherwise Custom. */
export function typeOf(bundle: Pick<AccessBundle, 'accessSettings' | 'joinPolicy' | 'allowExternalMembers'>): GroupAccessType {
  const same = (a: GroupAccessMatrix, b: GroupAccessMatrix) => permissions.every((permission) => audiences.every((audience) => Boolean(a[permission]?.[audience]) === Boolean(b[permission]?.[audience])));
  for (const preset of Object.keys(presets) as AccessPreset[]) {
    const known = presets[preset];
    if (known.joinPolicy === bundle.joinPolicy && !bundle.allowExternalMembers && same(known.accessSettings, copy(bundle.accessSettings))) return preset;
  }
  return 'custom';
}

/** A security group has only the organisation's people, so nobody outside may do anything but contact the owners (the backend's `clearExternalColumn`). */
export const withoutOutside = (matrix: GroupAccessMatrix): GroupAccessMatrix => Object.fromEntries(permissions.map((permission) => [permission, { ...matrix[permission], external: permission === 'contactOwners' ? matrix[permission].external : false }])) as GroupAccessMatrix;

/** Cells nobody can change: owners keep every permission, and a security group's outside column. */
export const isLocked = (permission: GroupAccessPermission, audience: GroupAccessAudience, isSecurity: boolean) => audience === 'owners' || (isSecurity && audience === 'external' && permission !== 'contactOwners');

/**
 * Ticks or unticks one cell. The columns widen from left to right, so ticking a wider audience ticks the narrower ones
 * too, and unticking a narrower one unticks the wider ones (the prototype's `aEditor`).
 */
export function toggleCell(matrix: GroupAccessMatrix, permission: GroupAccessPermission, audience: GroupAccessAudience, isSecurity: boolean): GroupAccessMatrix {
  if (isLocked(permission, audience, isSecurity)) return matrix;
  const cells = cellsOf[permission];
  const at = cells.indexOf(audience);
  const on = !matrix[permission][audience];
  const next = copy(matrix);
  cells.forEach((cell, index) => {
    if (isLocked(permission, cell, isSecurity)) return;
    if (on && index <= at) next[permission][cell] = true;
    if (!on && index >= at) next[permission][cell] = false;
  });
  return next;
}

/** The widest audience a permission reaches, or `null` when only the owners have it. */
export function widest(matrix: GroupAccessMatrix, permission: GroupAccessPermission): GroupAccessAudience | null {
  const reached = cellsOf[permission].filter((audience) => audience !== 'owners' && matrix[permission]?.[audience]);
  return reached.at(-1) ?? null;
}
