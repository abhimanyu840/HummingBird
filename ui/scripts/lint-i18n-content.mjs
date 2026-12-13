import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const enPath = resolve(__dirname, '../packages/shell/src/i18n/en.json');

const BANNED_PATTERNS = [
  /\bTODO\b/i,
  /\bFIXME\b/i,
  /\blorem\s+ipsum\b/i,
  /\bstack\s*trace\b/i,
  /\bundefined\b/i,
  /\bNaN\b/,
  /\bconsole\.log\b/i,
];

function walkStrings(node, prefix, violations) {
  if (typeof node === 'string') {
    const trimmed = node.trim();
    if (trimmed.length === 0) {
      violations.push(`${prefix}: empty string value`);
      return;
    }
    for (const pattern of BANNED_PATTERNS) {
      if (pattern.test(trimmed)) {
        violations.push(`${prefix}: matches banned pattern ${pattern} -> "${trimmed}"`);
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => walkStrings(item, `${prefix}[${idx}]`, violations));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, val] of Object.entries(node)) {
      const nextPrefix = prefix ? `${prefix}.${key}` : key;
      walkStrings(val, nextPrefix, violations);
    }
  }
}

const raw = readFileSync(enPath, 'utf8');
const parsed = JSON.parse(raw);
const violations = [];
walkStrings(parsed, '', violations);

if (violations.length > 0) {
  console.error(`i18n content lint failed with ${violations.length} violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`i18n content lint passed (${enPath}).`);
