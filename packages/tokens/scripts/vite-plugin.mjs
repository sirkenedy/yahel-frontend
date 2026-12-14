import { execFileSync } from 'node:child_process';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'build-tokens.mjs');
const sources = join(here, '..', 'tokens') + sep;
const build = () => execFileSync(process.execPath, [script], { stdio: ['ignore', 'ignore', 'inherit'] });

/**
 * Builds `dist/` when the dev server starts, and again when a token file changes. The apps import the generated
 * CSS, and a plain `vite` run does not build dependencies first: a stale `dist/` silently drops every token added
 * since, and a `var()` naming a missing token falls back to nothing (a dialog's `max-width` became none). Builds
 * are left to nx, which builds the tokens once before the apps, so parallel app builds never rewrite them.
 */
export function yahelTokens({ logger = console } = {}) {
  const rebuild = (file) => {
    if (!file.startsWith(sources) || !file.endsWith('.json')) return;
    try {
      build();
    } catch {
      logger.error(`Tokens not rebuilt: fix ${file.slice(sources.length)}; the last good build stays in use.`);
    }
  };
  return {
    name: 'yahel-tokens',
    apply: 'serve',
    config() {
      build();
    },
    configureServer(server) {
      server.watcher.add(sources);
      server.watcher.on('change', rebuild);
      server.watcher.on('add', rebuild);
    },
  };
}
