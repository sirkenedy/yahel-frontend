import { request as http } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { northwind } from './support/admin-console-fixtures';
import { askMock, breaks } from './support/contract';
import type { Answer } from './support/contract';

/**
 * The Directory settings mock against the backend (PR #152). One scenario walks every route the app calls, and the
 * refusals it words. Against the mock it always runs: every answer must fit the synced API description, and every
 * status, error code and `meta` must be the one the backend gives (pinned below from the backend's answers). With a
 * backend running (`LIVE_API_URL`, `LIVE_ADMIN_EMAIL`, `LIVE_ADMIN_PASSWORD`, an organisation owner's sign-in), it
 * also runs there, and each answer's shape (fields, types, the settings' values) must match the mock's. The live run
 * writes: it makes a unit, groups and a directory and removes them, and puts Sharing back as it found it. It runs only
 * against a backend on this machine, or over https with `LIVE_ALLOW_WRITES=1`.
 */

type Call = (method: string, path: string, body?: unknown) => Promise<Answer>;
type Step = { status: number; code?: string; meta?: string[]; schema?: string; list?: boolean };

const DS = '/v1/admin/directory-settings';
/** An id that names nothing, in the backend's format. */
const nothing = '6b1de68b8c57bee531bed999';
const fields = { name: false, pron: true, photo: false, gender: false, pronouns: false, bday: true, intro: false, other: true, loc: true, disc: false };

/** What each step must answer, on the mock and on the backend. */
const expected: Record<string, Step> = {
  overview: { status: 200, schema: 'DirectorySettingsOverviewDto' },
  sharing: { status: 200, schema: 'SharingValueDto' },
  sharingInvalid: { status: 400, code: 'VALIDATION_ERROR', meta: ['validationErrors'] },
  units: { status: 200, schema: 'DirectoryUnitNodeDto', list: true, meta: ['total'] },
  unit: { status: 200, schema: 'DirectoryUnitViewDto' },
  setUnit: { status: 200, schema: 'DirectoryUnitViewDto' },
  inheritPreview: { status: 200, schema: 'UnitInheritPreviewDto' },
  inherit: { status: 200, schema: 'DirectoryUnitViewDto' },
  rootInherit: { status: 422, code: 'POLICY_TOP_LEVEL_FIXED' },
  rootPreview: { status: 422, code: 'POLICY_TOP_LEVEL_FIXED' },
  guestsUnit: { status: 200, schema: 'DirectoryUnitViewDto' },
  guestsPreview: { status: 422, code: 'POLICY_GUEST_UNIT_FIXED' },
  guestsInherit: { status: 422, code: 'POLICY_GUEST_UNIT_FIXED' },
  unknownSetting: { status: 404, code: 'POLICY_SETTING_UNKNOWN', meta: ['setting'] },
  unknownUnit: { status: 404, code: 'RESOURCE_NOT_FOUND' },
  valueInvalid: { status: 422, code: 'POLICY_VALUE_INVALID', meta: ['errors', 'setting'] },
  visibilityNoDirectory: { status: 422, code: 'VALIDATION_ERROR', meta: ['directory'] },
  visibilityNone: { status: 200, schema: 'DirectoryUnitViewDto' },
  addGroup: { status: 201, schema: 'PriorityGroupDto' },
  addGroupAgain: { status: 201, schema: 'PriorityGroupDto' },
  addSecond: { status: 201, schema: 'PriorityGroupDto' },
  addPlain: { status: 422, code: 'GROUP_NOT_SECURITY', meta: ['groups'] },
  groups: { status: 200, schema: 'PriorityGroupDto', list: true, meta: ['limit', 'nextPage', 'page', 'previousPage', 'total', 'totalPages'] },
  setGroup: { status: 200, schema: 'PriorityGroupDto' },
  setUnlisted: { status: 404, code: 'POLICY_GROUP_NOT_LISTED', meta: ['group'] },
  reorder: { status: 200, schema: 'PriorityGroupDto', list: true, meta: ['total'] },
  reorderShort: { status: 409, code: 'POLICY_ORDER_MISMATCH' },
  reorderTwice: { status: 400, code: 'VALIDATION_ERROR', meta: ['validationErrors'] },
  removePreview: { status: 200, schema: 'GroupRemovalPreviewDto' },
  removeGroup: { status: 200 },
  visibilityGroups: { status: 422, code: 'POLICY_SCOPE_NOT_ALLOWED', meta: ['scope', 'setting'] },
  user: { status: 200, schema: 'DirectoryUserViewDto' },
  userUnknown: { status: 404, code: 'RESOURCE_NOT_FOUND' },
  createDirectory: { status: 201, schema: 'CustomDirectoryResponseDto' },
  nameTaken: { status: 409, code: 'DIRECTORY_NAME_TAKEN' },
  notSecurity: { status: 422, code: 'GROUP_NOT_SECURITY', meta: ['groups'] },
  tooLong: { status: 400, code: 'VALIDATION_ERROR', meta: ['validationErrors'] },
  blankName: { status: 422, code: 'VALIDATION_ERROR' },
  missingGroup: { status: 404, code: 'RESOURCE_NOT_FOUND', meta: ['groups'] },
  directories: { status: 200, schema: 'CustomDirectoryResponseDto', list: true, meta: ['limit', 'nextPage', 'page', 'previousPage', 'total', 'totalPages'] },
  renameDirectory: { status: 200, schema: 'CustomDirectoryResponseDto' },
  useDirectory: { status: 200, schema: 'DirectoryUnitViewDto' },
  directoryInUse: { status: 409, code: 'DIRECTORY_IN_USE', meta: ['units'] },
  stopUsing: { status: 200, schema: 'DirectoryUnitViewDto' },
  deleteDirectory: { status: 200 },
  groupsAfterDelete: { status: 200, schema: 'PriorityGroupDto', list: true, meta: ['limit', 'nextPage', 'page', 'previousPage', 'total', 'totalPages'] },
  directoryAfterDelete: { status: 200, schema: 'CustomDirectoryResponseDto' },
  reorderAfterDelete: { status: 200, schema: 'PriorityGroupDto', list: true, meta: ['total'] },
};

const dataOf = <T,>(answer: Answer) => answer.body.data as T;

/** Every route the app calls, with the refusals it words, in an order that works on a fresh organisation and on one used before. It works on a unit and groups of its own and leaves the organisation as it found it. */
async function scenario(call: Call, domain: string): Promise<Record<string, Answer>> {
  const out: Record<string, Answer> = {};
  const step = async (name: string, method: string, path: string, body?: unknown) => (out[name] = await call(method, path, body));
  const fresh = Date.now().toString(36);
  const group = async (name: string, security: boolean) =>
    dataOf<{ _id: string }>(await call('POST', '/v1/admin/groups', { name: `${name} ${fresh}`, emailLocalPart: `${name.toLowerCase()}-${fresh}`, emailDomain: domain, ...(security ? { labels: ['mailing', 'security'] } : {}) }))._id;
  const [first, second, plain] = [await group('Ledger', true), await group('Studio', true), await group('Helpdesk', false)];

  const sharingBefore = dataOf<{ sharing: Record<string, unknown> }>(await step('overview', 'GET', DS)).sharing;
  await step('sharing', 'PATCH', `${DS}/sharing`, { contactSharing: !sharingBefore.contactSharing });
  await step('sharingInvalid', 'PATCH', `${DS}/sharing`, { addresses: 'everywhere' });
  const units = dataOf<{ _id: string; isRoot: boolean; isGuest: boolean }[]>(await step('units', 'GET', `${DS}/profile-editing/units`));
  const root = units.find((one) => one.isRoot)!._id;
  const guests = units.find((one) => one.isGuest)!._id;
  const unit = dataOf<{ _id: string }>(await call('POST', '/v1/admin/organizational-units', { name: `Office ${fresh}`, parentId: root }))._id;
  const unitPath = `${DS}/profile-editing/units/${unit}`;
  await step('unit', 'GET', unitPath);
  await step('setUnit', 'PUT', unitPath, { value: fields });
  await step('inheritPreview', 'GET', `${unitPath}/inherit-preview`);
  await step('inherit', 'DELETE', unitPath);
  await step('rootInherit', 'DELETE', `${DS}/profile-editing/units/${root}`);
  await step('rootPreview', 'GET', `${DS}/profile-editing/units/${root}/inherit-preview`);
  await step('guestsUnit', 'GET', `${DS}/profile-editing/units/${guests}`);
  await step('guestsPreview', 'GET', `${DS}/profile-editing/units/${guests}/inherit-preview`);
  await step('guestsInherit', 'DELETE', `${DS}/profile-editing/units/${guests}`);
  await step('unknownSetting', 'GET', `${DS}/sharing-rules/units`);
  await step('unknownUnit', 'GET', `${DS}/contents/units/${nothing}`);
  await step('valueInvalid', 'PUT', `${DS}/contents/units/${unit}`, { value: { groups: 'yes', contacts: true } });
  await step('visibilityNoDirectory', 'PUT', `${DS}/visibility/units/${unit}`, { value: { mode: 'custom', directory: nothing } });
  await step('visibilityNone', 'PUT', `${DS}/visibility/units/${unit}`, { value: { mode: 'none', directory: nothing } });

  const groups = `${DS}/profile-editing/groups`;
  await step('addGroup', 'POST', groups, { groupId: first });
  await step('addGroupAgain', 'POST', groups, { groupId: first });
  await step('addSecond', 'POST', groups, { groupId: second });
  await step('addPlain', 'POST', groups, { groupId: plain });
  const listed = dataOf<{ group: { _id: string } }[]>(await step('groups', 'GET', `${groups}?limit=100`)).map((one) => one.group._id);
  await step('setGroup', 'PUT', `${groups}/${first}`, { value: fields });
  await step('setUnlisted', 'PUT', `${groups}/${plain}`, { value: fields });
  await step('reorder', 'PUT', `${groups}/order`, { groupIds: [second, ...listed.filter((one) => one !== second)] });
  await step('reorderShort', 'PUT', `${groups}/order`, { groupIds: [second] });
  await step('reorderTwice', 'PUT', `${groups}/order`, { groupIds: [second, second] });
  await step('removePreview', 'GET', `${groups}/${first}/remove-preview`);
  await step('removeGroup', 'DELETE', `${groups}/${second}`);
  await step('visibilityGroups', 'GET', `${DS}/visibility/groups`);

  const members = dataOf<{ _id: string }[]>(await call('GET', '/v1/admin/members?limit=1'));
  await step('user', 'GET', `${DS}/contents/users/${members[0]!._id}`);
  await step('userUnknown', 'GET', `${DS}/contents/users/${nothing}`);

  const directories = `${DS}/custom-directories`;
  const directory = dataOf<{ _id: string }>(await step('createDirectory', 'POST', directories, { name: `Leads ${fresh}`, groupIds: [first, second] }))._id;
  await step('nameTaken', 'POST', directories, { name: `LEADS ${fresh}`, groupIds: [first] });
  await step('notSecurity', 'POST', directories, { name: `Desk ${fresh}`, groupIds: [plain] });
  await step('tooLong', 'POST', directories, { name: 'x'.repeat(31), groupIds: [first] });
  await step('blankName', 'POST', directories, { name: '   ', groupIds: [first] });
  await step('missingGroup', 'POST', directories, { name: `Ghost ${fresh}`, groupIds: [nothing] });
  await step('directories', 'GET', `${directories}?limit=100`);
  await step('renameDirectory', 'PATCH', `${directories}/${directory}`, { name: `Leaders ${fresh}` });
  await step('useDirectory', 'PUT', `${DS}/visibility/units/${unit}`, { value: { mode: 'custom', directory } });
  await step('directoryInUse', 'DELETE', `${directories}/${directory}`);
  await step('stopUsing', 'DELETE', `${DS}/visibility/units/${unit}`);

  // A deleted group sends no event: lists leave it out when read, and a reorder without it is accepted.
  await call('DELETE', `/v1/admin/groups/${second}`);
  const left = dataOf<{ group: { _id: string } }[]>(await step('groupsAfterDelete', 'GET', `${groups}?limit=100`)).map((one) => one.group._id);
  out.directoryAfterDelete = { status: 200, body: { success: true, data: dataOf<{ _id: string }[]>(await call('GET', `${directories}?limit=100`)).find((one) => one._id === directory) } };
  await step('reorderAfterDelete', 'PUT', `${groups}/order`, { groupIds: [...left].reverse() });
  await step('deleteDirectory', 'DELETE', `${directories}/${directory}`);
  await call('DELETE', `/v1/admin/groups/${first}`);
  await call('DELETE', `/v1/admin/groups/${plain}`);
  await call('DELETE', `/v1/admin/organizational-units/${unit}`);
  await call('PATCH', `${DS}/sharing`, sharingBefore);
  expect(left, 'a deleted group is left out of the priority list').not.toContain(second);
  expect(dataOf<{ groups: { _id: string }[] }>(out.directoryAfterDelete).groups.map((one) => one._id), 'a deleted group is left out of a directory').toEqual([first]);
  return out;
}

/** Each step answers with its pinned status, code and `meta`, and fits the description. */
function check(answers: Record<string, Answer>, where: string) {
  const problems = Object.entries(expected).flatMap(([name, want]) => {
    const got = answers[name];
    if (!got) return [`${where} ${name}: not asked`];
    const meta = Object.keys(got.body.meta ?? {}).filter((key) => key !== 'requestId' && key !== 'timestamp').sort();
    const data = got.body.data;
    return [
      ...(got.status === want.status ? [] : [`${where} ${name}: status ${got.status}, not ${want.status}`]),
      ...(got.body.error?.code === want.code ? [] : [`${where} ${name}: code ${got.body.error?.code}, not ${want.code}`]),
      ...(JSON.stringify(meta) === JSON.stringify(want.meta ?? []) ? [] : [`${where} ${name}: meta ${meta.join(',')}, not ${(want.meta ?? []).join(',')}`]),
      ...(want.schema ? (want.list ? (data as unknown[]).flatMap((one, i) => breaks(one, { $ref: want.schema }, `${name}[${i}]`)) : breaks(data, { $ref: want.schema }, name)).map((one) => `${where} ${one}`) : []),
      ...(!want.schema && want.status === 200 && data !== null ? [`${where} ${name}: data is not null`] : []),
    ];
  });
  expect(problems).toEqual([]);
  // The description types each setting's value as an object; the values are checked here.
  expect(breaks(dataOf<{ value: unknown }>(answers.setUnit!).value, { $ref: 'ProfileEditingFieldsDto' }, 'setUnit.value')).toEqual([]);
  expect(dataOf<{ value: unknown }>(answers.visibilityNone!).value, 'a Visibility that is not custom stores no directory').toEqual({ mode: 'none', directory: null });
}

/** Where two answers differ in shape: fields, their types, and the fields of the settings' values. An empty list or a `null` matches anything. */
function shapeDifferences(mock: unknown, live: unknown, at: string): string[] {
  if (mock === null || live === null || mock === undefined || live === undefined) return [];
  if (Array.isArray(mock) || Array.isArray(live)) {
    if (!Array.isArray(mock) || !Array.isArray(live)) return [`${at}: a list on one side only`];
    return mock.length && live.length ? shapeDifferences(mock[0], live[0], `${at}[0]`) : [];
  }
  if (typeof mock !== typeof live) return [`${at}: ${typeof mock} in the mock, ${typeof live} on the backend`];
  if (typeof mock !== 'object') return [];
  const a = mock as Record<string, unknown>;
  const b = live as Record<string, unknown>;
  return [
    ...Object.keys(a).filter((key) => !(key in b)).map((key) => `${at}.${key}: only in the mock`),
    ...Object.keys(b).filter((key) => !(key in a)).map((key) => `${at}.${key}: only on the backend`),
    ...Object.keys(a).filter((key) => key in b).flatMap((key) => shapeDifferences(a[key], b[key], `${at}.${key}`)),
  ];
}

test.describe('Directory settings mock against the backend', () => {
  test('every route and refusal answers as the backend does, in the shape the description gives', async ({ page }) => {
    await openAdminConsole(page, '/directory-settings', { directorySettings: 'board' });
    check(await scenario((method, path, body) => askMock(page, method, path, body), northwind.domain), 'mock');
  });

  test('against a running backend, every answer matches the mock in status, code, meta and shape', async ({ page }) => {
    const { LIVE_API_URL: base, LIVE_ADMIN_EMAIL: email, LIVE_ADMIN_PASSWORD: password, LIVE_API_ORIGIN: origin = 'http://localhost:5173' } = process.env;
    test.skip(!base || !email || !password, 'Live check: set LIVE_API_URL, LIVE_ADMIN_EMAIL and LIVE_ADMIN_PASSWORD for an organisation owner on a test backend.');
    const address = new URL(base!);
    const onThisMachine = ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname);
    expect(onThisMachine || (address.protocol === 'https:' && process.env.LIVE_ALLOW_WRITES === '1'), 'The live check writes to the organisation: use a backend on this machine, or https with LIVE_ALLOW_WRITES=1').toBe(true);
    const backend = await http.newContext({ baseURL: base, extraHTTPHeaders: { 'X-Yahel-Client': 'web', Origin: origin } });
    const signIn = await backend.post('/api/v1/auth/login', { data: { email, password } });
    expect(signIn.status()).toBe(201);
    const token = ((await signIn.json()) as { data: { accessToken: string } }).data.accessToken;
    const live: Call = async (method, path, body) => {
      const response = await backend.fetch(`/api${path}`, { method, headers: { Authorization: `Bearer ${token}` }, data: body });
      return { status: response.status(), body: (await response.json()) as Answer['body'] };
    };

    await openAdminConsole(page, '/directory-settings', { directorySettings: 'board' });
    const fromMock = await scenario((method, path, body) => askMock(page, method, path, body), northwind.domain);
    const fromBackend = await scenario(live, email!.split('@')[1]!);
    check(fromBackend, 'backend');
    expect(Object.keys(expected).flatMap((name) => shapeDifferences(fromMock[name]!.body.data, fromBackend[name]!.body.data, name))).toEqual([]);
    await backend.dispose();
  });
});
