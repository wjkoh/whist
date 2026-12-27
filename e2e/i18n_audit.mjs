#!/usr/bin/env node
// Whist i18n Integrity & Coverage Audit
// Verifies 100% EN/KO key parity, placeholder parity, zero unused keys, and Go/JS reference coverage.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS } from '../web/js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function assert(cond, msg) {
  if (!cond) {
    console.error('❌ i18n audit failed:', msg);
    process.exit(1);
  }
}

function extractPlaceholders(str) {
  return [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

const enKeys = Object.keys(STRINGS.en);
const koKeys = Object.keys(STRINGS.ko);

// 1. Key parity
const missingInKo = enKeys.filter((k) => !(k in STRINGS.ko));
const missingInEn = koKeys.filter((k) => !(k in STRINGS.en));
assert(missingInKo.length === 0, `Keys missing in KO: ${missingInKo.join(', ')}`);
assert(missingInEn.length === 0, `Keys missing in EN: ${missingInEn.join(', ')}`);

// 2. Placeholder parity (allow English-only plural {s})
for (const k of enKeys) {
  const enP = extractPlaceholders(STRINGS.en[k]).filter((p) => p !== 's');
  const koP = extractPlaceholders(STRINGS.ko[k]);
  assert(
    JSON.stringify(enP) === JSON.stringify(koP),
    `Placeholder mismatch on key "${k}": EN=${JSON.stringify(enP)} KO=${JSON.stringify(koP)}`
  );
  assert(STRINGS.en[k].trim().length > 0, `Empty EN string for "${k}"`);
  assert(STRINGS.ko[k].trim().length > 0, `Empty KO string for "${k}"`);
}

// 3. Collect all referenced keys from JS & Go sources
const sourceFiles = [
  'web/js/app.js',
  'web/js/ui/guide.js',
  'engine/rules.go',
  'engine/ai.go',
].map((rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')).join('\n');

const referenced = new Set();
for (const m of sourceFiles.matchAll(/\bt\(\s*[^,]+,\s*['"]([a-zA-Z0-9_]+)['"]/g)) {
  referenced.add(m[1]);
}
for (const m of sourceFiles.matchAll(/['"](coach_[a-zA-Z0-9_]+|tier[A-Z][a-zA-Z0-9_]*|tutStep[A-Za-z0-9_]+|reason_[a-zA-Z0-9_]+)['"]/g)) {
  referenced.add(m[1]);
}
for (const m of sourceFiles.matchAll(/Reasons\[[^\]]+\]\s*=\s*"([a-zA-Z0-9_]+)"/g)) {
  referenced.add(`reason_${m[1]}`);
}
// Dynamic prefix templates in app.js (e.g. `reason_${code}`)
for (const k of enKeys) {
  if (k.startsWith('reason_') || k.startsWith('coach_') || k.startsWith('tier') || k.startsWith('tutStep')) {
    if (sourceFiles.includes(k) || sourceFiles.includes(k.replace(/^reason_/, ''))) {
      referenced.add(k);
    }
  }
}

const missingKeys = [...referenced].filter((k) => !(k in STRINGS.en));
assert(missingKeys.length === 0, `Referenced keys missing in i18n.js: ${missingKeys.join(', ')}`);

const unusedKeys = enKeys.filter((k) => !referenced.has(k));
assert(unusedKeys.length === 0, `Unused dead keys in i18n.js: ${unusedKeys.join(', ')}`);

console.log(`✅ Whist i18n audit passed (${enKeys.length} EN/KO keys, 0 missing, 0 unused, 100% placeholder parity)`);
