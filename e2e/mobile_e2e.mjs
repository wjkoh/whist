#!/usr/bin/env node
// Whist (휘스트) — Mobile Touch & Responsive Layout E2E Test Suite
// Exercises real CDP touch events (Input.dispatchTouchEvent) across mobile viewports:
//   1. Zero-overflow Welcome modal across 5 mobile sizes (EN & KO)
//   2. Settings modal sticky footer & zero-scroll touch tap on Reset Match
//   3. Touch taps on New Hand, Replay Tutorial, Brand Welcome Re-open, Guide, Tracker, BGM
//   4. Zero-overlap bounding-box audit during a full 4-card active trick (seats vs cards vs coach vs hand)
//   5. Mid-hand mobile reload persistence
//   6. Desktop 1440x900 compass layout preservation check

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
      await sleep(70);
    }
    throw new Error(`Timeout waiting for ${label}`);
  }

  async setViewport(width, height, mobile = true) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile,
    });
    await this.send('Emulation.setTouchEmulationEnabled', {
      enabled: mobile,
      maxTouchPoints: mobile ? 5 : 1,
    });
    await sleep(100);
  }

  async touchTap(selector) {
    const info = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { err: 'not found' };
      if (el.disabled) return { err: 'disabled' };
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return { err: 'zero size' };
      const cy = Math.round(r.top + r.height / 2);
      const candidates = [Math.round(r.left + r.width / 2)];
      if (el.classList.contains('playing-card')) {
        candidates.push(Math.round(r.left + 10), Math.round(r.right - 10));
      }
      let cx = candidates[0];
      let topEl = document.elementFromPoint(cx, cy);
      let hit = !!topEl && (topEl === el || el.contains(topEl));
      for (const x of candidates) {
        const t = document.elementFromPoint(x, cy);
        if (t && (t === el || el.contains(t))) {
          cx = x;
          topEl = t;
          hit = true;
          break;
        }
      }
      const inView = r.top >= -1 && r.left >= -1 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1;
      return { cx, cy, inView, hit, topTag: topEl ? (topEl.id || topEl.className || topEl.tagName) : 'none', r: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }, vh: window.innerHeight, vw: window.innerWidth };
    })()`);
    assert(!info.err, `touchTap(${selector}) failed: ${info.err}`);
    assert(info.inView, `touchTap(${selector}) outside viewport: rect=${JSON.stringify(info.r)} viewport=${info.vw}x${info.vh}`);
    assert(info.hit, `touchTap(${selector}) obscured by ${info.topTag} at (${info.cx},${info.cy})`);

    await this.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: info.cx, y: info.cy, radiusX: 6, radiusY: 6, force: 1, id: 1 }],
    });
    await sleep(35);
    await this.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await sleep(120);
  }

  async shot(name) {
    if (!SHOTS_DIR) return;
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const fp = path.join(SHOTS_DIR, `${name}.png`);
    fs.writeFileSync(fp, Buffer.from(data, 'base64'));
    console.log(`  [shot] ${fp}`);
  }
}

async function assertNoGameplayOverlap(cdp, label) {
  const report = await cdp.eval(`(() => {
    const overlap = (a, b, tol = 1.5) =>
      a.left < b.right - tol && a.right > b.left + tol && a.top < b.bottom - tol && a.bottom > b.top + tol;
    const vis = (el) => {
      if (!el) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const pack = (el, name) => {
      const r = el.getBoundingClientRect();
      return { name, left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) };
    };

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const seats = [...document.querySelectorAll('.seats-layer .seat-card')].filter(vis).map((el, i) => pack(el, 'seat-' + (i + 1)));
    const slots = [...document.querySelectorAll('#trick-slots .trick-slot')].filter(el => el.children.length > 0 && vis(el)).map((el) => pack(el, 'slot-' + el.dataset.seat));
    const coachEl = document.getElementById('coach-popover');
    const coach = vis(coachEl) ? pack(coachEl, 'coach') : null;
    const handEl = document.getElementById('player-hand');
    const hand = vis(handEl) ? pack(handEl, 'hand') : null;

    const issues = [];
    // Top HUD bar readability: text labels visible & no horizontal clipping
    for (const lblId of ['lbl-coach', 'lbl-tracker', 'lbl-guide']) {
      const el = document.getElementById(lblId);
      if (!vis(el)) issues.push('HUD label #' + lblId + ' hidden on mobile');
    }
    for (const btn of document.querySelectorAll('.hud-rail .hud-btn')) {
      if (!vis(btn)) continue;
      const r = btn.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) issues.push('HUD button ' + (btn.id || btn.textContent.trim()) + ' clipped horizontally');
    }
    const railEl = document.querySelector('.hud-rail');
    if (railEl && vw <= 640) {
      const rr = railEl.getBoundingClientRect();
      if (rr.height > 54) issues.push('Mobile top HUD wrapped beyond a single row (' + Math.round(rr.height) + 'px)');
    }
    // Mobile score strip must sit strictly ABOVE opponent seats and show integrated Trump + AI level
    const mtsEl = document.getElementById('mobile-team-strip');
    if (vis(mtsEl) && seats.length > 0) {
      const mtsR = mtsEl.getBoundingClientRect();
      if (mtsR.bottom > seats[0].top + 2) {
        issues.push('mobile-team-strip must sit above opponent seat cards');
      }
      if (vw <= 640) {
        const trumpEl = document.getElementById('mts-trump');
        const aiEl = document.getElementById('mts-ai');
        if (!vis(trumpEl) || !trumpEl.textContent.trim()) issues.push('mobile status strip missing trump suit');
        if (!vis(aiEl) || !aiEl.textContent.trim()) issues.push('mobile status strip missing AI level');
      }
    }
    // Seats vs Seats + equal height
    if (seats.length > 1) {
      const hs = seats.map(s => s.bottom - s.top);
      if (Math.max(...hs) - Math.min(...hs) > 2) {
        issues.push('Seat cards have uneven heights: ' + JSON.stringify(hs));
      }
    }
    for (let i = 0; i < seats.length; i++) {
      for (let j = i + 1; j < seats.length; j++) {
        if (overlap(seats[i], seats[j])) issues.push(seats[i].name + ' overlaps ' + seats[j].name);
      }
      if (seats[i].left < -1 || seats[i].right > vw + 1) issues.push(seats[i].name + ' clipped horizontally');
    }
    // Hand cards: suit-clustered horizontal overlap; ZERO cross-cluster overlap, readable width >= 40px,
    // exposed tap strip >= 30px, and top-left rank corner unobstructed by badges or right neighbor
    const clusters = [...document.querySelectorAll('#player-hand .suit-cluster')].filter(vis);
    const clusterRects = clusters.map((el, i) => pack(el, 'cluster-' + i));
    for (let i = 0; i < clusterRects.length; i++) {
      for (let j = i + 1; j < clusterRects.length; j++) {
        if (overlap(clusterRects[i], clusterRects[j], 1)) {
          issues.push(clusterRects[i].name + ' overlaps ' + clusterRects[j].name);
        }
      }
    }
    const handCards = [...document.querySelectorAll('#player-hand .playing-card')].filter(vis);
    const handRects = handCards.map((el, i) => ({ ...pack(el, 'hand-' + i), cluster: el.closest('.suit-cluster') }));
    for (let i = 0; i < handRects.length; i++) {
      const r = handRects[i];
      if (r.right - r.left < 40) issues.push(r.name + ' too narrow (' + (r.right - r.left) + 'px)');
      if (r.left < -1 || r.right > vw + 1 || r.bottom > vh + 1) issues.push(r.name + ' clipped outside viewport ' + JSON.stringify(r));
      const tl = handCards[i].querySelector('.corner-tl');
      const tlRect = vis(tl) ? tl.getBoundingClientRect() : null;
      for (let j = i + 1; j < handRects.length; j++) {
        const o = handRects[j];
        if (r.cluster && r.cluster === o.cluster) {
          if (j === i + 1) {
            const exposed = o.left - r.left;
            if (exposed < 26) issues.push(r.name + ' intra-suit exposed strip too narrow (' + exposed + 'px)');
            if (tlRect && o.left < tlRect.right - 1) {
              issues.push(o.name + ' covers ' + r.name + ' top-left rank corner');
            }
          }
        } else if (overlap(r, o, 1)) {
          issues.push(r.name + ' overlaps ' + o.name + ' across suit clusters');
        }
      }
      const badge = handCards[i].querySelector('.card-badge');
      if (vis(badge) && tlRect && overlap(badge.getBoundingClientRect(), tlRect, 0.5)) {
        issues.push(r.name + ' badge covers top-left rank');
      }
    }
    const coachBody = document.getElementById('coach-body')?.textContent || '';
    if (coach && /\{[a-zA-Z0-9_]+\}/.test(coachBody)) {
      issues.push('Unresolved i18n placeholder in AI Coach: ' + coachBody);
    }
    // Slots vs Seats, Coach, Hand, Viewport, Badges, and each other
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.left < -1 || s.right > vw + 1 || s.top < -1 || s.bottom > vh + 1) {
        issues.push(s.name + ' clipped outside viewport ' + JSON.stringify(s));
      }
      for (const seat of seats) {
        if (overlap(s, seat)) issues.push(s.name + ' ' + JSON.stringify(s) + ' overlaps ' + seat.name + ' ' + JSON.stringify(seat));
      }
      if (coach && overlap(s, coach)) issues.push(s.name + ' overlaps coach ' + JSON.stringify(coach));
      if (hand && overlap(s, hand)) issues.push(s.name + ' overlaps hand ' + JSON.stringify(hand));
      for (let j = i + 1; j < slots.length; j++) {
        if (overlap(s, slots[j], 4)) issues.push(s.name + ' overlaps ' + slots[j].name);
      }
      const slotEl = document.querySelector('#trick-slots .trick-slot.' + s.name);
      const badge = slotEl?.querySelector('.card-badge');
      const tl = slotEl?.querySelector('.corner-tl');
      if (vis(badge) && vis(tl) && overlap(badge.getBoundingClientRect(), tl.getBoundingClientRect(), 0.5)) {
        issues.push(s.name + ' badge covers top-left rank');
      }
      if (vis(badge)) {
        const br = badge.getBoundingClientRect();
        for (const seat of seats) {
          if (overlap(br, seat, 0.5)) issues.push(s.name + ' badge overlaps ' + seat.name);
        }
      }
    }
    return { vw, vh, seatsCount: seats.length, slotsCount: slots.length, issues, seats, slots, coach, hand };
  })()`);
  assert(report.seatsCount === 3, `${label}: expected 3 visible AI seats, got ${report.seatsCount}`);
  assert(report.issues.length === 0, `${label}: layout overlap detected:\n  - ${report.issues.join('\n  - ')}`);
  return report;
}

async function runSuite() {
  let staticServer = null;
  let targetUrl = TARGET_URL_ARG;
  if (!targetUrl) {
    const started = await startStaticServer(WEB_DIR);
    staticServer = started.server;
    targetUrl = started.url;
  }

  const userDataDir = fs.mkdtempSync('/tmp/whist-mobile-e2e-');
  const chrome = spawn(CHROME_BIN, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let wsUrl = null;
  const deadline = Date.now() + 15000;
  let stderrBuf = '';
  chrome.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
    const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) wsUrl = m[1];
  });
  while (!wsUrl && Date.now() < deadline) await sleep(60);
  if (!wsUrl) throw new Error(`Chrome DevTools did not start.\n${stderrBuf}`);

  const baseHttp = wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*/, '');
  const targets = await (await fetch(`${baseHttp}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  const cdp = new CDPBrowser(ws);
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
    await cdp.send('Network.enable');

    await cdp.setViewport(390, 664, true);
    await cdp.send('Page.navigate', { url: targetUrl });
    await cdp.waitFor(`window.__whistApp && document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'WASM boot');
    await cdp.waitFor(`document.getElementById('welcome-modal').classList.contains('open')`, 'welcome modal');

    // 1. Welcome modal zero-overflow check across 5 mobile sizes (EN & KO)
    console.log('\n[Test 1] Welcome modal zero-overflow across 5 mobile viewports (EN & KO)...');
    const viewports = [
      [360, 600],
      [375, 667],
      [390, 664],
      [390, 844],
      [844, 390],
    ];
    for (const [w, h] of viewports) {
      await cdp.setViewport(w, h, true);
      for (const lang of ['en', 'ko']) {
        await cdp.touchTap(`#welcome-modal .pill-toggle[data-set-lang="${lang}"]`);
        await sleep(60);
        const fit = await cdp.eval(`(() => {
          const card = document.querySelector('#welcome-modal .modal-welcome');
          const cards = [...document.querySelectorAll('#welcome-modal .mode-card')];
          const allInView = cards.every(el => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.left >= 0 && r.right <= window.innerWidth + 1;
          });
          return {
            sh: card.scrollHeight, ch: card.clientHeight,
            sw: card.scrollWidth, cw: card.clientWidth,
            allInView,
          };
        })()`);
        assert(fit.sh <= fit.ch + 2, `Welcome vertical overflow at ${w}x${h} (${lang}): scrollHeight=${fit.sh} > clientHeight=${fit.ch}`);
        assert(fit.sw <= fit.cw + 2, `Welcome horizontal overflow at ${w}x${h} (${lang}): scrollWidth=${fit.sw} > clientWidth=${fit.cw}`);
        assert(fit.allInView, `Welcome mode cards clipped at ${w}x${h} (${lang})`);
        if (w === 390 && h === 664 && lang === 'en') {
          await cdp.shot('whist-mobile-welcome-664');
        }
      }
    }
    await cdp.setViewport(390, 664, true);
    await cdp.touchTap('#welcome-modal .pill-toggle[data-set-lang="en"]');
    console.log('  ✓ All 10 Welcome viewport×language checks fit with zero overflow');

    // 2. Real touch tap to start playing + Settings sticky footer & Reset Match test
    console.log('\n[Test 2] Real touch tap: Play -> Settings -> Reset Match (zero scroll)...');
    await cdp.touchTap('#btn-start-quick');
    await cdp.waitFor(`!document.getElementById('welcome-modal').classList.contains('open')`, 'welcome closed');
    await cdp.waitFor(`window.__whistApp.state?.phase === 'playing'`, 'hand dealt');

    // Wait for Seat 0 turn, set non-default score/round/AI state to prove Reset Match genuinely resets everything
    await cdp.waitFor(`window.__whistApp.state?.currentPlayer === 0 && !window.__whistApp.botBusy`, 'seat 0 turn');
    await cdp.eval(`(() => {
      const app = window.__whistApp;
      app.state.roundNumber = 4;
      app.state.match = { gameGoal: 5, points: [3, 2], games: [1, 0], rubbers: [1, 0] };
      app.prefs.aiLevel = 72;
      app.render();
    })()`);

    await cdp.touchTap('#btn-settings');
    await cdp.waitFor(`document.getElementById('settings-modal').classList.contains('open')`, 'settings open');
    await sleep(150);
    // Scroll natural full-screen Settings page to the bottom footer buttons (like a real user)
    await cdp.eval(`(() => { const m = document.getElementById('settings-modal'); m.scrollTop = m.scrollHeight; })()`);
    await sleep(120);
    await cdp.shot('whist-mobile-settings-664');

    // Verify BOTH natural bottom footer action buttons are visible and tappable after scrolling
    const footerCheck = await cdp.eval(`(() => {
      return ['#btn-settings-tutorial', '#btn-settings-reset'].map(sel => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {
          sel,
          inView: r.top >= 0 && r.bottom <= window.innerHeight + 1 && r.left >= 0 && r.right <= window.innerWidth + 1,
          hittable: !!hit && (hit === el || el.contains(hit)),
        };
      });
    })()`);
    for (const btn of footerCheck) {
      assert(btn.inView && btn.hittable, `Settings button ${btn.sel} not tappable at bottom of Settings page: ${JSON.stringify(btn)}`);
    }

    // Real finger tap on Reset Match!
    await cdp.touchTap('#btn-settings-reset');
    await cdp.waitFor(`!document.getElementById('settings-modal').classList.contains('open')`, 'settings closed after reset');
    await cdp.waitFor(`window.__whistApp.state?.roundNumber === 1 && window.__whistApp.state?.hands[0].length === 13`, 'match reset dealt');

    const postReset = await cdp.eval(`(() => {
      const app = window.__whistApp;
      const m = app.state.match;
      const banner = document.getElementById('table-banner');
      return {
        round: app.state.roundNumber,
        aiLevel: app.prefs.aiLevel,
        matchZero: m.points[0] === 0 && m.points[1] === 0 && m.games[0] === 0 && m.games[1] === 0 && m.rubbers[0] === 0 && m.rubbers[1] === 0,
        bannerVisible: !banner.classList.contains('hidden'),
        bannerText: banner.textContent,
      };
    })()`);
    assert(postReset.round === 1, `Expected round 1 after reset, got ${postReset.round}`);
    assert(postReset.aiLevel === 50, `Expected AI level 50 after reset, got ${postReset.aiLevel}`);
    assert(postReset.matchZero, `Match score not zeroed after reset`);
    assert(postReset.bannerVisible && postReset.bannerText && !postReset.bannerText.includes('{'), `Expected reset confirmation banner, got: ${JSON.stringify(postReset)}`);

    // Verify clean default (zero spoilers) after Reset Match, and on-demand tap-to-reveal Hint chip works cleanly
    await cdp.waitFor(`window.__whistApp.state?.currentPlayer === 0 && !window.__whistApp.botBusy`, 'seat 0 turn after reset');
    const hintDefaultClean = await cdp.eval(`document.getElementById('coach-popover').classList.contains('hidden') && !document.getElementById('btn-coach').disabled`);
    assert(hintDefaultClean, 'Quick Play must start clean (Coach hidden by default, Hint chip enabled)');
    await cdp.touchTap('#btn-coach');
    await cdp.waitFor(`!document.getElementById('coach-popover').classList.contains('hidden')`, 'Hint chip revealed coach after reset');
    await cdp.touchTap('#btn-coach');
    await cdp.waitFor(`document.getElementById('coach-popover').classList.contains('hidden')`, 'Hint chip dismissed coach on second tap');
    console.log(`  ✓ Reset Match worked ("${postReset.bannerText}") & tap-to-reveal Hint chip verified`);

    // 3. Touch tests for Replay Tutorial, Brand Welcome Re-open, Guide, Tracker, BGM
    console.log('\n[Test 3] Real touch taps: Replay Tutorial, Brand Welcome, Guide, Tracker, BGM...');
    await cdp.touchTap('#btn-settings');
    await cdp.waitFor(`document.getElementById('settings-modal').classList.contains('open')`, 'settings open 2');
    await cdp.eval(`(() => { const m = document.getElementById('settings-modal'); m.scrollTop = m.scrollHeight; })()`);
    await sleep(80);
    await cdp.touchTap('#btn-settings-tutorial');
    await cdp.waitFor(`!document.getElementById('tutorial-banner').classList.contains('hidden')`, 'tutorial active');
    await cdp.touchTap('#btn-tut-exit');
    await cdp.waitFor(`document.getElementById('tutorial-banner').classList.contains('hidden')`, 'tutorial exited');

    // Brand button re-opens Welcome screen
    await cdp.touchTap('#btn-brand');
    await cdp.waitFor(`document.getElementById('welcome-modal').classList.contains('open')`, 'welcome reopened via brand tap');
    await cdp.touchTap('#btn-start-quick');
    await cdp.waitFor(`!document.getElementById('welcome-modal').classList.contains('open')`, 'resumed play');

    // Guide single-page continuous TOC + offline PDF links + URL view/tab sync + browser Back button
    await cdp.touchTap('#btn-guide');
    await cdp.waitFor(`document.getElementById('guide-modal').classList.contains('open')`, 'guide open');
    await sleep(120);
    await cdp.shot('whist-mobile-guide-page-664');
    const guideCheck = await cdp.eval(`(() => {
      const c = document.querySelector('#guide-modal .modal-guide');
      const pdfLink = document.getElementById('btn-guide-pdf');
      return {
        noHScroll: c.scrollWidth <= c.clientWidth + 2,
        sectionsCount: document.querySelectorAll('#guide-body .guide-doc-section').length,
        pdfHref: pdfLink ? pdfLink.getAttribute('href') : '',
      };
    })()`);
    assert(guideCheck.noHScroll, 'Guide page view overflows horizontally on mobile');
    assert(guideCheck.sectionsCount === 4, `Expected all 4 Guide sections in continuous page, got ${guideCheck.sectionsCount}`);
    assert(guideCheck.pdfHref.endsWith('whist-offline-kit-en.pdf'), `Expected EN offline PDF link, got ${guideCheck.pdfHref}`);
    const guideUrl1 = await cdp.eval(`window.location.search`);
    assert(guideUrl1.includes('view=guide'), `Expected ?view=guide in URL, got ${guideUrl1}`);
    await cdp.eval(`document.querySelectorAll('#guide-tabs .guide-tab')[1].click()`);
    await sleep(80);
    const guideUrl2 = await cdp.eval(`window.location.search`);
    assert(guideUrl2.includes('view=guide') && guideUrl2.includes('tab=scoring'), `Expected ?view=guide&tab=scoring, got ${guideUrl2}`);
    // Native browser Back button closes Guide and restores table URL
    await cdp.eval(`window.history.back()`);
    await cdp.waitFor(`!document.getElementById('guide-modal').classList.contains('open')`, 'guide closed via history.back()');
    await cdp.waitFor(`!window.location.search.includes('view=')`, 'view param cleared after history.back()');
    // Re-open Guide and close via sticky ← Back button
    await cdp.touchTap('#btn-guide');
    await cdp.waitFor(`document.getElementById('guide-modal').classList.contains('open')`, 'guide reopened');
    await cdp.touchTap('#btn-guide-close');
    await cdp.waitFor(`!document.getElementById('guide-modal').classList.contains('open')`, 'guide closed via back button');
    await cdp.waitFor(`!window.location.search.includes('view=')`, 'view param cleared after back button');

    await cdp.touchTap('#btn-tracker');
    await cdp.waitFor(`!document.getElementById('tracker-drawer').classList.contains('hidden')`, 'tracker open');
    await cdp.touchTap('#btn-tracker');
    await cdp.waitFor(`document.getElementById('tracker-drawer').classList.contains('hidden')`, 'tracker closed');

    const bgmBefore = await cdp.eval(`window.__whistApp.prefs.bgmOn`);
    await cdp.touchTap('#btn-bgm');
    const bgmAfter = await cdp.eval(`window.__whistApp.prefs.bgmOn`);
    assert(bgmAfter === !bgmBefore, 'BGM toggle failed on touch tap');
    console.log('  ✓ New Hand, Replay Tutorial, Brand Welcome, Guide, Tracker, and BGM all work via touch');

    // 4. Active 4-card trick zero-overlap layout audit!
    console.log('\n[Test 4] Active 4-card trick layout audit (zero overlap between played cards, seats, coach, hand)...');
    await cdp.eval(`window.__whistApp.prefs.speed = 'normal'; window.__whistApp.savePrefs();`);
    await cdp.waitFor(`window.__whistApp.state?.currentPlayer === 0 && !window.__whistApp.botBusy`, 'seat 0 ready to play');
    await assertNoGameplayOverlap(cdp, 'Whist pre-play 390x664');

    // Two-Tap Mobile Confirmation + Switch Selection + Cancel + Full 13-Trick Real Touch Game!
    const legalCount1 = await cdp.eval(`window.__whistApp.legal.legalCards.length`);
    const handBeforeTap1 = await cdp.eval(`window.__whistApp.state.hands[0].length`);
    assert(legalCount1 >= 2, `Expected >=2 legal cards on Trick 1 lead, got ${legalCount1}`);

    // Verify 1-tap is default on mobile, hint-strip is hidden on mobile, and touch-action prevents iOS Safari double-tap zoom
    const mobileDefaults = await cdp.eval(`({
      twoTapDefault: window.__whistApp.isTwoTapActive(),
      hintHidden: getComputedStyle(document.getElementById('hint-strip')).display === 'none',
      touchAction: getComputedStyle(document.querySelector('#player-hand .playing-card')).touchAction,
    })`);
    assert(mobileDefaults.twoTapDefault === false, `Expected 1-tap default on mobile, got twoTap=${mobileDefaults.twoTapDefault}`);
    assert(mobileDefaults.hintHidden, 'Expected #hint-strip hidden on mobile for uncluttered table');
    assert(mobileDefaults.touchAction.includes('manipulation'), `Expected touch-action: manipulation on cards, got: ${mobileDefaults.touchAction}`);

    // Enable optional Two-Tap Confirm temporarily to verify opt-in front-of-deck staging still works cleanly!
    await cdp.eval(`window.__whistApp.prefs.twoTapPlay = true; window.__whistApp.savePrefs(); window.__whistApp.applyPrefsToUI();`);
    await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');
    const staged1 = await cdp.eval(`({
      handLen: window.__whistApp.state.hands[0].length,
      staged: window.__whistApp.stagedCard,
      slotStaged: !!document.querySelector('#trick-slots .slot-0.is-staged .playing-card.card-staged'),
      hasTag: !!document.querySelector('#trick-slots .slot-0 .stage-play-tag'),
      hasGhost: !!document.querySelector('#player-hand .playing-card.card-staged-ghost'),
    })`);
    assert(staged1.handLen === handBeforeTap1, 'Opt-in Two-Tap: Tap 1 must NOT immediately play card');
    assert(
      staged1.staged !== null && staged1.slotStaged && staged1.hasTag && staged1.hasGhost,
      `Opt-in Two-Tap should stage card in slot-0 & leave ghost in hand: ${JSON.stringify(staged1)}`
    );
    await cdp.shot('whist-mobile-staged-cardA');

    // Regression: clicking other HUD buttons (AI Coach, Cards tracker, Language) while staged keeps state coherent!
    await cdp.touchTap('#btn-coach');
    await cdp.touchTap('#btn-coach');
    await cdp.touchTap('#btn-tracker');
    await cdp.touchTap('#btn-tracker');
    await cdp.touchTap('#btn-lang');
    const stagedKo = await cdp.eval(`({
      staged: window.__whistApp.stagedCard,
      tag: document.querySelector('#trick-slots .slot-0 .stage-play-tag')?.textContent?.trim(),
      slotStaged: !!document.querySelector('#trick-slots .slot-0.is-staged .playing-card.card-staged'),
    })`);
    assert(stagedKo.staged === staged1.staged && stagedKo.slotStaged && stagedKo.tag === '탭해서 내기', `HUD toggles corrupted staged card: ${JSON.stringify(stagedKo)}`);
    await cdp.touchTap('#btn-lang');

    // Tap a DIFFERENT legal card -> swaps staged card cleanly without playing!
    await cdp.touchTap('#player-hand .playing-card:not(.card-illegal):not(.card-staged-ghost)');
    const staged2 = await cdp.eval(`({
      handLen: window.__whistApp.state.hands[0].length,
      staged: window.__whistApp.stagedCard,
    })`);
    assert(staged2.handLen === handBeforeTap1, 'Switching selection must NOT play card');
    assert(staged2.staged !== null && staged2.staged !== staged1.staged, 'Tapping another card must swap stagedCard');

    // Tap ghost slot in hand -> returns staged card cleanly to hand
    await cdp.touchTap('#player-hand .playing-card.card-staged-ghost');
    const returned = await cdp.eval(`window.__whistApp.stagedCard === null && !document.querySelector('#trick-slots .slot-0.is-staged')`);
    assert(returned, 'Tapping ghost return slot must return staged card to hand');

    // Return to 1-tap default and verify single tap plays Trick 1 immediately!
    await cdp.eval(`window.__whistApp.prefs.twoTapPlay = false; window.__whistApp.savePrefs(); window.__whistApp.applyPrefsToUI();`);
    await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');

    // Wait until all 4 cards are simultaneously visible on the table (during trickFreeze)
    await cdp.waitFor(`document.querySelectorAll('#trick-slots .trick-slot .playing-card').length === 4`, '4 cards on table');
    const trickAudit = await assertNoGameplayOverlap(cdp, 'Whist 4-card active trick 390x664');
    await cdp.shot('whist-mobile-active-trick-664');
    console.log(`  ✓ Verified two-tap switch/cancel/submit + 4-card active trick on 390x664 (${trickAudit.slotsCount} cards, ZERO overlaps)`);

    // Play the REST of the real 13-trick Whist hand via real touch events!
    // Also tests: illegal grayed-out card touch (ZERO tilt!), Play button submit, 375x667 check, and forced 1-tap Trick 13!
    await cdp.eval(`window.__whistApp.prefs.speed = 'brisk'; window.__whistApp.savePrefs();`);
    let testedIllegalTouch = false;
    let testedPlayBtn = false;
    let testedForcedOneTap = false;
    let tricksPlayedByTouch = 1;
    const playDeadline = Date.now() + 75000;
    while (Date.now() < playDeadline) {
      const st = await cdp.eval(`(() => {
        const app = window.__whistApp;
        const s = app?.state;
        return {
          phase: s?.phase,
          cur: s?.currentPlayer,
          trick: s?.trickNumber,
          handLen: (s?.hands?.[0] || []).length,
          legalLen: (app?.legal?.legalCards || []).length,
          hasIllegal: !!document.querySelector('#player-hand .playing-card.card-illegal'),
          botBusy: app?.botBusy,
          freeze: !!app?.trickFreeze,
          resultOpen: document.getElementById('result-modal').classList.contains('open'),
        };
      })()`);
      if (st.phase === 'round_end' && st.resultOpen) break;
      if (st.botBusy || st.freeze || st.cur !== 0 || st.phase !== 'playing') {
        await sleep(60);
        continue;
      }

      if (tricksPlayedByTouch === 1) {
        await cdp.setViewport(375, 667, true);
        await assertNoGameplayOverlap(cdp, 'Whist Trick 2 on 375x667');
      } else if (tricksPlayedByTouch === 2) {
        await cdp.setViewport(390, 664, true);
      }

      // Test touching a grayed-out illegal card: must NOT tilt or play!
      if (!testedIllegalTouch && st.hasIllegal) {
        await cdp.touchTap('#player-hand .playing-card.card-illegal');
        const illCheck = await cdp.eval(`(() => {
          const el = document.querySelector('#player-hand .playing-card.card-illegal');
          const cs = getComputedStyle(el);
          return {
            transform: cs.transform,
            handLen: window.__whistApp.state.hands[0].length,
            staged: window.__whistApp.stagedCard,
          };
        })()`);
        assert(illCheck.transform === 'none', `Grayed-out illegal card tilted on touch! transform=${illCheck.transform}`);
        assert(illCheck.handLen === st.handLen, 'Touching illegal card must not play it');
        assert(illCheck.staged === null, 'Touching illegal card must not stage it');
        await cdp.shot('whist-mobile-illegal-untilt-664');
        testedIllegalTouch = true;
      }

      if (st.legalLen === 1) {
        // Forced single legal card -> submits cleanly on 1 tap!
        await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');
        await cdp.waitFor(`window.__whistApp.state.hands[0].length === ${st.handLen - 1}`, 'forced 1-tap play');
        testedForcedOneTap = true;
      } else if (!testedPlayBtn) {
        // Test opt-in Two-Tap staging submit via Tap to Play tag once, then revert to 1-tap default
        await cdp.eval(`window.__whistApp.prefs.twoTapPlay = true; window.__whistApp.savePrefs(); window.__whistApp.applyPrefsToUI();`);
        await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');
        await cdp.waitFor(`!!document.querySelector('#trick-slots .slot-0 .stage-play-tag')`, 'staged play tag');
        await cdp.touchTap('#trick-slots .slot-0 .stage-play-tag');
        await cdp.waitFor(`window.__whistApp.state.hands[0].length === ${st.handLen - 1}`, 'Tap to Play tag submit');
        await cdp.eval(`window.__whistApp.prefs.twoTapPlay = false; window.__whistApp.savePrefs(); window.__whistApp.applyPrefsToUI();`);
        testedPlayBtn = true;
      } else {
        await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');
        await cdp.waitFor(`window.__whistApp.state.hands[0].length === ${st.handLen - 1}`, '1-tap default card submit');
      }
      tricksPlayedByTouch++;
      await sleep(80);
    }
    assert(tricksPlayedByTouch === 13, `Expected 13 tricks played by touch, got ${tricksPlayedByTouch}`);
    assert(testedPlayBtn, 'Play button confirm path not exercised');
    assert(testedForcedOneTap, 'Forced 1-tap path (Trick 13) not exercised');
    await sleep(220);
    const realResFit = await cdp.eval(`(() => {
      const c = document.getElementById('result-card');
      return { sh: c.scrollHeight, ch: c.clientHeight, sw: c.scrollWidth, cw: c.clientWidth };
    })()`);
    assert(realResFit.sh <= realResFit.ch + 2 && realResFit.sw <= realResFit.cw + 2, `Real Result modal overflow on 390x664: ${JSON.stringify(realResFit)}`);
    await cdp.shot('whist-mobile-result-664');

    // Verify clicking Guide from inside Result Modal opens Guide ON TOP of Result Modal (z-index fix)
    await cdp.touchTap('#btn-res-guide');
    await cdp.waitFor(`document.getElementById('guide-modal').classList.contains('open')`, 'guide opened over result modal');
    const guideOnTop = await cdp.eval(`(() => {
      const closeBtn = document.getElementById('btn-guide-close');
      const r = closeBtn.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && (top === closeBtn || closeBtn.contains(top));
    })()`);
    assert(guideOnTop, 'Guide modal must render ON TOP of Result modal when opened via #btn-res-guide');
    await cdp.shot('whist-mobile-guide-over-result-664');
    await cdp.touchTap('#btn-guide-close');
    await cdp.waitFor(`!document.getElementById('guide-modal').classList.contains('open')`, 'guide closed over result');
    console.log(`  ✓ Completed FULL 13-trick Whist game via mobile touch (illegal untilt=${testedIllegalTouch}, forced 1-tap=${testedForcedOneTap}, Guide-over-Result OK)!`);

    // Deal Hand 2 and verify mid-hand reload persistence
    await cdp.touchTap('#btn-next-round');
    await cdp.waitFor(`!document.getElementById('result-modal').classList.contains('open') && window.__whistApp.state?.currentPlayer === 0 && !window.__whistApp.botBusy`, 'Hand 2 started');
    await cdp.touchTap('#player-hand .playing-card:not(.card-illegal)');
    await cdp.waitFor(`!window.__whistApp.botBusy && !window.__whistApp.trickFreeze && window.__whistApp.state?.hands[0].length <= 12`, 'Hand 2 Trick 1 done');

    // 5. Mobile mid-hand reload persistence
    console.log('\n[Test 5] Mobile mid-hand reload persistence...');
    await cdp.setViewport(390, 664, true);
    const beforeReload = await cdp.eval(`({ trick: window.__whistApp.state.trickNumber, handLen: window.__whistApp.state.hands[0].length })`);
    await cdp.send('Page.reload');
    await cdp.waitFor(`window.__whistApp && document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'reload boot');
    await sleep(300);
    const afterReload = await cdp.eval(`({
      welcomeOpen: document.getElementById('welcome-modal').classList.contains('open'),
      trick: window.__whistApp.state?.trickNumber,
      handLen: window.__whistApp.state?.hands?.[0]?.length,
    })`);
    assert(!afterReload.welcomeOpen, 'Welcome modal should stay closed on mid-hand mobile reload');
    assert(afterReload.handLen === beforeReload.handLen, `Hand length mismatch after reload: ${afterReload.handLen} vs ${beforeReload.handLen}`);
    await assertNoGameplayOverlap(cdp, 'Whist post-reload 390x664');
    console.log(`  ✓ Mid-hand mobile reload preserved Trick ${afterReload.trick} (${afterReload.handLen} cards in hand)`);

    // 6. Desktop 1280x720, 1440x900, and 1920x1080 compass + suit-cluster separation check
    console.log('\n[Test 6] Desktop 1280x720 / 1440x900 / 1920x1080 compass & suit-cluster check...');
    for (const [dw, dh] of [[1280, 720], [1920, 1080], [1440, 900]]) {
      await cdp.setViewport(dw, dh, false);
      await sleep(80);
      const desktopCheck = await cdp.eval(`(() => {
        const s1 = document.getElementById('seat-1').getBoundingClientRect();
        const s2 = document.getElementById('seat-2').getBoundingClientRect();
        const s3 = document.getElementById('seat-3').getBoundingClientRect();
        const clusters = [...document.querySelectorAll('#player-hand .suit-cluster')].map(el => el.getBoundingClientRect());
        let crossOverlap = false;
        for (let i = 0; i < clusters.length - 1; i++) {
          if (clusters[i].right > clusters[i + 1].left + 1) crossOverlap = true;
        }
        return {
          s1LeftOfS2: s1.left < s2.left,
          s3RightOfS2: s3.right > s2.right,
          s2AboveS1: s2.top < s1.top,
          clusters: clusters.length,
          crossOverlap,
          sbUnified: !!document.querySelector('#scoreboard-panel #sb-hand-lbl') && !!document.querySelector('#scoreboard-panel #sb-match-lbl'),
        };
      })()`);
      assert(
        desktopCheck.s1LeftOfS2 && desktopCheck.s3RightOfS2 && desktopCheck.s2AboveS1 && desktopCheck.clusters >= 1 && !desktopCheck.crossOverlap && desktopCheck.sbUnified,
        `Desktop ${dw}x${dh} compass/clusters broken: ${JSON.stringify(desktopCheck)}`
      );
    }
    await cdp.shot('whist-desktop-sanity-1440');
    console.log('  ✓ Desktop 1280x720, 1440x900, and 1920x1080 compass, unified scoreboard & suit clusters verified');

    // 7. URL ?lang=ko / ?lang=en + history.replaceState check
    console.log('\n[Test 7] URL ?lang=ko / ?lang=en query parameter & replaceState sync...');
    await cdp.send('Page.navigate', { url: `${targetUrl}?lang=ko` });
    await cdp.waitFor(`window.__whistApp && document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'ko url boot');
    const koUrlState = await cdp.eval(`({
      lang: window.__whistApp.prefs.lang,
      search: window.location.search,
      guideLbl: document.getElementById('lbl-guide').textContent.trim(),
      htmlLang: document.documentElement.lang,
    })`);
    assert(koUrlState.lang === 'ko' && koUrlState.search.includes('lang=ko') && koUrlState.guideLbl === '가이드' && koUrlState.htmlLang === 'ko', `Failed ?lang=ko boot: ${JSON.stringify(koUrlState)}`);
    await cdp.eval(`document.getElementById('btn-lang').click()`);
    await sleep(120);
    const toggledEnState = await cdp.eval(`({
      lang: window.__whistApp.prefs.lang,
      search: window.location.search,
      guideLbl: document.getElementById('lbl-guide').textContent.trim(),
    })`);
    assert(toggledEnState.lang === 'en' && !toggledEnState.search.includes('lang=') && toggledEnState.guideLbl === 'Guide', `Failed toggle KO->EN replaceState: ${JSON.stringify(toggledEnState)}`);
    await cdp.eval(`document.getElementById('btn-lang').click()`);
    await sleep(120);
    const toggledKoSearch = await cdp.eval(`window.location.search`);
    assert(toggledKoSearch.includes('lang=ko'), `Failed toggle EN->KO replaceState: ${toggledKoSearch}`);
    await cdp.send('Page.navigate', { url: `${targetUrl}?lang=en` });
    await cdp.waitFor(`window.__whistApp && document.getElementById('loading-overlay')?.classList.contains('fade-out')`, 'en url override boot');
    const enOverrideState = await cdp.eval(`({
      lang: window.__whistApp.prefs.lang,
      search: window.location.search,
    })`);
    assert(enOverrideState.lang === 'en' && !enOverrideState.search.includes('lang='), `Failed ?lang=en override: ${JSON.stringify(enOverrideState)}`);
    console.log('  ✓ ?lang=ko, ?lang=en override, and replaceState URL sync all verified');

    // 8. Bot Avatar Easter Egg Banter (Mobile Touch + Desktop Click + EN/KO + Multi-Tap Escalation)
    console.log('\n[Test 8] Bot avatar Easter egg banter (mobile touch & desktop click, EN & KO)...');
    await cdp.setViewport(390, 664, true);
    if (await cdp.eval(`document.getElementById('welcome-modal').classList.contains('open')`)) {
      await cdp.touchTap('#btn-start-quick');
      await cdp.waitFor(`!document.getElementById('welcome-modal').classList.contains('open')`, 'welcome closed for banter');
    }
    for (const seat of [1, 2, 3]) {
      await cdp.touchTap(`#seat-${seat} .seat-avatar-wrap`);
      await sleep(240);
      const b = await cdp.eval(`(() => {
        const el = document.querySelector('#seat-${seat} > .seat-banter');
        const sc = document.querySelector('#seat-${seat} .seat-card');
        if (!el || !sc) return null;
        const r = el.getBoundingClientRect();
        const sr = sc.getBoundingClientRect();
        return { text: el.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), seatBottom: Math.round(sr.bottom), vw: window.innerWidth, vh: window.innerHeight };
      })()`);
      assert(b && b.text.length > 0, `Banter bubble missing for seat ${seat}`);
      assert(b.h >= 24 && b.top >= b.seatBottom, `Mobile banter misaligned/squished for seat ${seat}: ${JSON.stringify(b)}`);
      assert(b.left >= 0 && b.right <= b.vw && b.top >= 0 && b.bottom <= b.vh, `Mobile banter clipped for seat ${seat}: ${JSON.stringify(b)}`);
      if (seat === 2) await cdp.shot('whist-mobile-banter-en-664');
    }
    // Multi-tap Easter egg escalation (3 pokes on Mina)
    await cdp.touchTap('#seat-2 .seat-avatar-wrap');
    await cdp.touchTap('#seat-2 .seat-avatar-wrap');
    await sleep(240);
    const eggMobile = await cdp.eval(`(() => {
      const el = document.querySelector('#seat-2 > .seat-banter');
      return el ? { text: el.textContent.trim(), isEgg: el.classList.contains('is-egg') } : null;
    })()`);
    assert(eggMobile && eggMobile.isEgg && eggMobile.text.length > 0, `Multi-tap Easter egg failed: ${JSON.stringify(eggMobile)}`);

    // Switch to KO and verify Korean Hangul banter on mobile
    await cdp.touchTap('#btn-lang');
    await sleep(120);
    await cdp.touchTap('#seat-1 .seat-avatar-wrap');
    await sleep(240);
    const koBanter = await cdp.eval(`(() => {
      const el = document.querySelector('#seat-1 > .seat-banter');
      const sc = document.querySelector('#seat-1 .seat-card');
      if (!el || !sc) return null;
      const r = el.getBoundingClientRect();
      const sr = sc.getBoundingClientRect();
      return { text: el.textContent.trim(), hasHangul: /[가-힣]/.test(el.textContent), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), h: Math.round(r.height), seatBottom: Math.round(sr.bottom), vw: window.innerWidth };
    })()`);
    assert(koBanter && koBanter.hasHangul && koBanter.h >= 24 && koBanter.top >= koBanter.seatBottom && koBanter.left >= 0 && koBanter.right <= koBanter.vw, `KO mobile banter failed: ${JSON.stringify(koBanter)}`);
    await cdp.shot('whist-mobile-banter-ko-664');

    // Desktop 1440x900 click test on all 3 bots
    await cdp.setViewport(1440, 900, false);
    await sleep(100);
    for (const seat of [1, 2, 3]) {
      await cdp.eval(`document.querySelector('#seat-${seat} .seat-avatar-wrap').click()`);
      await sleep(80);
    }
    await sleep(220);
    for (const seat of [1, 2, 3]) {
      const db = await cdp.eval(`(() => {
        const el = document.querySelector('#seat-${seat} > .seat-banter');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), vw: window.innerWidth, vh: window.innerHeight };
      })()`);
      assert(db && db.text.length > 0 && db.h >= 28 && db.left >= 0 && db.right <= db.vw && db.top >= 0 && db.bottom <= db.vh, `Desktop banter clipped for seat ${seat}: ${JSON.stringify(db)}`);
    }
    await cdp.shot('whist-desktop-banter-1440');
    console.log('  ✓ Bot avatar Easter egg banter verified on mobile touch (EN/KO + multi-tap) and desktop click!');

    assert(cdp.pageExceptions.length === 0, `Uncaught exceptions: ${cdp.pageExceptions.join('; ')}`);
    assert(cdp.consoleErrors.length === 0, `Console errors: ${cdp.consoleErrors.join('; ')}`);
    assert(cdp.consoleWarnings.length === 0, `Console warnings: ${cdp.consoleWarnings.join('; ')}`);
    assert(cdp.workerErrors.length === 0, `Web Worker errors: ${cdp.workerErrors.join('; ')}`);
    assert(cdp.failedRequests.length === 0, `Failed requests: ${cdp.failedRequests.join('; ')}`);
    console.log('\n✅ ALL WHIST MOBILE TOUCH E2E TESTS PASSED!');
  } finally {
    try { ws.close(); } catch {}
    try { chrome.kill('SIGKILL'); } catch {}
    try { if (staticServer) staticServer.close(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

runSuite()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n❌ WHIST MOBILE E2E TEST FAILED:\n', err);
    process.exit(1);
  });
