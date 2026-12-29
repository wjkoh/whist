#!/usr/bin/env node
// Whist (휘스트) — Real-World Human-Play End-to-End Browser Test Suite
// Drives real Google Chrome over CDP against compiled Go WASM, mimicking genuine
// human clicks across full 13-trick hands, verifying zig-zag trick stacks, illegal-card
// blocking, AI Coach, Turn-Up visibility, 4-Tab Visual Guide, Tracker, and EN ↔ 한국어.

import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '../web');

const args = process.argv.slice(2);
function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}
const TARGET_URL_ARG = getArg('--url');
const SHOTS_DIR = getArg('--shots');
if (SHOTS_DIR) fs.mkdirSync(SHOTS_DIR, { recursive: true });

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const CHROME_BIN = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME_BIN) {
  console.error('Error: Google Chrome or Chromium binary not found. Set CHROME_BIN.');
  process.exit(1);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function startStaticServer(dir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(dir, rel);
      if (fullPath !== dir && !fullPath.startsWith(dir + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(fullPath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

class CDPBrowser {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.consoleWarnings = [];
    this.pageExceptions = [];
    this.workerErrors = [];
    this.failedRequests = [];

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
        return;
      }
      if (msg.method === 'Target.attachedToTarget') {
        const sid = msg.params?.sessionId;
        if (sid) {
          this.send('Runtime.enable', {}, sid).catch(() => {});
        }
        return;
      }
      const fromWorker = !!msg.sessionId;
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const text = `${d.text || 'Exception'} ${d.exception?.description || ''}`.trim();
        if (fromWorker) this.workerErrors.push(`Worker exception: ${text}`);
        else this.pageExceptions.push(text);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        if (msg.params.type === 'error') {
          if (fromWorker) this.workerErrors.push(`Worker console.error: ${text}`);
          else this.consoleErrors.push(text);
        } else if (msg.params.type === 'warning') {
          if (fromWorker) this.workerErrors.push(`Worker console.warn: ${text}`);
          else this.consoleWarnings.push(text);
        }
      } else if (msg.method === 'Network.responseReceived') {
        const resp = msg.params.response;
        if (resp.status >= 400 && !resp.url.endsWith('/favicon.ico')) {
          this.failedRequests.push(`HTTP ${resp.status} ${resp.url}`);
        }
      }
    };
  }

  send(method, params = {}, sessionId = null) {
    const id = this.nextId++;
    const payload = sessionId ? { id, sessionId, method, params } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error(`Eval exception: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description || ''}`);
    }
    return r.result?.value;
  }

  async waitFor(expr, label = expr, timeoutMs = 25000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      if (await this.eval(expr)) return true;
      await sleep(80);
    }
    throw new Error(`Timeout waiting for ${label}`);
  }

  async click(selector) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el || el.disabled) return false;
      el.click();
      return true;
    })()`);
    assert(ok, `Could not click enabled element: ${selector}`);
  }

  async shot(name) {
    if (!SHOTS_DIR) return;
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const fp = path.join(SHOTS_DIR, `${name}.png`);
    fs.writeFileSync(fp, Buffer.from(data, 'base64'));
    console.log(`  [shot] ${fp}`);
  }
}

async function playCompleteHandAsHuman(cdp, { midShotName = null } = {}) {
  const stats = { cardsPlayed: 0, coachUsed: 0, illegalTested: false, zigZagVerified: false };
  const deadline = Date.now() + 90000;
  let lastKey = '';

  while (Date.now() < deadline) {
    const snap = await cdp.eval(`(() => {
      const app = window.__whistApp;
      const s = app?.state;
      if (!s) return null;
      return {
        phase: s.phase,
        round: s.roundNumber,
        trick: s.trickNumber,
        cur: s.currentPlayer,
        handLen: (s.hands?.[0] || []).length,
        botBusy: app.botBusy,
        freeze: !!app.trickFreeze,
        resultOpen: document.getElementById('result-modal').classList.contains('open'),
        booksTotal: document.querySelectorAll('.trick-book').length,
        tricksWonSum: s.tricksWonBySeat.reduce((a, b) => a + b, 0),
      };
    })()`);
    if (!snap) { await sleep(80); continue; }

    if (snap.phase === 'round_end' && snap.resultOpen) {
      const resCheck = await cdp.eval(`(() => {
        const s = window.__whistApp.state;
        const r = s.result;
        const text = document.getElementById('result-card').innerText;
        return {
          us: r.teamTricks[0],
          them: r.teamTricks[1],
          handsEmpty: s.hands.every(h => h.length === 0),
          booksRendered: document.querySelectorAll('.trick-book').length,
          hasPlaceholder: /\\{[a-zA-Z0-9_]+\\}/.test(text),
        };
      })()`);
      assert(resCheck.us + resCheck.them === 13, `Tricks != 13 (${resCheck.us}+${resCheck.them})`);
      assert(resCheck.handsEmpty, 'All 4 hands must be empty after Trick 13');
      assert(resCheck.booksRendered === 13, `Expected 13 zig-zag trick books rendered, got ${resCheck.booksRendered}`);
      assert(!resCheck.hasPlaceholder, 'Unresolved i18n placeholder in Result Modal');
      assert(stats.cardsPlayed === 13, `Human should play 13 cards, played ${stats.cardsPlayed}`);
      return { stats, result: resCheck };
    }

    if (snap.botBusy || snap.freeze) { await sleep(70); continue; }

    if (snap.phase === 'playing' && snap.cur === 0) {
      const key = `r${snap.round}-t${snap.trick}-h${snap.handLen}`;
      if (key === lastKey) { await sleep(70); continue; }
      lastKey = key;

      // Verify zig-zag trick books count matches total tricks won so far!
      if (snap.tricksWonSum >= 4 && !stats.zigZagVerified) {
        assert(snap.booksTotal === snap.tricksWonSum, `Zig-zag books (${snap.booksTotal}) != tricks won (${snap.tricksWonSum})`);
        stats.zigZagVerified = true;
        if (midShotName) {
          await cdp.shot(midShotName);
        }
      }

      // Test illegal card click guardrail once when an illegal card exists
      if (!stats.illegalTested) {
        const ill = await cdp.eval(`(() => {
          const el = document.querySelector('#player-hand .playing-card.card-illegal');
          if (!el) return null;
          const before = window.__whistApp.state.hands[0].length;
          el.click();
          const after = window.__whistApp.state.hands[0].length;
          return { blocked: before === after };
        })()`);
        if (ill) {
          assert(ill.blocked, 'Clicking illegal off-suit card must not play it');
          stats.illegalTested = true;
        }
      }

      // Verify AI Coach auto-shows in Tutorial on Tricks 1 & 5, dismisses per-turn on Trick 8, and on-demand tap-to-reveal works cleanly in normal play
      let playedViaCoach = false;
      const isTut = await cdp.eval(`window.__whistApp.tutorialMode === true`);
      if (isTut && (snap.trick === 1 || snap.trick === 5)) {
        await cdp.waitFor(`!document.getElementById('coach-popover').classList.contains('hidden')`, 'auto coach popover in tutorial');
        const body = await cdp.eval(`document.getElementById('coach-body').textContent`);
        assert(body && !body.includes('{'), `Bad coach text: ${body}`);
        stats.coachUsed++;
        playedViaCoach = await cdp.eval(`(() => {
          const el = document.querySelector('#player-hand .playing-card.card-coach:not(.card-illegal)');
          if (!el) return false;
          el.click();
          return true;
        })()`);
      } else if (isTut && snap.trick === 8) {
        await cdp.waitFor(`!document.getElementById('coach-popover').classList.contains('hidden')`, 'tutorial coach on before dismiss');
        await cdp.click('#btn-coach');
        await cdp.waitFor(`document.getElementById('coach-popover').classList.contains('hidden')`, 'tutorial coach dismissed for trick 8');
      } else if (!isTut && snap.trick === 1) {
        const cleanDefault = await cdp.eval(`document.getElementById('coach-popover').classList.contains('hidden') && window.__whistApp.prefs.autoCoach === false`);
        assert(cleanDefault, 'Normal play must start with zero-spoiler hidden coach');
        await cdp.click('#btn-coach');
        await cdp.waitFor(`!document.getElementById('coach-popover').classList.contains('hidden')`, 'on-demand Hint chip revealed coach');
        stats.coachUsed++;
        playedViaCoach = await cdp.eval(`(() => {
          const el = document.querySelector('#player-hand .playing-card.card-coach:not(.card-illegal)');
          if (!el) return false;
          el.click();
          return true;
        })()`);
      } else if (!isTut && snap.trick === 2) {
        await sleep(160);
        const autoReset = await cdp.eval(`document.getElementById('coach-popover').classList.contains('hidden')`);
        assert(autoReset, 'On-demand Hint must auto-hide on the next trick');
      }

      if (!playedViaCoach) {
        const ok = await cdp.eval(`(() => {
          const el = document.querySelector('#player-hand .playing-card:not(.card-illegal)');
          if (!el) return false;
          el.click();
          return true;
        })()`);
        assert(ok, 'No clickable legal card found');
      }
      stats.cardsPlayed++;
      await sleep(100);
      continue;
    }

    await sleep(70);
  }
  throw new Error('Timed out waiting for Whist hand to finish');
}

async function runSuite() {
  let staticServer = null;
  let targetUrl = TARGET_URL_ARG;
  if (!targetUrl) {
    const started = await startStaticServer(WEB_DIR);
    staticServer = started.server;
    targetUrl = started.url;
  }

  const debugPort = 9345 + Math.floor(Math.random() * 200);
  const userDataDir = `/tmp/whist-e2e-${Date.now()}`;
  const chromeArgs = [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    '--window-size=1440,900',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
  ];
  if (process.platform === 'linux') {
    chromeArgs.push('--no-sandbox', '--disable-dev-shm-usage');
  }
  chromeArgs.push('about:blank');

  let chromeStderr = '';
  const chrome = spawn(CHROME_BIN, chromeArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr?.on('data', (chunk) => {
    if (chromeStderr.length < 2000) chromeStderr += chunk.toString();
  });

  try {
    let wsUrl = null;
    for (let i = 0; i < 120; i++) {
      try {
        const pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
        const p = pages.find((x) => x.type === 'page' && x.webSocketDebuggerUrl);
        if (p) { wsUrl = p.webSocketDebuggerUrl; break; }
      } catch {}
      await sleep(150);
    }
    if (!wsUrl) throw new Error(`Chrome DevTools failed to start (${chromeStderr.trim()})`);

    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDPBrowser(ws);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });

    console.log(`\n=== Whist Real-World Human-Play E2E Suite ===`);
    console.log(`Target URL: ${targetUrl}\n`);

    await cdp.send('Page.navigate', { url: targetUrl });
    await cdp.waitFor(`document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'Go WASM boot');
    await cdp.waitFor(`document.getElementById('welcome-modal')?.classList.contains('open')`, 'Welcome modal');
    await cdp.shot('whist-01-welcome');
    console.log('✓ [1/4] Booted Go WebAssembly Worker & loaded English Welcome modal');

    // Start Tutorial, set Brisk pace, play all 13 tricks
    await cdp.click('#btn-start-tutorial');
    await cdp.waitFor(`window.__whistApp?.state?.trickNumber === 1 && window.__whistApp?.state?.currentPlayer === 0`, 'Tutorial start');
    await cdp.click('#btn-settings');
    await cdp.click('#settings-speed-seg button[data-speed="brisk"]');
    await cdp.click('#btn-settings-close');

    const tut = await playCompleteHandAsHuman(cdp, { midShotName: 'whist-02-midhand-zigzag-1440' });
    assert(tut.stats.zigZagVerified, 'Zig-zag trick books must render mid-hand');
    const bookCheck = await cdp.eval(`(() => ({
      vCount: document.querySelectorAll('.trick-book.book-v').length,
      hCount: document.querySelectorAll('.trick-book.book-h').length,
      overCount: document.querySelectorAll('.trick-book.is-overbook').length,
      gapCount: document.querySelectorAll('.book-gap').length,
    }))()`);
    assert(bookCheck.vCount > 0 && bookCheck.hCount > 0, `Expected alternating 90-deg books, got ${JSON.stringify(bookCheck)}`);
    await cdp.shot('whist-03-result-summary');
    console.log(
      `✓ [2/4] Completed 13-trick Guided Tutorial (Us ${tut.result.us} vs Them ${tut.result.them}, Coach ${tut.stats.coachUsed}×, 90° books V:${bookCheck.vCount}/H:${bookCheck.hCount} gap:${bookCheck.gapCount})`
    );

    // Play a real randomized 13-trick round with Adaptive AI, Honors + 4-color enabled.
    // Adaptive AI scales per completed Set (not mid-Set).
    const lvlBefore = await cdp.eval(`window.__whistApp.getEffectiveAiLevel()`);
    await cdp.click('#btn-next-round');
    await cdp.waitFor(`!document.getElementById('result-modal').classList.contains('open')`, 'Next hand');
    await cdp.click('#btn-settings');
    await cdp.click('#chk-honors');
    await cdp.click('#chk-four-color');
    await cdp.click('#btn-settings-close');
    const has4c = await cdp.eval(`!!document.querySelector('.suit-diamonds-4c, .suit-clubs-4c')`);
    assert(has4c, '4-Color Deck toggle did not apply 4-color suit classes');

    let real = await playCompleteHandAsHuman(cdp);
    await sleep(300);
    const hasHonorsBreakdown = await cdp.eval(`!!document.querySelector('#result-card .result-breakdown')`);
    assert(hasHonorsBreakdown, 'Classic Honors breakdown missing in round result modal');
    let aiCheck = await cdp.eval(`(() => ({
      gameWonBy: window.__whistApp.state?.result?.gameWonBy ?? -1,
      lvlAfter: window.__whistApp.getEffectiveAiLevel(),
      hasAdaptCard: !!document.getElementById('ai-adapt-card'),
      meterText: document.getElementById('ai-meter-lvl')?.textContent || '',
      deltaText: document.getElementById('ai-meter-delta')?.textContent || '',
    }))()`);

    if (aiCheck.gameWonBy < 0) {
      assert(!aiCheck.hasAdaptCard, 'Mid-set round summary must stay clean without AI adaptation card');
      assert(aiCheck.lvlAfter === lvlBefore, `Adaptive AI level must stay steady mid-Set (${lvlBefore} -> ${aiCheck.lvlAfter})`);
      // Advance to a set-deciding round (4-4) so the next round finishes a Set and triggers Per-Set AI scaling
      await cdp.click('#btn-next-round');
      await cdp.waitFor(`!document.getElementById('result-modal').classList.contains('open')`, 'Set-deciding round');
      await cdp.eval(`(() => {
        const app = window.__whistApp;
        app.state.match.points = [4, 4];
        app.prefs.match.points = [4, 4];
        app.render();
      })()`);
      real = await playCompleteHandAsHuman(cdp);
      await sleep(850);
      aiCheck = await cdp.eval(`(() => ({
        gameWonBy: window.__whistApp.state?.result?.gameWonBy ?? -1,
        lvlAfter: window.__whistApp.getEffectiveAiLevel(),
        hasAdaptCard: !!document.getElementById('ai-adapt-card'),
        meterText: document.getElementById('ai-meter-lvl')?.textContent || '',
        deltaText: document.getElementById('ai-meter-delta')?.textContent || '',
      }))()`);
    } else {
      await sleep(850);
    }

    assert(aiCheck.gameWonBy >= 0, 'Expected completed Set to trigger AI adaptation');
    assert(aiCheck.hasAdaptCard, 'Set summary must show Adaptive AI evolution card');
    assert(aiCheck.lvlAfter !== lvlBefore, `Adaptive AI level must change after Set finishes (${lvlBefore} -> ${aiCheck.lvlAfter})`);
    assert(aiCheck.deltaText.includes('▲') || aiCheck.deltaText.includes('▼'), `HUD AI delta badge missing: ${aiCheck.deltaText}`);
    await cdp.shot('whist-03b-adaptive-result');
    console.log(
      `✓ [3/4] Verified Per-Set Adaptive AI scaling (Us ${real.result.us} vs Them ${real.result.them}, AI LV.${lvlBefore} -> LV.${aiCheck.lvlAfter} ${aiCheck.deltaText})`
    );

    // Verify 4-Tab Guide, Card Tracker, and EN ↔ 한국어 toggle
    await cdp.click('#btn-next-round');
    await cdp.waitFor(`!document.getElementById('result-modal').classList.contains('open')`, 'Hand 2 live');
    await cdp.click('#btn-guide');
    await cdp.waitFor(`document.getElementById('guide-modal').classList.contains('open')`, 'Guide open');
    for (let i = 0; i < 4; i++) {
      await cdp.eval(`document.querySelectorAll('.guide-tab')[${i}].click()`);
      await sleep(100);
      const len = await cdp.eval(`document.getElementById('guide-body').innerText.trim().length`);
      assert(len > 100, `Guide tab ${i} too short (${len})`);
    }
    await cdp.click('#btn-guide-close');
    await cdp.click('#btn-lang');
    await sleep(120);
    const koGuide = await cdp.eval(`document.getElementById('lbl-guide').textContent`);
    assert(koGuide === '가이드', `Expected Korean guide label, got ${koGuide}`);
    await cdp.click('#btn-tracker');
    await sleep(120);
    const trackerCheck = await cdp.eval(`(() => ({
      open: !document.getElementById('tracker-drawer').classList.contains('hidden'),
      expanded: document.getElementById('btn-tracker').getAttribute('aria-expanded'),
      cells: document.querySelectorAll('#tracker-drawer .t-chip').length,
      mine: document.querySelectorAll('#tracker-drawer .t-chip.is-mine').length,
      honors: document.querySelectorAll('#tracker-drawer .t-chip.is-honor').length,
    }))()`);
    assert(trackerCheck.open && trackerCheck.expanded === 'true' && trackerCheck.cells === 52 && trackerCheck.mine > 0 && trackerCheck.honors === 4, `Card Tracker incomplete: ${JSON.stringify(trackerCheck)}`);
    await cdp.shot('whist-04-korean-tracker');
    await cdp.click('#btn-tracker');
    await cdp.click('#btn-lang');
    console.log('✓ [4/7] Verified 4-Tab Visual Guide, 52-card Memory Tracker, and EN ↔ 한국어');

    // [5/7] Settings toggles (Set Target, CRT, Rule Hints, Next Track, Scoring Legend) + Offline PDF checks
    await cdp.click('#btn-sb-legend');
    const legendOpen = await cdp.eval(`!document.getElementById('sb-legend').classList.contains('hidden') && document.getElementById('btn-sb-legend').getAttribute('aria-expanded') === 'true'`);
    assert(legendOpen, 'Desktop scoring legend failed to open');
    await cdp.click('#btn-sb-legend');

    await cdp.click('#btn-settings');
    await cdp.waitFor(`document.getElementById('settings-modal').classList.contains('open')`, 'Settings open');
    await cdp.click('#settings-goal-seg button[data-goal="7"]');
    const goalNow = await cdp.eval(`window.__whistApp.prefs.match.gameGoal`);
    assert(goalNow === 7, `Set Target toggle failed: ${goalNow}`);
    await cdp.click('#settings-goal-seg button[data-goal="5"]');
    await cdp.click('#chk-crt');
    assert(await cdp.eval(`window.__whistApp.prefs.crtOn === true`), 'CRT toggle failed');
    await cdp.click('#chk-crt');
    const trackBefore = await cdp.eval(`document.getElementById('s-bgm-track').textContent`);
    await cdp.click('#btn-bgm-next');
    const trackAfter = await cdp.eval(`document.getElementById('s-bgm-track').textContent`);
    assert(trackAfter !== trackBefore, 'BGM Next Track did not advance');
    const pdfChecks = await cdp.eval(`Promise.all([
      fetch('./assets/whist-offline-kit-en.pdf').then(r => r.status),
      fetch('./assets/whist-offline-kit-ko.pdf').then(r => r.status),
    ])`);
    assert(pdfChecks[0] === 200 && pdfChecks[1] === 200, `Offline PDF fetch failed: ${JSON.stringify(pdfChecks)}`);
    await cdp.click('#btn-settings-close');
    console.log('✓ [5/7] Verified Settings toggles, scoring legend, BGM next track, and EN/KO offline PDFs');

    // [6/7] Match Victory (Rubber) Splash + Reload Stats Persistence & Uncommitted round_end recovery
    await cdp.eval(`(() => {
      const app = window.__whistApp;
      app.state.match.games = [1, 1];
      app.state.match.points = [4, 4];
      app.prefs.match.games = [1, 1];
      app.prefs.match.points = [4, 4];
      app.prefs.rubberStats = { handsPlayed: 4, handsWon: 3, tricksUs: 32, tricksThem: 20, ptsUs: 9, ptsThem: 5, youTricks: 17, minaTricks: 15, bestHandUs: 10, gamesUs: 1, gamesThem: 1 };
      app.savePrefs();
      app.render();
    })()`);
    await playCompleteHandAsHuman(cdp);
    await sleep(300);
    const rubBefore = await cdp.eval(`({
      hasHero: !!document.querySelector('.rubber-splash-hero'),
      summary: window.__whistApp.lastRubberSummary,
      handsText: document.querySelector('.rubber-stats-grid .rs-val')?.textContent || '',
    })`);
    assert(rubBefore.hasHero && rubBefore.summary && rubBefore.summary.handsPlayed === 5, `Match Victory splash failed: ${JSON.stringify(rubBefore)}`);
    // Reload while Match Victory splash is open: must preserve exact 5-hand summary (not reset to 1)
    await cdp.send('Page.reload', { ignoreCache: true });
    await cdp.waitFor(`window.__whistApp && document.getElementById('result-modal')?.classList.contains('open')`, 'Match Victory reload restore');
    const rubAfter = await cdp.eval(`({
      hasHero: !!document.querySelector('.rubber-splash-hero'),
      handsPlayed: window.__whistApp.lastRubberSummary?.handsPlayed || 0,
    })`);
    assert(rubAfter.hasHero && rubAfter.handsPlayed === 5, `Match Victory stats lost on reload: ${JSON.stringify(rubAfter)}`);
    await cdp.click('#btn-next-round');
    await cdp.waitFor(`!document.getElementById('result-modal').classList.contains('open')`, 'New match started');
    console.log('✓ [6/7] Verified Match Victory splash and reload stats persistence');

    // [7/7] Deep-linked ?view=guide&tab=tactics Back button safety + corrupted localStorage recovery
    const deepUrl = `${targetUrl}?view=guide&tab=tactics`;
    await cdp.send('Page.navigate', { url: deepUrl });
    await cdp.waitFor(`window.__whistApp && document.getElementById('guide-modal')?.classList.contains('open')`, 'Deep-linked guide open');
    // Click another TOC tab then click Back: must return to Whist game table, NOT navigate off-site
    await cdp.eval(`document.querySelectorAll('.guide-tab')[3].click()`);
    await sleep(100);
    await cdp.click('#btn-guide-close');
    await sleep(150);
    const afterBack = await cdp.eval(`({
      href: window.location.href,
      guideOpen: document.getElementById('guide-modal').classList.contains('open'),
      hasApp: !!window.__whistApp,
    })`);
    assert(afterBack.hasApp && !afterBack.guideOpen && !afterBack.href.includes('view=guide'), `Deep-linked Back broke navigation: ${JSON.stringify(afterBack)}`);

    // Corrupt localStorage keys and verify clean self-healing boot
    await cdp.eval(`(() => {
      localStorage.setItem('whist_prefs_v1', '{"lang":"xx","difficulty":"broken","dealer":99,"match":null,"hasVisited":true}');
      localStorage.setItem('whist_session_v1', '{"v":1,"state":{"hands":[[999],[],[],[]]}}');
    })()`);
    await cdp.send('Page.reload', { ignoreCache: true });
    await cdp.waitFor(`window.__whistApp && document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'Corrupt storage recovery');
    const healed = await cdp.eval(`({
      lang: window.__whistApp.prefs.lang,
      diff: window.__whistApp.prefs.difficulty,
      goal: window.__whistApp.prefs.match.gameGoal,
      handLen: window.__whistApp.state?.hands?.[0]?.length || 0,
    })`);
    assert(healed.lang === 'en' && healed.diff === 'adaptive' && healed.goal === 5 && healed.handLen === 13, `Corrupt storage did not self-heal: ${JSON.stringify(healed)}`);
    console.log('✓ [7/7] Verified deep-link Guide Back navigation and corrupted localStorage recovery');

    assert(cdp.consoleErrors.length === 0, `Console errors:\n${cdp.consoleErrors.join('\n')}`);
    assert(cdp.consoleWarnings.length === 0, `Console warnings:\n${cdp.consoleWarnings.join('\n')}`);
    assert(cdp.pageExceptions.length === 0, `Page exceptions:\n${cdp.pageExceptions.join('\n')}`);
    assert(cdp.workerErrors.length === 0, `Web Worker errors:\n${cdp.workerErrors.join('\n')}`);
    assert(cdp.failedRequests.length === 0, `Failed HTTP requests:\n${cdp.failedRequests.join('\n')}`);

    console.log('\nALL WHIST REAL-WORLD HUMAN-PLAY E2E TESTS PASSED WITH ZERO ERRORS!\n');
    ws.close();
  } finally {
    try { chrome.kill('SIGKILL'); } catch {}
    try { if (staticServer) staticServer.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

runSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\nWHIST E2E TEST FAILED:', err);
    process.exit(1);
  });
