import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Read the authored global stylesheet in the same source order used by its
 * @import graph. Package imports (tokens and Tailwind) are intentionally not
 * expanded; this helper is for static source assertions in repository checks.
 */
export function readGlobalCss(projectRoot = process.cwd()) {
  const appDir = resolve(projectRoot, 'apps/web/src/app');
  const entry = readFileSync(resolve(appDir, 'globals.css'), 'utf8');
  const imports = [...entry.matchAll(/^@import\s+["']([^"']+)["'];\s*$/gm)].map((match) => match[1]);
  const localImports = imports.filter((specifier) => specifier.startsWith('./'));
  return localImports
    .map((specifier) => readFileSync(resolve(appDir, specifier), 'utf8'))
    .join('\n');
}
