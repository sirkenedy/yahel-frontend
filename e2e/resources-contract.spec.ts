import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { bankIds, boardIds, csvUpload, featureIds } from './support/admin-resources';
import { groups } from './support/admin-console-fixtures';

interface Schema {
  type?: string;
  nullable?: boolean;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: unknown[];
  allOf?: Schema[];
  $ref?: string;
}

const spec = JSON.parse(readFileSync(new URL('../packages/api-client/spec/openapi.json', import.meta.url), 'utf8')) as { components: { schemas: Record<string, Schema> } };
const named = (ref: string) => spec.components.schemas[ref.replace('#/components/schemas/', '')]!;

/**
 * Where a value breaks the schema, as paths. The description declares nullable text as `type: object` with no
 * properties (types.ts names those fields), so such a schema takes any value or `null`. Extra fields are allowed.
 */
function breaks(value: unknown, schema: Schema, at = '$'): string[] {
  if (schema.$ref) return breaks(value, named(schema.$ref), at);
  if (schema.allOf) return value === null && schema.nullable ? [] : schema.allOf.flatMap((one) => breaks(value, one, at));
  if (value === null) return schema.nullable ? [] : [`${at} is null`];
  if (schema.enum && !schema.enum.includes(value)) return [`${at} is ${String(value)}, not one of ${schema.enum.join(', ')}`];
  switch (schema.type) {
    case 'string':
      return typeof value === 'string' ? [] : [`${at} is not text`];
    case 'number':
    case 'integer':
      return typeof value === 'number' ? [] : [`${at} is not a number`];
    case 'boolean':
      return typeof value === 'boolean' ? [] : [`${at} is not true or false`];
    case 'array':
      return Array.isArray(value) ? value.flatMap((one, i) => breaks(one, schema.items ?? {}, `${at}[${i}]`)) : [`${at} is not a list`];
    default: {
      if (!schema.properties) return [];
      if (typeof value !== 'object' || Array.isArray(value)) return [`${at} is not an object`];
      const record = value as Record<string, unknown>;
      return [
        ...(schema.required ?? []).filter((key) => !(key in record)).map((key) => `${at}.${key} is missing`),
        ...Object.entries(schema.properties).flatMap(([key, one]) => (key in record && record[key] !== undefined ? breaks(record[key], one, `${at}.${key}`) : [])),
      ];
    }
  }
}

/** Asks the mock as the app does, from the page, and answers with the envelope's `data`. */
async function ask(page: Page, method: string, path: string, body?: unknown, root = '/api/v1/admin'): Promise<unknown> {
  const answer = await page.evaluate(
    async ({ method, path, body, root }) => {
      const response = await fetch(`${location.origin}${root}${path}`, {
        method,
        headers: { 'X-Yahel-Client': 'web', Authorization: 'Bearer contract', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return (await response.json()) as { data: unknown };
    },
    { method, path, body, root },
  );
  return answer.data;
}

/** Uploads a CSV as the app does, as the multipart field `file`, and answers with the envelope's `data`. */
async function upload(page: Page, path: string, text: string): Promise<unknown> {
  // Remembered for the mock, which gets this part without its bytes on WebKit; the name must match the part's.
  const { name } = csvUpload('list.csv', text);
  const answer = await page.evaluate(
    async ({ path, text, name }) => {
      const body = new FormData();
      body.append('file', new Blob([text], { type: 'text/csv' }), name);
      const response = await fetch(`${location.origin}/api/v1/admin${path}`, { method: 'POST', headers: { 'X-Yahel-Client': 'web', Authorization: 'Bearer contract' }, body });
      return (await response.json()) as { data: unknown };
    },
    { path, text, name },
  );
  return answer.data;
}

const each = (items: unknown, ref: string, at: string) => (items as unknown[]).flatMap((one, i) => breaks(one, { $ref: ref }, `${at}[${i}]`));

test.describe('Buildings mock against the API description', () => {
  test('every building route the backend serves answers in the shape the description gives', async ({ page }) => {
    await openAdminConsole(page, '/resources?tab=buildings', { resourcesMissingAddress: true });

    const list = (await ask(page, 'GET', '/buildings?limit=50')) as unknown[];
    expect(list.length).toBeGreaterThan(0);
    expect(list.flatMap((one, i) => breaks(one, { $ref: 'AdminBuildingResponseDto' }, `list[${i}]`))).toEqual([]);
    expect(breaks(await ask(page, 'GET', '/buildings/locations'), { $ref: 'BuildingLocationTreeResponseDto' }, 'locations')).toEqual([]);
    expect(breaks(await ask(page, 'GET', `/buildings/${boardIds.hq}`), { $ref: 'AdminBuildingResponseDto' }, 'get')).toEqual([]);

    const create = { name: 'Wuse 2', location: { country: 'NG', state: 'FC', city: 'Abuja' }, timeZone: 'Africa/Lagos', floors: [{ name: 'Ground floor' }] };
    expect(breaks(create, { $ref: 'CreateBuildingDto' }, 'create body')).toEqual([]);
    const made = (await ask(page, 'POST', '/buildings', create)) as { _id: string };
    expect(breaks(made, { $ref: 'AdminBuildingResponseDto' }, 'created')).toEqual([]);

    const update = { description: 'Sales team', floors: [{ name: 'Ground floor' }, { name: 'Floor 1' }] };
    expect(breaks(update, { $ref: 'UpdateBuildingDto' }, 'update body')).toEqual([]);
    expect(breaks(await ask(page, 'PATCH', `/buildings/${made._id}`, update), { $ref: 'AdminBuildingResponseDto' }, 'updated')).toEqual([]);
  });
});

test.describe('Resources mock against the API description', () => {
  test('resources, the grouped list with Others, counts, one resource and its changes answer as the description gives', async ({ page }) => {
    await openAdminConsole(page, '/resources', { resources: 'bank' });

    const list = await ask(page, 'GET', '/resources?limit=20');
    expect((list as unknown[]).length).toBe(20);
    expect(each(list, 'AdminResourceResponseDto', 'list')).toEqual([]);
    const grouped = (await ask(page, 'GET', '/resources/by-building?limit=50&perBuilding=3')) as { building: unknown }[];
    expect(grouped.at(-1)?.building).toBeNull();
    expect(each(grouped, 'ResourceBuildingGroupResponseDto', 'byBuilding')).toEqual([]);
    expect(breaks(await ask(page, 'GET', `/resources/counts?buildingIds=${bankIds.marina}`), { $ref: 'ResourceCountsResponseDto' }, 'counts')).toEqual([]);
    expect(breaks(await ask(page, 'GET', '/resources/counts?hasBuilding=false'), { $ref: 'ResourceCountsResponseDto' }, 'counts, Others')).toEqual([]);
    expect(breaks(await ask(page, 'GET', `/resources/${bankIds.van}`), { $ref: 'AdminResourceResponseDto' }, 'no building')).toEqual([]);

    const create = { category: 'equipment', name: 'Projector cart', location: { building: bankIds.marina }, features: [featureIds.screen] };
    expect(breaks(create, { $ref: 'CreateResourceDto' }, 'create body')).toEqual([]);
    const made = (await ask(page, 'POST', '/resources', create)) as { _id: string };
    expect(breaks(made, { $ref: 'AdminResourceResponseDto' }, 'created')).toEqual([]);

    const update = { booking: { bookers: [{ type: 'group', group: groups[2]!._id }, { type: 'person', email: 'ada@outside.example' }, { type: 'domain', domain: 'partner.example' }], maxDuration: '1h' } };
    expect(breaks(update, { $ref: 'UpdateResourceDto' }, 'update body')).toEqual([]);
    const updated = await ask(page, 'PATCH', `/resources/${made._id}`, update);
    expect(breaks(updated, { $ref: 'AdminResourceResponseDto' }, 'updated')).toEqual([]);
    expect((updated as { booking: { bookers: { group?: { name: string } }[] } }).booking.bookers[0]?.group?.name).toBe('Design');
  });

  test('features, room settings, the upload report and the platform config answer as the description gives', async ({ page }) => {
    await openAdminConsole(page, '/resources?tab=features');

    expect(each(await ask(page, 'GET', '/resource-features?sort=name&order=ASC&limit=100'), 'AdminResourceFeatureResponseDto', 'features')).toEqual([]);
    const feature = { name: 'Projector', type: 'other' };
    expect(breaks(feature, { $ref: 'CreateResourceFeatureDto' }, 'feature body')).toEqual([]);
    const made = (await ask(page, 'POST', '/resource-features', feature)) as { _id: string };
    expect(breaks(made, { $ref: 'AdminResourceFeatureResponseDto' }, 'feature')).toEqual([]);
    expect(breaks(await ask(page, 'DELETE', `/resource-features/${made._id}`), { $ref: 'DeleteResourceFeatureResponseDto' }, 'feature deleted')).toEqual([]);

    expect(breaks(await ask(page, 'GET', '/room-settings'), { $ref: 'RoomSettingsResponseDto' }, 'settings')).toEqual([]);
    const settings = { release: { enabled: true, noCheckInAfterMinutes: 5, noCheckIn: false, releaseDeclinedRecurring: false, emailOrganiser: true, neverRelease: [boardIds.harmattan] }, limits: { maxDuration: '1h', horizon: '1y' }, newResourceAccess: 'no_one' };
    expect(breaks(settings, { $ref: 'UpdateRoomSettingsDto' }, 'settings body')).toEqual([]);
    const saved = await ask(page, 'PATCH', '/room-settings', settings);
    expect(breaks(saved, { $ref: 'RoomSettingsResponseDto' }, 'settings saved')).toEqual([]);
    expect((saved as { release: { neverRelease: unknown[] } }).release.neverRelease).toEqual([{ _id: boardIds.harmattan, name: 'Harmattan', building: { _id: boardIds.hq, name: 'Lagos HQ' } }]);

    const resources = await upload(page, '/resources/import?dryRun=true', `Resource ID,Name,Building ID,Kind,Floor,Capacity\n${boardIds.lagoon},Lagoon,LOS-HQ,meeting_space,Floor 2,10\n,Creek,LOS-HQ,meeting_space,4,6\n,Creek 2,LOS-HQ,meeting_space,Floor 2,6\n`);
    expect(breaks(resources, { $ref: 'BulkImportResultDto' }, 'resources report')).toEqual([]);
    expect((resources as { rows: { status: string }[] }).rows.map((one) => one.status)).toEqual(['updated', 'skipped', 'created']);
    const buildings = await upload(page, '/buildings/import?dryRun=true', 'Building ID,Name,Floors,City,State,Country\nLOS-HQ,Lagos HQ,"Ground floor,Floor 9",Lekki,LA,Nigeria\n');
    expect(breaks(buildings, { $ref: 'BulkImportResultDto' }, 'buildings report')).toEqual([]);

    expect(breaks(await ask(page, 'GET', '/platform-config', undefined, '/api/v1/reference'), { $ref: 'PlatformConfigResponseDto' }, 'platform config')).toEqual([]);
  });
});
