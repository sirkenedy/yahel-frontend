import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { guestAddressOf, people } from './support/admin-console-fixtures';
import { askMock, breaks } from './support/contract';
import type { Answer, Schema } from './support/contract';

/**
 * The guests mock against the backend's guest accounts (`TenantsService.inviteGuests`, `shapeMembers`, the members
 * export and `organizations.md` → Guests). The shapes below are pinned from that code, and every answer the mock gives
 * must fit them, with the status and error code the backend sends. Once `pnpm api:sync` brings the invite and export
 * routes into the committed description, these hand-written schemas give way to its named ones.
 */

const id: Schema = { type: 'string' };
const text: Schema = { type: 'string' };
const nullableText: Schema = { type: 'string', nullable: true };

/** A guest's row of `GET /v1/admin/members?type=guest`: the members list's row, with the guest ID, the real email and the invitation. */
const guestRow: Schema = {
  required: ['_id', 'globalIdentityId', 'tenantId', 'role', 'type', 'status', 'ou', 'person', 'twoStep', 'lastSignInAt', 'guestAddress', 'realEmail', 'invitedBy', 'inviteSource'],
  properties: {
    _id: id,
    globalIdentityId: id,
    tenantId: id,
    role: { type: 'string', enum: ['GUEST'] },
    type: { type: 'string', enum: ['guest'] },
    status: { type: 'string', enum: ['invited', 'active', 'suspended'] },
    ou: { required: ['_id', 'name', 'path'], properties: { _id: id, name: text, path: { type: 'string', enum: ['/guests'] } } },
    person: { required: ['displayName', 'email'], properties: { displayName: text, firstName: nullableText, lastName: nullableText, email: text } },
    lastSignInAt: nullableText,
    guestAddress: nullableText,
    realEmail: nullableText,
    // Who invited them, as `MemberRef` names a member who may have left; `null` before this was kept.
    invitedBy: { nullable: true, required: ['memberId', 'isFormerMember', 'displayName', 'email'], properties: { memberId: id, isFormerMember: { type: 'boolean' }, displayName: nullableText, email: nullableText } },
    // The backend's `NotificationProduct`; the Admin console is `platform`.
    inviteSource: { type: 'string', nullable: true, enum: ['platform', 'drive', 'chat', 'calendar', 'mail', 'meet'] },
    createdAt: text,
  },
};

const pageMeta = ['limit', 'nextPage', 'page', 'previousPage', 'total', 'totalPages'];
const cursorMeta = ['hasMore', 'limit', 'nextCursor'];

/** One email's result of `POST /v1/admin/members/guests/invite`, by `result`. */
const results: Record<string, Schema> = {
  guest: {
    required: ['email', 'result', 'status', 'memberId', 'identityId', 'guestAddress'],
    properties: { email: text, result: { type: 'string', enum: ['guest'] }, status: { type: 'string', enum: ['invited', 'already_guest'] }, memberId: id, identityId: id, guestAddress: nullableText },
  },
  // Nothing about the person beyond the email asked: the answer doesn't say whether or what kind of account they have.
  external: { required: ['email', 'result'], properties: { email: text, result: { type: 'string', enum: ['external'] } } },
  refused: { required: ['email', 'result', 'reason'], properties: { email: text, result: { type: 'string', enum: ['refused'] }, reason: { type: 'string', enum: ['own_domain', 'other_organisation', 'guests_disabled', 'limit_reached', 'is_member'] } } },
};

const exportColumns = ['First name', 'Last name', 'Guest ID', 'Email', 'Status', 'Last signed in', 'Added', 'Invited by'];

const metaKeys = (answer: Answer) => Object.keys(answer.body.meta ?? {}).filter((key) => key !== 'requestId').sort();
const listOf = (answer: Answer) => answer.body.data as Record<string, unknown>[];
const rowsBreak = (answer: Answer) => listOf(answer).flatMap((one, i) => breaks(one, guestRow, `$[${i}]`));
const resultsOf = (answer: Answer) => (answer.body.data as { items: Record<string, unknown>[] }).items;
const resultsBreak = (answer: Answer) => resultsOf(answer).flatMap((one, i) => breaks(one, results[String(one.result)] ?? { required: ['result'], properties: { result: { type: 'string', enum: Object.keys(results) } } }, `$.items[${i}]`));

const M = '/v1/admin/members';
const G = `${M}?type=guest`;
const INVITE = `${M}/guests/invite`;
const invite = (page: Page, emails: string[]) => askMock(page, 'POST', INVITE, { guests: emails.map((email) => ({ email })) });

/** The CSV the export streams, as the browser reads it. */
async function exported(page: Page, query = '') {
  return page.evaluate(async (path) => {
    const response = await fetch(`${location.origin}${path}`, { headers: { 'X-Yahel-Client': 'web', Authorization: 'Bearer contract' } });
    return { status: response.status, type: response.headers.get('Content-Type'), disposition: response.headers.get('Content-Disposition'), text: await response.text() };
  }, `/api${M}/export${query}`);
}
const csvRows = (text: string) =>
  text
    .replace(/^\uFEFF/, '')
    .split('\r\n')
    .filter(Boolean)
    .map((line) => line.split(','));

test.describe('Guests mock: the guest accounts plan’s contract', () => {
  test('the members list kept to guests, in both paging modes, with the guest ID and the real email, and filters by status, search and dates', async ({ page }) => {
    await openAdminConsole(page, '/');

    const first = await askMock(page, 'GET', `${G}&limit=50`);
    expect(first.status).toBe(200);
    expect(rowsBreak(first)).toEqual([]);
    expect(metaKeys(first)).toEqual(pageMeta);
    // Chidi is a guest from before guest IDs: no guest ID, and their real email is their address.
    const chidi = listOf(first).find((one) => one._id === people.chidi._id)!;
    expect(chidi).toMatchObject({ type: 'guest', realEmail: 'chidi.eze@partner.example', guestAddress: null, person: { email: 'chidi.eze@partner.example' } });

    const cursor = await askMock(page, 'GET', `${G}&paginationMode=cursor&limit=50`);
    expect(rowsBreak(cursor)).toEqual([]);
    expect(metaKeys(cursor)).toEqual(cursorMeta);

    // Without the type, the same list has everyone; only guest rows carry the guest fields.
    const everyone = listOf(await askMock(page, 'GET', `${M}?limit=50`));
    expect(everyone.length).toBeGreaterThan(1);
    const kofi = everyone.find((one) => one._id === people.kofi._id)!;
    expect(kofi).not.toHaveProperty('guestAddress');
    expect(kofi).not.toHaveProperty('realEmail');
    expect(kofi).not.toHaveProperty('inviteSource');
    // Kept to members, as the Users page asks: no guests, in both paging modes.
    for (const query of ['limit=50', 'paginationMode=cursor&limit=50']) {
      const members = listOf(await askMock(page, 'GET', `${M}?type=internal&${query}`));
      expect(members.map((one) => one._id)).toContain(people.kofi._id);
      expect(members.filter((one) => one.type !== 'internal')).toEqual([]);
    }

    expect(listOf(await askMock(page, 'GET', `${G}&status=invited`))).toEqual([]);
    expect(listOf(await askMock(page, 'GET', `${G}&search=chidi`))).toHaveLength(1);
    // The search is part of the name, not only its start.
    expect(listOf(await askMock(page, 'GET', `${G}&search=eze`))).toHaveLength(1);
    const since = people.chidi.lastSignInAt!.slice(0, 10);
    expect(listOf(await askMock(page, 'GET', `${G}&lastSignInFrom=${since}&lastSignInTo=${since}`))).toHaveLength(1);
    expect(listOf(await askMock(page, 'GET', `${G}&lastSignInFrom=1999-01-01&lastSignInTo=2000-01-01`))).toEqual([]);
    expect(listOf(await askMock(page, 'GET', `${G}&createdFrom=2999-01-01&createdTo=2999-12-31`))).toEqual([]);
    // A range needs both ends: one alone filters nothing.
    expect(listOf(await askMock(page, 'GET', `${G}&createdFrom=2999-01-01`))).toHaveLength(1);
  });

  test('an invitation answers each email on its own: guest, already a guest, external or refused with the reason', async ({ page }) => {
    await openAdminConsole(page, '/');

    const answer = await invite(page, ['Ada@Client.example', 'chidi.eze@partner.example', 'femi@personal.example', 'tunde@northwind.example', 'kofi@northwind.example', 'zara@sub.northwind.example']);
    expect(answer.status).toBe(201);
    expect(resultsBreak(answer)).toEqual([]);
    expect(resultsOf(answer)).toEqual([
      { email: 'ada@client.example', result: 'guest', status: 'invited', memberId: expect.any(String), identityId: expect.any(String), guestAddress: guestAddressOf('ada@client.example') },
      // Chidi is a guest from before guest IDs: their real email is their account's address, so they answer as external.
      { email: 'chidi.eze@partner.example', result: 'external' },
      { email: 'femi@personal.example', result: 'external' },
      { email: 'tunde@northwind.example', result: 'refused', reason: 'own_domain' },
      { email: 'kofi@northwind.example', result: 'refused', reason: 'own_domain' },
      { email: 'zara@sub.northwind.example', result: 'guest', status: 'invited', memberId: expect.any(String), identityId: expect.any(String), guestAddress: guestAddressOf('zara@sub.northwind.example') },
    ]);

    // The new guest is listed as invited, named after their email until they set a name.
    const invited = listOf(await askMock(page, 'GET', `${G}&status=invited&search=ada`));
    expect(invited).toHaveLength(1);
    // A search with an `@` is also tried with it as `_`, so the real email finds the guest inside their guest ID.
    expect(listOf(await askMock(page, 'GET', `${G}&search=${encodeURIComponent('ada@client')}`)).map((one) => one.realEmail)).toEqual(['ada@client.example']);
    expect(invited[0]).toMatchObject({ status: 'invited', realEmail: 'ada@client.example', person: { displayName: 'ada@client.example', email: guestAddressOf('ada@client.example') } });

    // Sending a guest's email again answers already a guest.
    expect(resultsOf(await invite(page, ['ada@client.example']))).toEqual([{ email: 'ada@client.example', result: 'guest', status: 'already_guest', memberId: invited[0]!._id, identityId: invited[0]!.globalIdentityId, guestAddress: guestAddressOf('ada@client.example') }]);

    // An external user has no membership: nothing was made for them.
    expect(listOf(await askMock(page, 'GET', `${G}&search=femi`))).toEqual([]);

    const bad = await askMock(page, 'POST', INVITE, { guests: [] });
    expect(bad.status).toBe(400);
    expect(bad.body.error?.code).toBe('VALIDATION_ERROR');
    expect((await askMock(page, 'POST', INVITE, { guests: Array.from({ length: 51 }, (_, i) => ({ email: `p${i}@client.example` })) })).status).toBe(400);
  });

  test('a member of the organisation is refused, and each address is answered once, lowercased', async ({ page }) => {
    // A member whose address isn't on a verified domain, so the member check is reached.
    const kofi = { ...structuredClone(people.kofi), person: { ...people.kofi.person!, email: 'kofi@legacy.example' } };
    await openAdminConsole(page, '/', { members: [...Object.values(people).filter((one) => one._id !== kofi._id), kofi] });

    const answer = await invite(page, ['KOFI@legacy.example', 'ada@client.example', 'Ada@Client.example']);
    expect(resultsBreak(answer)).toEqual([]);
    expect(resultsOf(answer).map((one) => [one.email, one.result === 'refused' ? one.reason : one.status])).toEqual([
      ['kofi@legacy.example', 'is_member'],
      ['ada@client.example', 'invited'],
    ]);
  });

  test('each address past the free guests is refused as limit_reached, and suspended guests hold a place', async ({ page }) => {
    await openAdminConsole(page, '/', { guestLimit: 3 });
    // Chidi, suspended, still counts: one of three is used.
    expect((await askMock(page, 'POST', `${M}/${people.chidi._id}/suspend`)).status).toBe(200);

    const answer = await invite(page, ['ada@client.example', 'femi@personal.example', 'ola@client.example', 'tolu@client.example']);
    expect(answer.status).toBe(201);
    expect(resultsBreak(answer)).toEqual([]);
    expect(resultsOf(answer).map((one) => (one.result === 'refused' ? one.reason : one.result === 'guest' ? one.status : one.result))).toEqual(['invited', 'external', 'invited', 'limit_reached']);
    expect(listOf(await askMock(page, 'GET', G))).toHaveLength(3);
    // An existing guest doesn't take a new place.
    expect(resultsOf(await invite(page, ['ada@client.example', 'tolu@client.example'])).map((one) => (one.result === 'refused' ? one.reason : one.result === 'guest' && one.status))).toEqual(['already_guest', 'limit_reached']);
  });

  test('when another invitation takes the last free guests at the same moment, the request is refused whole with the limit', async ({ page }) => {
    await openAdminConsole(page, '/', { guestLimit: 2, guestLimitRace: 1 });

    const answer = await invite(page, ['ada@client.example']);
    expect(answer.status).toBe(402);
    expect(answer.body.error?.code).toBe('GUEST_LIMIT_REACHED');
    expect(answer.body.meta).toMatchObject({ limit: 2, used: 2, requested: 1 });
    expect(listOf(await askMock(page, 'GET', G))).toHaveLength(1);
  });

  test('without a verified domain, nothing is invited', async ({ page }) => {
    await openAdminConsole(page, '/', { domains: [] });
    const noDomain = await invite(page, ['ada@client.example']);
    expect(noDomain.status).toBe(422);
    expect(noDomain.body.error?.code).toBe('DOMAIN_NOT_VERIFIED');
  });

  test('another organisation’s domain is refused, a note goes with the invitation, and a long one is refused', async ({ page }) => {
    await openAdminConsole(page, '/');
    const answer = await askMock(page, 'POST', INVITE, { guests: [{ email: 'bisi@brightlaw.example' }, { email: 'ada@client.example' }], note: 'Welcome to the Lagos project.' });
    expect(answer.status).toBe(201);
    expect(resultsBreak(answer)).toEqual([]);
    expect(resultsOf(answer).map((one) => (one.result === 'refused' ? one.reason : one.status))).toEqual(['other_organisation', 'invited']);
    // The new guest names who invited them and from where: the Admin console is `platform`.
    expect(listOf(await askMock(page, 'GET', `${G}&search=ada`))[0]).toMatchObject({ invitedBy: { memberId: people.amara._id, isFormerMember: false, displayName: 'Amara Okafor' }, inviteSource: 'platform' });

    const long = await askMock(page, 'POST', INVITE, { guests: [{ email: 'ola@client.example' }], note: 'x'.repeat(501) });
    expect(long.status).toBe(400);
    expect(long.body.error?.code).toBe('VALIDATION_ERROR');
  });

  test('the invite route needs the acting administrator’s second step', async ({ page }) => {
    await openAdminConsole(page, '/', { guestInviteNeedsSecondStep: true });
    const refused = await invite(page, ['ada@client.example']);
    expect(refused.status).toBe(403);
    expect(refused.body.error?.code).toBe('MFA_REQUIRED');
  });

  test('with guest invitations off, every address is refused as guests_disabled', async ({ page }) => {
    await openAdminConsole(page, '/', { guestsAllowed: false });

    const off = await invite(page, ['ada@client.example']);
    expect(resultsBreak(off)).toEqual([]);
    expect(resultsOf(off)).toEqual([{ email: 'ada@client.example', result: 'refused', reason: 'guests_disabled' }]);
  });

  test('the members export streams the guests the filters match as CSV, in the backend’s columns', async ({ page }) => {
    await openAdminConsole(page, '/');
    await invite(page, ['ada@client.example']);

    const all = await exported(page, '?type=guest');
    expect(all.status).toBe(200);
    expect(all.type).toContain('text/csv');
    expect(all.disposition).toMatch(/attachment; filename="members-\d{4}-\d{2}-\d{2}\.csv"/);
    const rows = csvRows(all.text);
    expect(rows[0]).toEqual(exportColumns);
    expect(rows.slice(1).map((row) => row[3]).sort()).toEqual(['ada@client.example', 'chidi.eze@partner.example']);
    expect(rows.find((row) => row[3] === 'chidi.eze@partner.example')!.slice(0, 5)).toEqual(['Chidi', 'Eze', '', 'chidi.eze@partner.example', 'active']);
    expect(rows.find((row) => row[3] === 'chidi.eze@partner.example')![7]).toBe('');
    const ada = rows.find((row) => row[3] === 'ada@client.example')!;
    expect(ada[2]).toBe(guestAddressOf('ada@client.example'));
    expect(ada[4]).toBe('invited');
    expect(ada[6]).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(ada[7]).toBe('Amara Okafor');

    expect(csvRows((await exported(page, '?type=guest&status=invited')).text).slice(1).map((row) => row[3])).toEqual(['ada@client.example']);
    expect(csvRows((await exported(page, `?type=guest&search=${encodeURIComponent('ada@client')}`)).text).slice(1).map((row) => row[3])).toEqual(['ada@client.example']);
    // Without the type, it is everyone, with no guest ID on the rows that aren't guests.
    const everyone = csvRows((await exported(page)).text).slice(1);
    expect(everyone.find((row) => row[3] === people.kofi.person!.email)![2]).toBe('');
    // Kept to members, the export has none of the guests.
    const members = csvRows((await exported(page, '?type=internal')).text).slice(1).map((row) => row[3]);
    expect(members).toContain(people.kofi.person!.email);
    expect(members).not.toContain('chidi.eze@partner.example');
    expect(members).not.toContain('ada@client.example');
  });

  test('a guest is suspended, restored, removed and their invitation cancelled on the member routes', async ({ page }) => {
    await openAdminConsole(page, '/');
    const { items } = (await invite(page, ['ada@client.example'])).body.data as { items: { memberId: string }[] };
    const ada = items[0]!.memberId;
    const chidi = people.chidi._id;

    expect((await askMock(page, 'POST', `/v1/admin/members/${ada}/suspend`)).status).toBe(422);
    expect((await askMock(page, 'POST', `/v1/admin/members/${chidi}/suspend`)).body.data).toMatchObject({ status: 'suspended' });
    expect((await askMock(page, 'POST', `/v1/admin/members/${chidi}/reactivate`)).body.data).toMatchObject({ status: 'active' });
    expect((await askMock(page, 'DELETE', `/v1/admin/members/${ada}/invite`)).status).toBe(200);
    expect((await askMock(page, 'DELETE', `/v1/admin/members/${chidi}`)).status).toBe(200);
    expect(listOf(await askMock(page, 'GET', G))).toEqual([]);
  });
});
