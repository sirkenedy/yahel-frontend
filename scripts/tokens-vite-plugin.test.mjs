import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { yahelTokens } from '../packages/tokens/scripts/vite-plugin.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const consoleTokens = join(root, 'packages/tokens/dist/console-tokens.css');

test('starting the dev server rebuilds a stale token sheet', () => {
  const plugin = yahelTokens();
  plugin.config();
  writeFileSync(consoleTokens, readFileSync(consoleTokens, 'utf8').replace(/^.*--ws-size-console-dialog-xl:.*$/m, ''));
  assert.doesNotMatch(readFileSync(consoleTokens, 'utf8'), /--ws-size-console-dialog-xl:/);
  plugin.config();
  assert.match(readFileSync(consoleTokens, 'utf8'), /--ws-size-console-dialog-xl: 860px/);
});

test('runs for the dev server only, so parallel app builds never rewrite the tokens', () => {
  assert.equal(yahelTokens().apply, 'serve');
});

test('rebuilds when a token file is changed or added, and ignores other files', () => {
  const handlers = {};
  const watched = [];
  yahelTokens().configureServer({ watcher: { add: (path) => watched.push(path), on: (event, handler) => (handlers[event] = handler) } });
  assert.ok(watched[0].endsWith(join('packages', 'tokens', 'tokens') + '/'));
  assert.deepEqual(Object.keys(handlers).sort(), ['add', 'change']);
  writeFileSync(consoleTokens, '');
  handlers.change(join(root, 'packages/tokens/README.md'));
  assert.equal(readFileSync(consoleTokens, 'utf8'), '');
  handlers.add(join(root, 'packages/tokens/tokens/scale.json'));
  assert.match(readFileSync(consoleTokens, 'utf8'), /--ws-size-console-dialog-xl: 860px/);
});

test('every app builds its tokens when its dev server starts', () => {
  for (const app of ['admin', 'shell', 'accounts']) {
    const config = readFileSync(join(root, 'apps', app, 'vite.config.ts'), 'utf8');
    assert.match(config, /import \{ yahelTokens \} from '@yahel\/tokens\/vite';/, app);
    assert.match(config, /plugins: \[yahelTokens\(\),/, app);
  }
});
