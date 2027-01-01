import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(root, 'apps/web/src/app');
const entry = path.join(appDir, 'globals.css');
const source = fs.readFileSync(entry, 'utf8');
const imports = [...source.matchAll(/^@import\s+["']([^"']+)["'];\s*$/gm)].map((m) => m[1]);
const expectedPrefix = ['@castaminofen/ui/tokens.css', 'tailwindcss', './shell.css', './player.css', './design-reference.css'];
if (JSON.stringify(imports.slice(0, expectedPrefix.length)) !== JSON.stringify(expectedPrefix)) {
  throw new Error(`Global CSS foundation import order changed: ${imports.slice(0, expectedPrefix.length).join(', ')}`);
}
const modules = imports.slice(expectedPrefix.length);
if (modules.length < 10 || modules.some((item) => !item.startsWith('./styles/'))) {
  throw new Error(`Expected at least 10 ordered domain CSS modules; found ${modules.length}`);
}
const seen = new Set();
function assertBalanced(css, file) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = 0; i < css.length; i += 1) {
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) throw new Error(`${file}: unclosed CSS comment`);
      i = end + 1;
      continue;
    }
    const char = css[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    if (depth < 0) throw new Error(`${file}: unexpected closing brace at ${i}`);
  }
  if (quote) throw new Error(`${file}: unclosed string`);
  if (depth !== 0) throw new Error(`${file}: unbalanced braces (${depth})`);
}
let totalBytes = 0;
for (const specifier of modules) {
  if (seen.has(specifier)) throw new Error(`Duplicate CSS module import: ${specifier}`);
  seen.add(specifier);
  const file = path.resolve(appDir, specifier);
  if (!file.startsWith(path.join(appDir, 'styles') + path.sep) || !fs.existsSync(file)) {
    throw new Error(`Missing or out-of-scope CSS module: ${specifier}`);
  }
  const css = fs.readFileSync(file, 'utf8');
  if (!css.trim()) throw new Error(`Empty CSS module: ${specifier}`);
  assertBalanced(css, specifier);
  totalBytes += Buffer.byteLength(css);
}
const tokenFile = path.join(root, 'brand-assets/tokens.source.css');
const tokens = fs.readFileSync(tokenFile, 'utf8');
if (/--surface-overlay\s*:\s*var\(--surface-overlay\)/.test(tokens)) {
  throw new Error('Self-referential --surface-overlay token remains');
}
assertBalanced(tokens, 'brand-assets/tokens.source.css');
console.log(`CSS architecture verified: ${modules.length} ordered modules, ${totalBytes.toLocaleString()} CSS bytes, balanced syntax, canonical imports, and no self-referential surface-overlay token.`);
