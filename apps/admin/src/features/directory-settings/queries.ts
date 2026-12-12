import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { CustomDirectory, DirectorySettingKey, PolicyGroup } from '@yahel/api-client';
import type { AdminSession } from '../../shared/admin-session';

type Admin = Pick<AdminSession, 'admin'>;

/** The most matches the group and user searches show, as the design draws them. */
export const SEARCH_LIMIT = 6;
/** An organisation has at most 100 custom directories, so one page holds them all. */
export const DIRECTORIES_LIMIT = 100;

// The backend takes the workspace from the access token; the keys still name it, so one workspace's data never answers for another's after a switch.
export const directorySettingsKey = (tenantId: string) => ['directory-settings', tenantId] as const;
export const settingKey = (tenantId: string, key: DirectorySettingKey) => [...directorySettingsKey(tenantId), key] as const;

const methods = <Key extends DirectorySettingKey>({ admin }: Admin, key: Key) => admin.tenants.directorySettings.setting(key);

export const overviewQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({ queryKey: [...directorySettingsKey(tenantId), 'overview'], queryFn: () => admin.tenants.directorySettings.overview() });

export const unitsQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key) =>
  queryOptions({ queryKey: [...settingKey(tenantId, key), 'units'], queryFn: () => methods(session, key).units() });

export const unitQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key, unitId: string) =>
  queryOptions({ queryKey: [...settingKey(tenantId, key), 'unit', unitId], queryFn: () => methods(session, key).unit(unitId), placeholderData: keepPreviousData });

/** The most groups one page of a priority list asks for; a list longer than that is read page after page. */
export const GROUPS_PAGE = 100;
/** At most this many pages are read: 1,000 groups. */
export const GROUPS_MAX_PAGES = 10;

/** A setting's whole priority list, highest first, page after page. */
export const groupsQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key) =>
  queryOptions({
    queryKey: [...settingKey(tenantId, key), 'groups'],
    queryFn: async () => {
      const items: PolicyGroup<Key>[] = [];
      // A priority list is short; the cap only guards against a server that never stops paging.
      for (let page = 1; page <= GROUPS_MAX_PAGES; page += 1) {
        const answer = await methods(session, key).groups({ page, limit: GROUPS_PAGE });
        items.push(...answer.items);
        if (!answer.meta.nextPage) break;
      }
      return items;
    },
  });

export const userQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key, memberId: string) =>
  queryOptions({ queryKey: [...settingKey(tenantId, key), 'user', memberId], queryFn: () => methods(session, key).user(memberId) });

export const inheritPreviewQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key, unitId: string) =>
  queryOptions({ queryKey: [...settingKey(tenantId, key), 'inherit-preview', unitId], queryFn: () => methods(session, key).inheritPreview(unitId), staleTime: 0, gcTime: 0 });

export const removePreviewQuery = <Key extends DirectorySettingKey>(session: Admin, tenantId: string, key: Key, groupId: string) =>
  queryOptions({ queryKey: [...settingKey(tenantId, key), 'remove-preview', groupId], queryFn: () => methods(session, key).removePreview(groupId), staleTime: 0, gcTime: 0 });

/** Every custom directory, A to Z. */
export const directoriesQuery = ({ admin }: Admin, tenantId: string) =>
  queryOptions({
    queryKey: [...directorySettingsKey(tenantId), 'custom-directories'],
    queryFn: async (): Promise<CustomDirectory[]> => (await admin.tenants.customDirectories.list({ order: 'ASC', limit: DIRECTORIES_LIMIT })).items,
  });

/** Groups whose name or address has the words, up to six; their labels say which are security groups. */
export const groupSearchQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({
    queryKey: [...directorySettingsKey(tenantId), 'group-search', search],
    queryFn: async () => (await admin.tenants.groups.list({ search, limit: SEARCH_LIMIT })).items,
    enabled: Boolean(search),
    placeholderData: keepPreviousData,
  });

/** People whose name or address starts with the words, up to six, guests included. */
export const userSearchQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({
    queryKey: [...directorySettingsKey(tenantId), 'user-search', search],
    queryFn: async ({ signal }) => (await admin.tenants.members.list({ search, limit: SEARCH_LIMIT }, signal)).items,
    enabled: Boolean(search),
    placeholderData: keepPreviousData,
  });

/** The methods of one setting. */
export const settingMethods = methods;

/** Security groups whose name or address has the words, up to six: what a custom directory may hold. */
export const securityGroupSearchQuery = ({ admin }: Admin, tenantId: string, search: string) =>
  queryOptions({
    queryKey: [...directorySettingsKey(tenantId), 'group-search', 'security', search],
    queryFn: async () => (await admin.tenants.groups.list({ search, labels: ['security'], limit: SEARCH_LIMIT })).items,
    enabled: Boolean(search),
    placeholderData: keepPreviousData,
  });
