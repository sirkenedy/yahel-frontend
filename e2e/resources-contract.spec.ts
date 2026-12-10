import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { openAdminConsole } from './support/admin-console';
import { boardIds } from './support/admin-resources';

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
async function ask(page: Page, method: string, path: string, body?: unknown): Promise<unknown> {
  const answer = await page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(`${location.origin}/api/v1/admin${path}`, {
        method,
        headers: { 'X-Yahel-Client': 'web', Authorization: 'Bearer contract', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return (await response.json()) as { data: unknown };
    },
    { method, path, body },
  );
  return answer.data;
}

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
