#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokensIn = (name) => new Set(readFileSync(join(pkg, '..', 'tokens', 'dist', name), 'utf8').match(/--ws-[a-z0-9-]+(?=:)/g));
const defined = tokensIn('tokens.css');
// The console's own tokens are loaded by console.css only, so no other stylesheet may use them.
const consoleOnly = tokensIn('console-tokens.css');
const dir = join(pkg, 'src', 'styles');
const errors = [];

for (const file of readdirSync(dir).filter((f) => f.endsWith('.css'))) {
  const css = readFileSync(join(dir, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/url\("data:[^"]*"\)/g, '');
  for (const name of new Set(css.match(/--ws-[a-z0-9-]+/g) ?? [])) {
    if (consoleOnly.has(name) && file !== 'console.css') errors.push(`${file}: ${name} is a console token, loaded by console.css only`);
    else if (!defined.has(name) && !consoleOnly.has(name)) errors.push(`${file}: unknown token ${name}`);
  }
  for (const raw of new Set(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g) ?? [])) {
    errors.push(`${file}: raw colour ${raw}; use a token`);
  }
}

if (errors.length) {
  console.error(`Component CSS check failed:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`Component CSS OK: every colour is a token and every token exists (${defined.size} shared, ${consoleOnly.size} console only).`);
