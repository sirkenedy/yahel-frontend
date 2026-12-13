import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

/** The part of an OpenAPI schema the contract checks read. */
export interface Schema {
  type?: string;
  nullable?: boolean;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: unknown[];
  allOf?: Schema[];
  $ref?: string;
}

/** The committed API description, synced from the backend. */
export const spec = JSON.parse(readFileSync(new URL('../../packages/api-client/spec/openapi.json', import.meta.url), 'utf8')) as {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, Schema> };
};
const named = (ref: string) => spec.components.schemas[ref.replace('#/components/schemas/', '')]!;

/**
 * Where a value breaks the schema, as paths. The description declares nullable text as `type: object` with no
 * properties (types.ts names those fields), so such a schema takes any value or `null`. Extra fields are allowed.
 */
export function breaks(value: unknown, schema: Schema, at = '$'): string[] {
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

/** Each item of a list checked against one named schema. */
export const each = (items: unknown, ref: string, at: string) => (items as unknown[]).flatMap((one, i) => breaks(one, { $ref: ref }, `${at}[${i}]`));

/** A whole answer as the app reads it: the status and the envelope. */
export interface Answer {
  status: number;
  body: { success: boolean; data?: unknown; error?: { code: string }; meta?: Record<string, unknown> };
}

/** Asks the mock as the app does, from the page, and answers with the status and the envelope. */
export async function askMock(page: Page, method: string, path: string, body?: unknown): Promise<Answer> {
  return page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(`${location.origin}/api${path}`, {
        method,
        headers: { 'X-Yahel-Client': 'web', Authorization: 'Bearer contract', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as Answer['body'] };
    },
    { method, path, body },
  );
}

/** Asks the mock as the app does, from the page, and answers with the envelope's `data`. */
export async function ask(page: Page, method: string, path: string, body?: unknown, root = '/v1/admin'): Promise<unknown> {
  return (await askMock(page, method, `${root}${path}`, body)).body.data;
}
