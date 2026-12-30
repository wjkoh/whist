#!/usr/bin/env node
// Whist — Real Browser WASM Fresh-User Randomness & Non-Repetition Test
// Boots 5 completely fresh, isolated browser profiles (zero shared localStorage/workers)
// to verify every new user receives a unique random deal from web/whist.wasm, plus
// deals 50 consecutive unseeded rounds inside the live WASM worker to check deck/trump spread.

import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '../web');

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Chrome/Chromium binary');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(rootDir, cleanPath === '/' ? 'index.html' : cleanPath);
      if (!filePath.startsWith(rootDir)) { res.writeHead(403); res.end(); return; }
      fs.readFile(filePath, (err, data) => {
        if (err) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}/` });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function bootFreshBrowserAndReadDeal(chromeBin, targetUrl, idx) {
  const debugPort = 9560 + idx + Math.floor(Math.random() * 50);
  const userDataDir = `/tmp/whist-rng-user-${Date.now()}-${idx}`;
  const args = [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1280,800',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
  ];
  if (process.platform === 'linux') args.push('--no-sandbox', '--disable-dev-shm-usage');
  args.push('about:blank');

  const chrome = spawn(chromeBin, args, { stdio: 'ignore' });
  try {
    let wsUrl = null;
    for (let i = 0; i < 80; i++) {
      try {
        const pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        const p = pages.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
        if (p) { wsUrl = p.webSocketDebuggerUrl; break; }
      } catch {}
      await sleep(100);
    }
    if (!wsUrl) throw new Error(`Chrome failed to boot for user ${idx}`);

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const { resolve, reject } = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) reject(new Error(m.error.message));
        else resolve(m.result);
      }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const cur = ++id;
      pending.set(cur, { resolve, reject });
      ws.send(JSON.stringify({ id: cur, method, params }));
    });
    const evalJS = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result?.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url: targetUrl });

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const ready = await evalJS(`!!(window.__whistApp?.state?.hands?.[0]?.length === 13 && document.getElementById('loading-overlay')?.classList.contains('fade-out'))`);
      if (ready) break;
      await sleep(100);
    }

    const firstDeal = await evalJS(`({
      hands: window.__whistApp.state.hands,
      trump: window.__whistApp.state.trumpSuit,
      turnUp: window.__whistApp.state.turnUpCard,
    })`);

    let batchDeals = null;
    if (idx === 0) {
      // On user 0, also deal 50 consecutive unseeded rounds directly through the live WASM worker
      batchDeals = await evalJS(`(async () => {
        const app = window.__whistApp;
        const deals = [];
        for (let i = 0; i < 50; i++) {
          const r = await app.engine.call({ op: 'newRound', dealer: 3, roundNumber: i + 1, match: { gameGoal: 5, points: [0,0], games: [0,0], rubbers: [0,0] } });
          deals.push({ hands: r.state.hands, trump: r.state.trumpSuit, turnUp: r.state.turnUpCard });
        }
        return deals;
      })()`);
    }

    ws.close();
    return { firstDeal, batchDeals };
  } finally {
    try { chrome.kill('SIGKILL'); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  const chromeBin = findChromeBinary();
  const { server, url } = await startStaticServer(WEB_DIR);
  try {
    console.log('\n=== Whist Browser WASM Fresh-User Randomness Audit ===');
    const numUsers = 5;
    const seenFullDeals = new Set();
    const seenSouthHands = new Set();
    let batchDeals = null;

    for (let u = 0; u < numUsers; u++) {
      const { firstDeal, batchDeals: bd } = await bootFreshBrowserAndReadDeal(chromeBin, url, u);
      if (bd) batchDeals = bd;
      const flat = firstDeal.hands.flat();
      assert(flat.length === 52 && new Set(flat).size === 52, `User ${u} did not get 52 unique cards`);
      const fullKey = firstDeal.hands.map((h) => h.join(',')).join('|');
      const southKey = [...firstDeal.hands[0]].sort((a, b) => a - b).join(',');
      assert(!seenFullDeals.has(fullKey), `Fresh user ${u} got a repeated full deal!`);
      assert(!seenSouthHands.has(southKey), `Fresh user ${u} got a repeated South hand!`);
      seenFullDeals.add(fullKey);
      seenSouthHands.add(southKey);
      console.log(`  ✓ Fresh user #${u + 1}: unique 52-card deal (trump=${firstDeal.trump}, turnUp=${firstDeal.turnUp}, South=${firstDeal.hands[0].slice(0, 4).join(',')}…)`);
    }

    // Verify 50 consecutive unseeded WASM deals are all unique and span all 4 trump suits
    assert(Array.isArray(batchDeals) && batchDeals.length === 50, 'Expected 50 WASM batch deals');
    const batchKeys = new Set();
    const trumps = [0, 0, 0, 0];
    for (let i = 0; i < batchDeals.length; i++) {
      const d = batchDeals[i];
      const flat = d.hands.flat();
      assert(flat.length === 52 && new Set(flat).size === 52, `Batch deal ${i} invalid 52-card permutation`);
      const key = d.hands.map((h) => h.join(',')).join('|');
      assert(!batchKeys.has(key), `Duplicate deal inside 50 consecutive WASM rounds at #${i}`);
      batchKeys.add(key);
      trumps[d.trump]++;
    }
    assert(trumps.every((c) => c > 0), `Expected all 4 trump suits across 50 WASM deals, got ${JSON.stringify(trumps)}`);
    console.log(`  ✓ 50 consecutive live WASM deals: 50/50 unique, trump suit counts = [${trumps.join(', ')}]`);
    console.log('✅ WASM fresh-user entropy & non-repetition audit PASSED!\n');
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error('❌ WASM RNG TEST FAILED:', err);
  process.exit(1);
});
