import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-bundle-budget.mjs');
const workspaces = [];
after(() => workspaces.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

// Random bytes do not compress, so a file's gzip size is close to its length.
const bytes = (kb) => Buffer.from(Array.from({ length: Math.round(kb * 1024) }, () => Math.floor(Math.random() * 256)));

/** A built app: `first` are the files index.html names, `later` the others. Sizes in kB. */
function built(apps) {
  const root = mkdtempSync(join(tmpdir(), 'budget-'));
  workspaces.push(root);
  for (const [app, { first, later }] of Object.entries(apps)) {
    const assets = join(root, 'apps', app, 'dist', 'assets');
    mkdirSync(assets, { recursive: true });
    const tags = Object.keys(first).map((file) => (file.endsWith('.css') ? `<link rel="stylesheet" href="/assets/${file}">` : `<script type="module" src="/assets/${file}"></script>`));
    writeFileSync(join(root, 'apps', app, 'dist', 'index.html'), `<!doctype html><html><head>${tags.join('')}</head></html>`);
    for (const [file, kb] of Object.entries({ ...first, ...later })) writeFileSync(join(assets, file), bytes(kb));
  }
  return spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
}

const fine = { first: { 'index-a.js': 100, 'index-a.css': 10 }, later: { 'page-a.js': 20, 'page-a.css': 3 } };

test('passes when the first load and every later file are within budget, one line per check', () => {
  const run = built({ shell: fine, accounts: fine });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /accounts first-load JS: 10\d\.\d kB gzip \(budget 150\)/);
  assert.match(run.stdout, /accounts later JS: 1 files, largest assets\/page-a\.js/);
});

test('counts only what index.html names as the first load, so a later page does not add to it', () => {
  const run = built({ shell: fine, accounts: { ...fine, later: { 'a.js': 25, 'b.js': 25, 'c.js': 25 } } });
  assert.equal(run.status, 0, run.stderr);
});

test('fails with every check over its budget listed', () => {
  const run = built({ shell: fine, accounts: { first: { 'index-a.js': 160, 'index-a.css': 10 }, later: { 'big.js': 31, 'big.css': 17 } } });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /accounts first-load JS: 16\d\.\d kB gzip \(budget 150\)/);
  assert.match(run.stderr, /accounts later assets\/big\.js: 3\d\.\d kB gzip \(budget 30\)/);
  assert.match(run.stderr, /accounts later assets\/big\.css: 1\d\.\d kB gzip \(budget 16\)/);
});
