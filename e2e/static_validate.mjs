#!/usr/bin/env node
// Whist — Zero-Dependency Static HTML, JS, CSS, Manifest & Sitemap Validator
// Validates:
//   1. JS syntax (`node --check`) across all web/js/**/*.js and e2e/*.mjs files + local import resolution
//   2. HTML5 structural integrity of web/index.html (tag matching, duplicate IDs, button types, img alts, local links, OG/Twitter/canonical tags)
//   3. CSS structural balance in web/css/style.css (braces, parentheses, comments, quotes)
//   4. JSON schema & asset integrity of web/site.webmanifest
//   5. Well-formed XML & URLs in web/sitemap.xml and web/robots.txt

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB_DIR = path.join(ROOT, 'web');

const errors = [];
function fail(msg) {
  errors.push(msg);
}

function listFiles(dir, exts) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listFiles(full, exts));
    else if (exts.some((ext) => ent.name.endsWith(ext))) out.push(full);
  }
  return out;
}

// ==================== 1. JS SYNTAX & LOCAL IMPORT RESOLUTION ====================
const jsFiles = [
  ...listFiles(path.join(WEB_DIR, 'js'), ['.js', '.mjs']),
  ...listFiles(path.join(ROOT, 'e2e'), ['.js', '.mjs']),
];

for (const file of jsFiles) {
  const rel = path.relative(ROOT, file);
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    fail(`JS syntax error in ${rel}: ${(err.stderr || err.message).toString().trim()}`);
  }

  // Verify relative ES module imports resolve to real files on disk
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g)) {
    const spec = m[1].split('?')[0].split('#')[0];
    const resolved = path.resolve(path.dirname(file), spec);
    if (!fs.existsSync(resolved)) {
      fail(`Broken JS import in ${rel}: "${m[1]}" -> ${path.relative(ROOT, resolved)} not found`);
    }
  }
}

// ==================== 2. HTML5 VALIDATION (web/index.html) ====================
const htmlPath = path.join(WEB_DIR, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

if (!/^\s*<!DOCTYPE html>/i.test(html)) {
  fail('web/index.html missing <!DOCTYPE html> declaration');
}

// Strip comments and raw script/style text bodies before tag balancing
const strippedHtml = html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '<script></script>')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '<style></style>');

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const stack = [];
const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
let tm;
while ((tm = tagRe.exec(strippedHtml)) !== null) {
  const full = tm[0];
  const tag = tm[1].toLowerCase();
  const attrs = tm[2] || '';
  const isClose = full.startsWith('</');
  const isSelfClose = full.endsWith('/>');

  if (isClose) {
    if (stack.length === 0) {
      fail(`web/index.html unexpected closing tag </${tag}>`);
    } else {
      const top = stack.pop();
      if (top !== tag) {
        fail(`web/index.html mismatched closing tag </${tag}> (expected </${top}>)`);
      }
    }
  } else if (!VOID_TAGS.has(tag) && !isSelfClose) {
    stack.push(tag);
  }

  // Element-level accessibility & hygiene checks on opening tags
  if (!isClose) {
    if (tag === 'button' && !/\btype\s*=\s*["'](?:button|submit|reset)["']/i.test(attrs)) {
      fail(`web/index.html <button${attrs}> missing explicit type="button|submit|reset"`);
    }
    if (tag === 'img' && !/\balt\s*=/i.test(attrs)) {
      fail(`web/index.html <img${attrs}> missing alt attribute`);
    }
  }
}
if (stack.length > 0) {
  fail(`web/index.html unclosed tags: ${stack.join(', ')}`);
}

// Duplicate ID check
const seenIds = new Set();
for (const m of strippedHtml.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)) {
  const id = m[1];
  if (seenIds.has(id)) {
    fail(`web/index.html duplicate id="${id}"`);
  }
  seenIds.add(id);
}

// Local href/src resolution check
for (const m of strippedHtml.matchAll(/\b(?:href|src)\s*=\s*["'](\.\/[^"']+)["']/g)) {
  const ref = m[1].split('?')[0].split('#')[0];
  const resolved = path.resolve(WEB_DIR, ref);
  if (!fs.existsSync(resolved)) {
    fail(`web/index.html broken local asset link: "${m[1]}"`);
  }
}

// SEO & social card tag checks
const requiredMetaPatterns = [
  [/<link\s+rel="canonical"\s+href="https:\/\/whist\.wjkoh\.com\/"/, 'canonical link'],
  [/<meta\s+property="og:title"/, 'og:title'],
  [/<meta\s+property="og:description"/, 'og:description'],
  [/<meta\s+property="og:image"\s+content="https:\/\/whist\.wjkoh\.com\/assets\/og-image\.png"/, 'og:image'],
  [/<meta\s+name="twitter:card"\s+content="summary_large_image"/, 'twitter:card'],
  [/<link\s+rel="apple-touch-icon"/, 'apple-touch-icon'],
  [/<link\s+rel="manifest"\s+href="\.\/site\.webmanifest"/, 'site.webmanifest link'],
];
for (const [re, label] of requiredMetaPatterns) {
  if (!re.test(html)) {
    fail(`web/index.html missing required ${label}`);
  }
}

// ==================== 3. CSS STRUCTURAL VALIDATION ====================
const cssPath = path.join(WEB_DIR, 'css/style.css');
const css = fs.readFileSync(cssPath, 'utf8');
let braceDepth = 0;
let parenDepth = 0;
let inComment = false;
let quote = null;
for (let i = 0; i < css.length; i++) {
  const ch = css[i];
  const next = css[i + 1];
  if (inComment) {
    if (ch === '*' && next === '/') {
      inComment = false;
      i++;
    }
    continue;
  }
  if (quote) {
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === quote) quote = null;
    continue;
  }
  if (ch === '/' && next === '*') {
    inComment = true;
    i++;
    continue;
  }
  if (ch === '"' || ch === "'") {
    quote = ch;
    continue;
  }
  if (ch === '{') braceDepth++;
  else if (ch === '}') {
    braceDepth--;
    if (braceDepth < 0) fail('web/css/style.css has extra closing brace "}"');
  } else if (ch === '(') parenDepth++;
  else if (ch === ')') {
    parenDepth--;
    if (parenDepth < 0) fail('web/css/style.css has extra closing parenthesis ")"');
  }
}
if (inComment) fail('web/css/style.css has unclosed /* comment');
if (quote) fail(`web/css/style.css has unclosed ${quote} string`);
if (braceDepth !== 0) fail(`web/css/style.css unbalanced braces (depth=${braceDepth})`);
if (parenDepth !== 0) fail(`web/css/style.css unbalanced parentheses (depth=${parenDepth})`);

// ==================== 4. WEB MANIFEST VALIDATION ====================
const manifestPath = path.join(WEB_DIR, 'site.webmanifest');
try {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!manifest.name || !manifest.short_name || !manifest.start_url) {
    fail('web/site.webmanifest missing name, short_name, or start_url');
  }
  if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
    fail('web/site.webmanifest missing icons array');
  } else {
    for (const ic of manifest.icons) {
      const iconFile = path.resolve(WEB_DIR, ic.src || '');
      if (!ic.src || !fs.existsSync(iconFile)) {
        fail(`web/site.webmanifest icon not found: ${ic.src}`);
      }
    }
  }
} catch (err) {
  fail(`web/site.webmanifest invalid JSON: ${err.message}`);
}

// ==================== 5. SITEMAP & ROBOTS VALIDATION ====================
const sitemapPath = path.join(WEB_DIR, 'sitemap.xml');
const sitemap = fs.readFileSync(sitemapPath, 'utf8');
if (!sitemap.startsWith('<?xml ')) fail('web/sitemap.xml missing XML declaration');
if (!sitemap.includes('<urlset ') || !sitemap.includes('</urlset>')) fail('web/sitemap.xml missing <urlset> root');
if (!sitemap.includes('<loc>https://whist.wjkoh.com/</loc>')) fail('web/sitemap.xml missing canonical root URL');
const openUrl = (sitemap.match(/<url>/g) || []).length;
const closeUrl = (sitemap.match(/<\/url>/g) || []).length;
if (openUrl === 0 || openUrl !== closeUrl) fail(`web/sitemap.xml unbalanced <url> tags (${openUrl} vs ${closeUrl})`);

const robotsPath = path.join(WEB_DIR, 'robots.txt');
const robots = fs.readFileSync(robotsPath, 'utf8');
if (!robots.includes('Sitemap: https://whist.wjkoh.com/sitemap.xml')) {
  fail('web/robots.txt missing Sitemap directive');
}

if (errors.length > 0) {
  console.error('❌ Static validation failed:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(
  `✅ Static validation passed (${jsFiles.length} JS/MJS files syntax+imports, HTML5 tags & ${seenIds.size} unique IDs, CSS braces, manifest, sitemap, robots.txt)`
);
