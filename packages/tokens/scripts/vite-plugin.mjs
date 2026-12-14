import { execFileSync } from 'node:child_process';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'build-tokens.mjs');
const sources = join(here, '..', 'tokens') + sep;
const build = () => execFileSync(process.execPath, [script], { stdio: ['ignore', 'ignore', 'inherit'] });

/**
 * Builds `dist/` whenever Vite starts, and again when a token file changes. The apps import the generated CSS, and
 * a plain `vite` run does not build dependencies first: a stale `dist/` silently drops every token added since, and
 * a `var()` naming a missing token falls back to nothing (a dialog's `max-width` became none).
 */
export function yahelTokens() {
  return {
    name: 'yahel-tokens',
    config() {
      build();
    },
    configureServer(server) {
      server.watcher.add(sources);
      server.watcher.on('change', (file) => {
        if (file.startsWith(sources) && file.endsWith('.json')) build();
      });
    },
  };
}
