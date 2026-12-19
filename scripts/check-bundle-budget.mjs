#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Budgets are gzip kilobytes per app. What the browser loads first (the files the built index.html names) is budgeted
// as a whole; every other file, loaded later, is capped on its own. Changing one needs a line in docs/decisions.md.
const budgets = {
  shell: { firstJs: 135, firstCss: 12, laterJs: 30, laterCss: 16 },
  accounts: { firstJs: 150, firstCss: 19, laterJs: 30, laterCss: 16 },
};
const errors = [];

const kb = (path) => gzipSync(readFileSync(path)).length / 1024;

for (const [app, budget] of Object.entries(budgets)) {
  const dist = join('apps', app, 'dist');
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const first = new Set([...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1]));
  const assets = readdirSync(join(dist, 'assets')).filter((file) => /\.(js|css)$/.test(file)).map((file) => `assets/${file}`);
  for (const file of first) if (!existsSync(join(dist, file))) errors.push(`${app}: index.html names ${file}, which the build did not write`);
  const size = (files) => files.reduce((sum, file) => sum + kb(join(dist, file)), 0);
  const report = (key, value, limit) => {
    const line = `${app} ${key}: ${value.toFixed(1)} kB gzip (budget ${limit})`;
    console.log(line);
    if (value > limit) errors.push(line);
  };
  const firstFiles = [...first].filter((file) => existsSync(join(dist, file)));
  report('first-load JS', size(firstFiles.filter((file) => file.endsWith('.js'))), budget.firstJs);
  report('first-load CSS', size(firstFiles.filter((file) => file.endsWith('.css'))), budget.firstCss);
  const later = assets.filter((file) => !first.has(file));
  for (const [type, limit] of [['js', budget.laterJs], ['css', budget.laterCss]]) {
    const files = later.filter((file) => file.endsWith(`.${type}`)).map((file) => [file, kb(join(dist, file))]).sort((a, b) => b[1] - a[1]);
    const [largest] = files;
    console.log(`${app} later ${type.toUpperCase()}: ${files.length} files, largest ${largest ? `${largest[0]} ${largest[1].toFixed(1)}` : '0.0'} kB gzip (budget ${limit} each)`);
    for (const [file, value] of files) if (value > limit) errors.push(`${app} later ${file}: ${value.toFixed(1)} kB gzip (budget ${limit})`);
  }
}

if (errors.length) {
  console.error(`Bundle budget exceeded:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
