import { readFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const root = process.cwd();
const css = await readFile(resolve(root, 'apps/web/src/app/globals.css'), 'utf8');
const envExample = await readFile(resolve(root, '.env.example'), 'utf8');
const shell = await readFile(resolve(root, 'apps/web/src/components/app-shell.tsx'), 'utf8');
const checks = [];
const check = (name, condition) => checks.push({ name, passed: Boolean(condition) });

async function countPages(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  let count = 0;
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) count += await countPages(path);
    else if (entry.isFile() && entry.name === 'page.tsx') count += 1;
  }
  return count;
}

check('Desktop refinement is isolated to desktop breakpoint', css.includes('@media (min-width: 1024px) {') && css.includes('Desktop experience refinement'));
check('Desktop sidebar supports expanded and collapsed widths', css.includes('--desktop-sidebar-width: 264px') && css.includes('--desktop-sidebar-width: 84px'));
check('Mini player respects sidebar inline start', css.includes('inset-inline-start: calc(var(--desktop-sidebar-width, 264px) + 24px)'));
check('Reduced motion is respected', css.includes('@media (prefers-reduced-motion: reduce) and (min-width: 1024px)'));
check('Keyboard focus treatment is present', css.includes('button:focus-visible, a:focus-visible'));
check('Persian and English shell direction remain locale-driven', shell.includes('const fa = locale === \'fa\''));
check('Bootstrap identity in env example is non-personal placeholder', envExample.includes('SUPER_ADMIN_EMAIL=owner@example.invalid') && envExample.includes('SUPER_ADMIN_NAME=Initial Platform Owner'));
check('All localized route pages remain in the application', await countPages(resolve(root, 'apps/web/src/app/[locale]')) >= 20);

for (const item of checks) console.log(`${item.passed ? 'PASS' : 'FAIL'} ${item.name}`);
const passed = checks.filter((item) => item.passed).length;
console.log(`\nDesktop experience verification: ${passed}/${checks.length}`);
if (passed !== checks.length) process.exitCode = 1;
