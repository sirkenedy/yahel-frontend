import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-boundaries.mjs');
const workspaces = [];
after(() => workspaces.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const imports = {
  static: "import { listUsers } from '@yahel/api-client/admin';",
  type: "import type { AdminUser } from '@yahel/api-client/admin';",
  'side-effect': "import '@yahel/api-client/admin';",
  'star re-export': "export * from '@yahel/api-client/admin';",
  'named re-export': "export { listUsers } from '@yahel/api-client/admin';",
  dynamic: "const admin = await import('@yahel/api-client/admin');",
  'vi.mock': "vi.mock('@yahel/api-client/admin');",
  require: "const admin = require('@yahel/api-client/admin');",
};

const writeJson = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
};

// A minimal workspace: the API client, the Admin app and one other app, both declaring the client as a dependency.
const check = (project, source) => {
  const root = mkdtempSync(join(tmpdir(), 'boundaries-'));
  workspaces.push(root);
  writeJson(join(root, 'packages/api-client/package.json'), { name: '@yahel/api-client', nx: { tags: ['type:data'] } });
  for (const name of ['admin', 'shell']) {
    writeJson(join(root, `apps/${name}/package.json`), { name: `@yahel/${name}`, nx: { tags: ['type:app'] }, dependencies: { '@yahel/api-client': 'workspace:*' } });
  }
  mkdirSync(join(root, `apps/${project}/src`));
  writeFileSync(join(root, `apps/${project}/src/feature.ts`), source);
  return spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
};

for (const [kind, source] of Object.entries(imports)) {
  test(`the Admin app may import @yahel/api-client/admin (${kind})`, () => {
    const result = check('admin', source);
    assert.equal(result.status, 0, result.stderr);
  });

  test(`any other project may not import @yahel/api-client/admin (${kind})`, () => {
    const result = check('shell', source);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /apps\/shell\/src\/feature\.ts: imports @yahel\/api-client\/admin, which only @yahel\/admin may import/);
  });
}

test('the root entry point stays open to every project', () => {
  const result = check('shell', "import { getSession } from '@yahel/api-client';");
  assert.equal(result.status, 0, result.stderr);
});
