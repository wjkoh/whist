#!/usr/bin/env node
// Whist i18n Integrity & Coverage Audit
// Verifies 100% EN/KO key parity, placeholder parity, zero unused keys, and Go/JS reference coverage.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS } from '../web/js/i18n.js';
import { pickWhistBanter, WHIST_POKE_LINES } from '../web/js/ui/banter.js';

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

// 4. Bot avatar banter parity & zero-placeholder integrity
for (const lang of ['en', 'ko']) {
  for (const seat of [1, 2, 3]) {
    assert(WHIST_POKE_LINES[lang][seat]?.length === 3, `Missing poke lines for seat ${seat} (${lang})`);
    const scenarios = [
      { state: { trumpSuit: 1, dealer: seat, turnUpVisible: true, turnUpCard: 20, currentPlayer: 0, tricksWonByTeam: [0, 0], tricksWonBySeat: [0, 0, 0, 0], completedTricks: [], currentTrick: [], match: { points: [0, 0], games: [0, 0], gameGoal: 5 } }, aiLevel: 50, pokeCount: 1 },
      { state: { trumpSuit: 0, dealer: 0, turnUpVisible: false, currentPlayer: 0, tricksWonByTeam: [8, 2], tricksWonBySeat: [4, 1, 4, 1], completedTricks: Array(10).fill({}), currentTrick: [], match: { points: [4, 1], games: [1, 0], gameGoal: 5 } }, aiLevel: 75, pokeCount: 1 },
      { state: { trumpSuit: 2, dealer: 0, turnUpVisible: false, currentPlayer: seat, tricksWonByTeam: [2, 7], tricksWonBySeat: [1, 4, 1, 3], completedTricks: Array(9).fill({}), currentTrick: [{ player: 0, card: 2 }, { player: seat, card: 28 }], trickLeadSuit: 0, match: { points: [1, 4], games: [0, 1], gameGoal: 5 } }, aiLevel: 30, currentTrickWinner: seat, pokeCount: 1 },
      { state: { trumpSuit: 3, dealer: 0, turnUpVisible: false, currentPlayer: 0, tricksWonByTeam: [5, 5], tricksWonBySeat: [3, 2, 2, 3], completedTricks: Array(10).fill({}), currentTrick: [], match: { points: [0, 0], games: [0, 0], gameGoal: 5 } }, aiLevel: 50, pokeCount: 3 },
      { state: { trumpSuit: 3, dealer: 0, turnUpVisible: false, currentPlayer: 0, tricksWonByTeam: [5, 5], tricksWonBySeat: [3, 2, 2, 3], completedTricks: Array(10).fill({}), currentTrick: [], match: { points: [0, 0], games: [0, 0], gameGoal: 5 } }, aiLevel: 50, pokeCount: 5 },
    ];
    for (const ctx of scenarios) {
      const line = pickWhistBanter(seat, ctx, lang);
      assert(typeof line === 'string' && line.trim().length > 0, `Empty banter for seat ${seat} (${lang})`);
      assert(!/\{[a-zA-Z0-9_]+\}/.test(line), `Unresolved placeholder in banter (${lang}): ${line}`);
    }
  }
}

// 5. Cache-buster ?v= consistency across web/index.html and web/js/**/*.js
function listFiles(dir, exts) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.some((ext) => ent.name.endsWith(ext))) out.push(full);
  }
  return out;
}
const versionTokens = new Map();
for (const file of [path.join(ROOT, 'web/index.html'), ...listFiles(path.join(ROOT, 'web/js'), ['.js'])]) {
  const txt = fs.readFileSync(file, 'utf8');
  for (const m of txt.matchAll(/\?v=([A-Za-z0-9._-]+)/g)) {
    const v = m[1];
    if (!versionTokens.has(v)) versionTokens.set(v, []);
    versionTokens.get(v).push(path.relative(ROOT, file));
  }
}
assert(
  versionTokens.size === 1,
  `Mismatched ?v= cache-buster tokens across web/: ${JSON.stringify(Object.fromEntries(versionTokens))}`
);

console.log(`✅ Whist i18n, banter & asset-version audit passed (${enKeys.length} EN/KO keys, 0 missing, 0 unused, uniform ?v=${[...versionTokens.keys()][0]})`);
