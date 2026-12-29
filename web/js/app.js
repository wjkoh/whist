// Whist (휘스트) — Main Game Controller (Go WASM Worker + WebGL2 + Zig-Zag Trick Books + Bilingual Guide)

import { TableGL } from './webgl/table-gl.js?v=20261229c';
import { sound } from './audio/sound.js?v=20261229c';
import { bgm } from './audio/bgm.js?v=20261229c';
import {
  SUIT_HEARTS,
  SUIT_SYMBOLS,
  RANK_LABELS,
  cardSuit,
  cardRank,
  suitColorClass,
  suitPixelSvg,
  formatCardText,
  createCardElement,
} from './ui/cards-svg.js?v=20261229c';
import { GuideController, renderCardTracker } from './ui/guide.js?v=20261229c';
import { buildSetRingsPairHtml, pixelTrophySvg } from './ui/score-icons.js?v=20261229c';
import { pickWhistBanter } from './ui/banter.js?v=20261229c';
import { SUIT_NAMES, SEAT_NAMES, SEAT_DIRS, t } from './i18n.js?v=20261229c';

const STORAGE_KEY = 'whist_prefs_v1';
const SESSION_KEY = 'whist_session_v1';
const SEAT_AVATARS = [
  null,
  './assets/avatar-junho-px.png',   // Seat 1: West (Opponent)
  './assets/avatar-mina-px.png',    // Seat 2: North (Partner)
  './assets/avatar-taehyun-px.png', // Seat 3: East (Opponent)
];
const SEAT_GL_COORDS = [
  [0.5, 0.84],
  [0.14, 0.50],
  [0.5, 0.14],
  [0.86, 0.50],
];
const PACE_MS = {
  relaxed: { play: 760, trickPause: 1650 },
  normal:  { play: 500, trickPause: 1200 },
  brisk:   { play: 260, trickPause: 720 },
};

// ==================== WASM WORKER RPC CLIENT ====================
class WasmEngineClient {
  constructor() {
    this.worker = new Worker('./js/wasm-worker.js?v=20261229c');
    this.nextId = 1;
    this.pending = new Map();
    this.fatalError = null;
    this.readyPromise = new Promise((resolve, reject) => {
      this._resolveReady = resolve;
      this._rejectReady = reject;
    });

    const failAll = (err) => {
      this.fatalError = err;
      this._rejectReady(err);
      for (const [, entry] of this.pending) {
        entry.reject(err);
      }
      this.pending.clear();
    };

    this.worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'ready') {
        this._resolveReady();
        return;
      }
      if (msg.type === 'fatal') {
        failAll(new Error(msg.error || 'WASM fatal error'));
        return;
      }
      const entry = this.pending.get(msg.id);
      if (entry) {
        this.pending.delete(msg.id);
        entry.resolve(msg);
      }
    };
    this.worker.onerror = (err) => {
      failAll(new Error(err.message || 'Worker error'));
    };
    this.worker.onmessageerror = () => {
      failAll(new Error('Worker message deserialization error'));
    };
  }

  async waitReady() {
    return this.readyPromise;
  }

  async call(req) {
    if (this.fatalError) throw this.fatalError;
    const id = this.nextId++;
    const msg = await new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, req });
    });
    if (!msg.resp || !msg.resp.ok) {
      throw new Error(msg.resp?.error || 'Go engine error');
    }
    return msg.resp;
  }
}

// ==================== APPLICATION CONTROLLER ====================
class WhistApp {
  constructor() {
    this.prefs = this.loadPrefs();
    this.engine = new WasmEngineClient();
    this.tableGL = new TableGL(document.getElementById('table-canvas'));

    this.state = null;
    this.legal = { legalCards: [], reasons: {} };
    this.tutorialMode = false;
    this.botBusy = false;
    this.actionBusy = false;
    this.trickFreeze = null;
    this.freezeDisplayState = null;
    this.runToken = 0;
    this.coachHighlightCard = -1;
    this.stagedCard = null;
    this.renderedStagedCard = null;
    this.coachTurnKey = '';
    this.coachPending = false;
    this.roundCommitted = false;
    this.modalReturnFocus = null;
    this.coachRequestId = 0;
    this.coachRevealed = false;
    this.coachDismissedTurnKey = '';
    this.bannerTimer = 0;
    this.lastAiAdaptation = null;
    this.renderedTrickCards = new Map();
    this.banterTexts = ['', '', '', ''];
    this.banterTimers = [0, 0, 0, 0];
    this.banterLastLine = ['', '', '', ''];
    this.banterPokeCount = [0, 0, 0, 0];
    this.banterPokeResetTimers = [0, 0, 0, 0];

    this.guide = new GuideController(
      document.getElementById('guide-modal'),
      document.getElementById('guide-body'),
      document.getElementById('guide-tabs'),
      {
        getLang: () => this.prefs.lang,
        getFourColor: () => this.prefs.fourColor,
        onStartTutorial: () => {
          this.syncViewToUrl(null, null, { push: false });
          this.startTutorial();
        },
        onTabChange: (tab) => {
          if (this.guide.isOpen()) {
            this.syncViewToUrl('guide', tab, { push: false });
          }
        },
        onClose: () => {
          if (!document.getElementById('welcome-modal').classList.contains('open')) {
            this.advanceBotsIfNeeded();
            this.maybeAutoCoach();
          }
        },
      }
    );

    this.renderWelcomeCardArt();
    this.bindUI();
    this.syncLangToUrl(this.prefs.lang);
    this.applyPrefsToUI();
    this.boot();
  }

  getUrlLang() {
    try {
      const raw = new URLSearchParams(window.location.search).get('lang');
      if (!raw) return null;
      const norm = raw.toLowerCase().trim();
      if (norm === 'ko' || norm === 'kr') return 'ko';
      if (norm === 'en') return 'en';
      return null;
    } catch {
      return null;
    }
  }

  syncLangToUrl(lang) {
    try {
      const url = new URL(window.location.href);
      if (lang === 'ko') {
        url.searchParams.set('lang', 'ko');
      } else {
        url.searchParams.delete('lang');
      }
      const next = url.toString();
      if (next !== window.location.href) {
        window.history.replaceState(window.history.state, '', next);
      }
    } catch {}
  }

  getUrlView() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const raw = (sp.get('view') || '').toLowerCase().trim();
      const tab = (sp.get('tab') || '').toLowerCase().trim() || null;
      if (raw === 'guide' || raw === 'settings') return { view: raw, tab };
      return { view: null, tab: null };
    } catch {
      return { view: null, tab: null };
    }
  }

  syncViewToUrl(view, tab = null, { push = false } = {}) {
    try {
      const url = new URL(window.location.href);
      if (view === 'guide' || view === 'settings') {
        url.searchParams.set('view', view);
        if (view === 'guide' && tab && tab !== 'basics') {
          url.searchParams.set('tab', tab);
        } else {
          url.searchParams.delete('tab');
        }
      } else {
        url.searchParams.delete('view');
        url.searchParams.delete('tab');
      }
      const next = url.toString();
      const pushed = push ? true : !!window.history.state?.pushed;
      const stateObj = view ? { appView: view, tab: tab || null, pushed } : null;
      if (push && next !== window.location.href) {
        window.history.pushState(stateObj, '', next);
      } else if (next !== window.location.href || (view && window.history.state?.appView !== view)) {
        window.history.replaceState(stateObj, '', next);
      }
    } catch {}
  }

  isAnyPageViewOpen() {
    return (
      this.guide.isOpen() ||
      document.getElementById('settings-modal').classList.contains('open')
    );
  }

  isAnyDialogOpen() {
    if (this.isAnyPageViewOpen()) return true;
    return (
      document.getElementById('welcome-modal').classList.contains('open') ||
      document.getElementById('result-modal').classList.contains('open')
    );
  }

  syncAppInert() {
    const appEl = document.getElementById('app');
    if (appEl) appEl.inert = this.isAnyDialogOpen();
  }

  focusModalContainer(containerEl) {
    if (!containerEl) return;
    const focusable = containerEl.querySelector(
      'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    if (focusable && typeof focusable.focus === 'function') {
      requestAnimationFrame(() => focusable.focus({ preventScroll: true }));
    }
  }

  restoreFocusIfClosed() {
    this.syncAppInert();
    if (!this.isAnyDialogOpen() && this.modalReturnFocus) {
      const target = this.modalReturnFocus;
      this.modalReturnFocus = null;
      if (target.isConnected && typeof target.focus === 'function') {
        requestAnimationFrame(() => target.focus({ preventScroll: true }));
      }
    }
  }

  openPageView(view, tab = null, { fromHistory = false } = {}) {
    const wasOpen = this.isAnyPageViewOpen();
    if (!this.isAnyDialogOpen() && document.activeElement instanceof HTMLElement) {
      this.modalReturnFocus = document.activeElement;
    }
    if (view === 'guide') {
      document.getElementById('settings-modal').classList.remove('open');
      this.guide.open(tab || 'basics');
      if (!fromHistory) {
        this.syncViewToUrl('guide', this.guide.activeTab, { push: !wasOpen });
      }
      this.syncAppInert();
      this.focusModalContainer(document.getElementById('guide-modal'));
    } else if (view === 'settings') {
      this.guide.close({ silent: true });
      const el = document.getElementById('settings-modal');
      el.classList.add('open');
      el.scrollTop = 0;
      if (!fromHistory) {
        this.syncViewToUrl('settings', null, { push: !wasOpen });
      }
      this.syncAppInert();
      this.focusModalContainer(el);
    }
  }

  closePageView({ fromHistory = false, replaceOnly = false } = {}) {
    const hadSettings = document.getElementById('settings-modal').classList.contains('open');
    const hadGuide = this.guide.isOpen();
    document.getElementById('settings-modal').classList.remove('open');
    if (hadGuide) this.guide.close();
    this.restoreFocusIfClosed();
    if (!hadSettings && !hadGuide) return;
    if (!fromHistory) {
      if (!replaceOnly && window.history.state?.pushed === true) {
        window.history.back();
      } else {
        this.syncViewToUrl(null, null, { push: false });
      }
    }
    if (hadSettings && !document.getElementById('welcome-modal').classList.contains('open')) {
      this.advanceBotsIfNeeded();
      this.maybeAutoCoach();
    }
  }

  applyUrlView({ fromHistory = false } = {}) {
    const { view, tab } = this.getUrlView();
    if (view === 'guide' || view === 'settings') {
      this.openPageView(view, tab, { fromHistory });
    } else {
      this.closePageView({ fromHistory });
    }
  }

  loadPrefs() {
    const defaults = {
      lang: 'en',
      difficulty: 'adaptive',
      aiLevel: 50,
      autoCoach: false,
      fourColor: false,
      showBadges: true,
      showHints: true,
      twoTapPlay: false,
      crtOn: false,
      bgmOn: true,
      soundOn: true,
      speed: 'normal',
      hasVisited: false,
      roundNumber: 1,
      dealer: 3, // So Seat 0 leads Hand 1 by default!
      match: {
        gameGoal: 5,
        honorsEnabled: false,
        points: [0, 0],
        games: [0, 0],
        rubbers: [0, 0],
      },
      rubberStats: {
        handsPlayed: 0,
        handsWon: 0,
        tricksUs: 0,
        tricksThem: 0,
        ptsUs: 0,
        ptsThem: 0,
        youTricks: 0,
        minaTricks: 0,
        bestHandUs: 0,
        gamesUs: 0,
        gamesThem: 0,
      },
    };
    const urlLang = this.getUrlLang();
    const asInt = (v, fallback, min, max) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      const i = Math.trunc(n);
      return Math.max(min, Math.min(max, i));
    };
    const asPair = (arr, fallback) => {
      if (!Array.isArray(arr) || arr.length !== 2) return [...fallback];
      return [asInt(arr[0], fallback[0], 0, 9999), asInt(arr[1], fallback[1], 0, 9999)];
    };
    const sanitize = (raw) => {
      const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const m = s.match && typeof s.match === 'object' && !Array.isArray(s.match) ? s.match : {};
      const rs = s.rubberStats && typeof s.rubberStats === 'object' && !Array.isArray(s.rubberStats) ? s.rubberStats : {};
      const lang = s.lang === 'ko' ? 'ko' : 'en';
      const difficulty = ['adaptive', 'casual', 'club', 'master'].includes(s.difficulty) ? s.difficulty : defaults.difficulty;
      const speed = ['relaxed', 'normal', 'brisk'].includes(s.speed) ? s.speed : defaults.speed;
      const goal = [5, 7, 10].includes(Number(m.gameGoal)) ? Number(m.gameGoal) : defaults.match.gameGoal;
      return {
        lang,
        difficulty,
        aiLevel: asInt(s.aiLevel, defaults.aiLevel, 0, 100),
        autoCoach: Boolean(s.autoCoach),
        fourColor: Boolean(s.fourColor),
        showBadges: typeof s.showBadges === 'boolean' ? s.showBadges : defaults.showBadges,
        showHints: typeof s.showHints === 'boolean' ? s.showHints : defaults.showHints,
        twoTapPlay: Boolean(s.twoTapPlay),
        crtOn: Boolean(s.crtOn),
        bgmOn: typeof s.bgmOn === 'boolean' ? s.bgmOn : defaults.bgmOn,
        soundOn: typeof s.soundOn === 'boolean' ? s.soundOn : defaults.soundOn,
        speed,
        hasVisited: Boolean(s.hasVisited),
        roundNumber: asInt(s.roundNumber, defaults.roundNumber, 1, 99999),
        dealer: asInt(s.dealer, defaults.dealer, 0, 3),
        match: {
          gameGoal: goal,
          honorsEnabled: Boolean(m.honorsEnabled),
          points: asPair(m.points, defaults.match.points),
          games: asPair(m.games, defaults.match.games),
          rubbers: asPair(m.rubbers, defaults.match.rubbers),
        },
        rubberStats: {
          handsPlayed: asInt(rs.handsPlayed, 0, 0, 9999),
          handsWon: asInt(rs.handsWon, 0, 0, 9999),
          tricksUs: asInt(rs.tricksUs, 0, 0, 99999),
          tricksThem: asInt(rs.tricksThem, 0, 0, 99999),
          ptsUs: asInt(rs.ptsUs, 0, 0, 99999),
          ptsThem: asInt(rs.ptsThem, 0, 0, 99999),
          youTricks: asInt(rs.youTricks, 0, 0, 99999),
          minaTricks: asInt(rs.minaTricks, 0, 0, 99999),
          bestHandUs: asInt(rs.bestHandUs, 0, 0, 13),
          gamesUs: asInt(rs.gamesUs, 0, 0, 99),
          gamesThem: asInt(rs.gamesThem, 0, 0, 99),
        },
      };
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const merged = sanitize(saved);
      if (urlLang) {
        merged.lang = urlLang;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        } catch {}
      }
      return merged;
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      if (urlLang) defaults.lang = urlLang;
      return defaults;
    }
  }

  savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {}
  }

  saveSession() {
    if (!this.state) return;
    try {
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          v: 1,
          state: this.state,
          tutorialMode: !!this.tutorialMode,
          roundCommitted: !!this.roundCommitted,
          lastAiAdaptation: this.lastAiAdaptation,
          lastRubberSummary: this.lastRubberSummary || null,
          savedAt: Date.now(),
        })
      );
    } catch {}
  }

  loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const st = parsed?.state;
      if (
        parsed?.v !== 1 ||
        !st ||
        typeof st !== 'object' ||
        !Array.isArray(st.hands) ||
        st.hands.length !== 4 ||
        !Array.isArray(st.tricksWonByTeam) ||
        st.tricksWonByTeam.length !== 2 ||
        !Array.isArray(st.tricksWonBySeat) ||
        st.tricksWonBySeat.length !== 4 ||
        !st.match ||
        !Array.isArray(st.match.points) ||
        st.match.points.length !== 2 ||
        !Array.isArray(st.match.games) ||
        st.match.games.length !== 2 ||
        !Array.isArray(st.match.rubbers) ||
        st.match.rubbers.length !== 2 ||
        (st.phase !== 'playing' && st.phase !== 'round_end')
      ) {
        return null;
      }
      for (const h of st.hands) {
        if (!Array.isArray(h) || h.some((c) => !Number.isInteger(c) || c < 0 || c >= 52)) {
          return null;
        }
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
  }

  getDisplayState() {
    return this.freezeDisplayState || this.state;
  }

  renderWelcomeCardArt() {
    const slot = document.getElementById('welcome-front-card');
    if (!slot) return;
    slot.innerHTML = '';
    slot.appendChild(
      createCardElement(SUIT_HEARTS * 13 + 12, {
        trump: SUIT_HEARTS,
        showBadges: false,
        fourColor: this.prefs.fourColor,
        lang: this.prefs.lang,
        size: 'hand',
      })
    );
  }

  async boot() {
    try {
      await this.engine.waitReady();
      document.getElementById('loading-overlay').classList.add('fade-out');

      if (!this.prefs.hasVisited) {
        this.openModal('welcome-modal');
        await this.startNewRound({ silent: true, pauseBots: true });
        this.applyUrlView({ fromHistory: true });
        return;
      }

      // Restore exact in-progress hand (or round-end summary) after page reload / close & reopen
      const saved = this.loadSession();
      if (saved) {
        try {
          const resp = await this.engine.call({ op: 'analyzeHuman', state: saved.state });
          this.tutorialMode = !!saved.tutorialMode;
          this.lastAiAdaptation = saved.lastAiAdaptation || null;
          this.lastRubberSummary = saved.lastRubberSummary || null;
          this.roundCommitted = saved.state.phase === 'round_end' ? saved.roundCommitted !== false : false;
          this.ingestResponse(resp);
          if (this.state.phase === 'round_end' && !this.roundCommitted) {
            this.commitRoundEnd();
          }
          this.tableGL.setMood(this.state.phase === 'round_end' && this.state.result?.winningTeam === 0 ? 'victory' : 'playing');
          this.render();
          if (this.state.phase === 'round_end') {
            this.renderResultModal();
            this.openModal('result-modal');
          } else {
            this.showBanner(
              t(this.prefs.lang, 'bannerResumed', { round: this.state.roundNumber, trick: this.state.trickNumber }),
              'jade',
              2200
            );
            this.advanceBotsIfNeeded();
            this.maybeAutoCoach();
          }
          this.applyUrlView({ fromHistory: true });
          return;
        } catch {
          this.clearSession();
        }
      }

      await this.startNewRound({ silent: true, pauseBots: false });
      this.applyUrlView({ fromHistory: true });
    } catch (err) {
      document.getElementById('loading-text').textContent = t(this.prefs.lang, 'bannerEngineError', {
        msg: err.message,
      });
    }
  }

  bindUI() {
    window.addEventListener('resize', () => this.tableGL.resize());
    window.addEventListener('pointermove', (e) => {
      this.tableGL.setPointer(e.clientX / Math.max(window.innerWidth, 1), e.clientY / Math.max(window.innerHeight, 1));
    });

    // Unlock shared Web Audio (SFX + Public Domain BGM) on trusted iOS Safari gestures (touchend / click)
    const unlockEvents = ['touchend', 'click', 'keydown'];
    const unlockAudio = () => {
      sound.unlock(true);
      if (this.prefs.bgmOn) bgm.unlock();
      if (sound.ctx?.state === 'running' && sound.iosSessionPrimed) {
        for (const ev of unlockEvents) {
          window.removeEventListener(ev, unlockAudio, { capture: true });
        }
      }
    };
    for (const ev of unlockEvents) {
      window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
    }

    document.getElementById('btn-brand').addEventListener('click', () => this.openModal('welcome-modal'));
    document.getElementById('btn-guide').addEventListener('click', () => this.openPageView('guide', 'basics'));
    document.getElementById('btn-guide-close').addEventListener('click', () => this.closePageView());
    document.getElementById('btn-tracker').addEventListener('click', () => this.toggleTracker());
    document.getElementById('btn-coach').addEventListener('click', () => {
      this.toggleTurnCoach();
    });
    document.getElementById('btn-coach-close').addEventListener('click', () => {
      this.dismissTurnCoach();
    });
    document.getElementById('btn-lang').addEventListener('click', () => {
      this.setLanguage(this.prefs.lang === 'en' ? 'ko' : 'en');
    });
    document.getElementById('btn-bgm').addEventListener('click', () => {
      this.prefs.bgmOn = !this.prefs.bgmOn;
      bgm.setEnabled(this.prefs.bgmOn);
      if (this.prefs.bgmOn) bgm.unlock();
      this.savePrefs();
      this.applyPrefsToUI();
    });
    document.getElementById('btn-mute').addEventListener('click', () => {
      this.prefs.soundOn = !this.prefs.soundOn;
      sound.setMuted(!this.prefs.soundOn);
      if (this.prefs.soundOn) {
        sound.unlock(true);
        sound.bidClick();
      }
      this.savePrefs();
      this.applyPrefsToUI();
    });
    document.getElementById('btn-settings').addEventListener('click', () => this.openPageView('settings'));
    document.getElementById('btn-settings-close').addEventListener('click', () => this.closePageView());
    window.addEventListener('popstate', () => this.applyUrlView({ fromHistory: true }));

    document.querySelectorAll('[data-set-lang]').forEach((b) => {
      b.addEventListener('click', () => this.setLanguage(b.dataset.setLang));
    });
    document.querySelectorAll('#welcome-diff-seg button, #settings-diff-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        this.prefs.difficulty = b.dataset.diff;
        this.savePrefs();
        this.applyPrefsToUI();
        if (this.state) this.renderHud();
      });
    });

    document.getElementById('btn-start-tutorial').addEventListener('click', () => {
      this.prefs.hasVisited = true;
      this.savePrefs();
      this.closeModal('welcome-modal');
      this.startTutorial();
    });
    document.getElementById('btn-start-quick').addEventListener('click', () => {
      this.prefs.hasVisited = true;
      this.savePrefs();
      this.closeModal('welcome-modal');
      const wasTutorial = this.tutorialMode;
      this.tutorialMode = false;
      this.updateTutorialBanner();
      if (wasTutorial || !this.state || this.state.phase === 'round_end') {
        this.startNewRound();
      } else {
        this.advanceBotsIfNeeded();
        this.maybeAutoCoach();
      }
    });
    document.getElementById('btn-start-guide').addEventListener('click', () => {
      this.prefs.hasVisited = true;
      this.savePrefs();
      this.closeModal('welcome-modal');
      this.openPageView('guide', 'basics');
    });

    document.getElementById('btn-tut-exit').addEventListener('click', () => {
      this.tutorialMode = false;
      this.updateTutorialBanner();
      this.startNewRound();
    });

    // Settings
    document.querySelectorAll('#settings-lang-seg button').forEach((b) => {
      b.addEventListener('click', () => this.setLanguage(b.dataset.lang));
    });
    document.querySelectorAll('#settings-speed-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        this.prefs.speed = b.dataset.speed;
        this.savePrefs();
        this.applyPrefsToUI();
      });
    });
    document.querySelectorAll('#settings-goal-seg button').forEach((b) => {
      b.addEventListener('click', () => {
        this.prefs.match.gameGoal = Number(b.dataset.goal);
        if (this.state) this.state.match.gameGoal = this.prefs.match.gameGoal;
        this.savePrefs();
        this.saveSession();
        this.applyPrefsToUI();
        this.render();
      });
    });
    document.getElementById('chk-honors').addEventListener('change', (e) => {
      this.prefs.match.honorsEnabled = e.target.checked;
      if (this.state) this.state.match.honorsEnabled = e.target.checked;
      this.savePrefs();
      this.saveSession();
    });
    document.getElementById('chk-four-color').addEventListener('change', (e) => {
      this.prefs.fourColor = e.target.checked;
      this.savePrefs();
      this.renderWelcomeCardArt();
      this.render();
    });
    document.getElementById('chk-badges').addEventListener('change', (e) => {
      this.prefs.showBadges = e.target.checked;
      this.savePrefs();
      this.render();
    });
    document.getElementById('chk-coach').addEventListener('change', (e) => {
      this.setCoachEnabled(e.target.checked, { userTriggered: true });
    });
    document.getElementById('chk-hints').addEventListener('change', (e) => {
      this.prefs.showHints = e.target.checked;
      this.savePrefs();
      this.render();
    });
    document.getElementById('chk-two-tap').addEventListener('change', (e) => {
      this.prefs.twoTapPlay = e.target.checked;
      this.savePrefs();
      this.setStagedCard(null);
      this.render();
    });
    document.getElementById('table-stage').addEventListener('click', (e) => {
      if (
        this.stagedCard !== null &&
        !e.target.closest('.playing-card, .trick-slot.is-staged, .coach-popover, .seat-card, button')
      ) {
        sound.bidClick();
        this.setStagedCard(null);
      }
    });
    const seatsLayer = document.querySelector('.seats-layer');
    seatsLayer?.addEventListener('click', (e) => {
      const card = e.target.closest('.seat-card');
      if (!card) return;
      const seatEl = card.closest('.seat');
      const seat = Number(seatEl?.dataset.seat);
      if (seat >= 1 && seat <= 3) {
        e.stopPropagation();
        this.handleBotAvatarPoke(seat);
      }
    });
    seatsLayer?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const avatar = e.target.closest('.seat-avatar-wrap');
      if (!avatar) return;
      const seatEl = avatar.closest('.seat');
      const seat = Number(seatEl?.dataset.seat);
      if (seat >= 1 && seat <= 3) {
        e.preventDefault();
        this.handleBotAvatarPoke(seat);
      }
    });
    document.getElementById('chk-crt').addEventListener('change', (e) => {
      this.prefs.crtOn = e.target.checked;
      this.tableGL.setCrt(this.prefs.crtOn);
      this.savePrefs();
    });
    document.getElementById('chk-bgm').addEventListener('change', (e) => {
      this.prefs.bgmOn = e.target.checked;
      bgm.setEnabled(this.prefs.bgmOn);
      if (this.prefs.bgmOn) bgm.unlock();
      this.savePrefs();
      this.applyPrefsToUI();
    });
    document.getElementById('btn-bgm-next').addEventListener('click', () => {
      if (!this.prefs.bgmOn) {
        this.prefs.bgmOn = true;
        bgm.setEnabled(true);
        this.savePrefs();
      }
      bgm.unlock();
      bgm.nextTrack();
      sound.bidClick();
      this.applyPrefsToUI();
    });
    bgm.onTrackChange(() => this.updateBgmTrackLabel());
    document.getElementById('chk-sound').addEventListener('change', (e) => {
      this.prefs.soundOn = e.target.checked;
      sound.setMuted(!this.prefs.soundOn);
      this.savePrefs();
      this.applyPrefsToUI();
    });
    document.getElementById('btn-settings-tutorial').addEventListener('click', () => {
      this.closePageView({ replaceOnly: true });
      this.startTutorial();
    });
    document.getElementById('btn-settings-reset').addEventListener('click', async () => {
      this.prefs.roundNumber = 1;
      this.prefs.dealer = 3;
      this.prefs.aiLevel = 50;
      this.prefs.match.points = [0, 0];
      this.prefs.match.games = [0, 0];
      this.prefs.match.rubbers = [0, 0];
      this.prefs.rubberStats = this.freshRubberStats();
      this.lastRubberSummary = null;
      this.lastAiAdaptation = null;
      this.clearSession();
      this.savePrefs();
      this.closePageView({ replaceOnly: true });
      this.closeModal('result-modal');
      this.closeModal('welcome-modal');
      this.tutorialMode = false;
      this.applyPrefsToUI();
      await this.startNewRound({ silent: true });
      sound.cardDeal();
      this.showBanner(t(this.prefs.lang, 'bannerReset'), 'jade', 2400);
    });

    const mtsStrip = document.getElementById('mobile-team-strip');
    const toggleMobileLegend = () => {
      const leg = document.getElementById('mts-legend');
      if (!leg || !mtsStrip) return;
      const open = leg.classList.toggle('hidden') === false;
      mtsStrip.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    mtsStrip?.addEventListener('click', toggleMobileLegend);
    mtsStrip?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleMobileLegend();
      }
    });
    const sbLegendBtn = document.getElementById('btn-sb-legend');
    sbLegendBtn?.addEventListener('click', () => {
      const leg = document.getElementById('sb-legend');
      if (!leg) return;
      const open = leg.classList.toggle('hidden') === false;
      sbLegendBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      sbLegendBtn.classList.toggle('active', open);
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.isAnyPageViewOpen()) {
          this.closePageView();
          return;
        }
        if (this.prefs.hasVisited) this.closeModal('welcome-modal');
        const tracker = document.getElementById('tracker-drawer');
        if (tracker && !tracker.classList.contains('hidden')) {
          tracker.classList.add('hidden');
          document.getElementById('btn-tracker')?.classList.remove('active');
        }
        if (this.stagedCard !== null) {
          this.setStagedCard(null);
        }
      }
    });
  }

  openModal(id) {
    if (!this.isAnyDialogOpen() && document.activeElement instanceof HTMLElement) {
      this.modalReturnFocus = document.activeElement;
    }
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    this.syncAppInert();
    this.focusModalContainer(el);
  }

  updateBgmTrackLabel() {
    const el = document.getElementById('s-bgm-track');
    if (!el) return;
    const tr = bgm.getCurrentTrack();
    const isKo = this.prefs.lang === 'ko';
    el.textContent = `♪ ${isKo ? tr.titleKo : tr.titleEn} · ${isKo ? tr.composerKo : tr.composerEn}`;
  }

  closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
    this.restoreFocusIfClosed();
  }

  setLanguage(lang) {
    this.prefs.lang = lang === 'ko' ? 'ko' : 'en';
    document.documentElement.lang = this.prefs.lang;
    this.savePrefs();
    this.syncLangToUrl(this.prefs.lang);
    this.hideCoach();
    this.clearBanner();
    this.clearSeatBanters();
    this.applyPrefsToUI();
    if (this.guide.isOpen()) this.guide.render();
    if (document.getElementById('result-modal').classList.contains('open')) {
      this.renderResultModal();
    }
    this.render();
  }

  applyPrefsToUI() {
    const L = this.prefs.lang;
    document.documentElement.lang = L;
    sound.setMuted(!this.prefs.soundOn);
    bgm.setEnabled(!!this.prefs.bgmOn);
    this.tableGL.setCrt(!!this.prefs.crtOn);

    document.getElementById('btn-brand').title = t(L, 'titleBrand');
    document.getElementById('lbl-coach').textContent = t(L, 'btnCoach');
    document.getElementById('lbl-tracker').textContent = t(L, 'btnTracker');
    document.getElementById('lbl-guide').textContent = t(L, 'btnGuide');
    const langBtn = document.getElementById('btn-lang');
    langBtn.textContent = L === 'en' ? '한국어' : 'English';
    langBtn.title = t(L, 'titleLang');

    const icoSoundOn = `<svg class="px-svg" viewBox="0 0 14 14" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="5" width="3" height="4" fill="currentColor"/><rect x="4" y="4" width="1" height="6" fill="currentColor"/><rect x="5" y="3" width="1" height="8" fill="currentColor"/><rect x="6" y="2" width="2" height="10" fill="currentColor"/><rect x="9" y="5" width="1" height="4" fill="currentColor"/><rect x="11" y="3" width="1" height="2" fill="currentColor"/><rect x="12" y="5" width="1" height="4" fill="currentColor"/><rect x="11" y="9" width="1" height="2" fill="currentColor"/></svg>`;
    const icoSoundOff = `<svg class="px-svg" viewBox="0 0 14 14" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="5" width="3" height="4" fill="currentColor"/><rect x="4" y="4" width="1" height="6" fill="currentColor"/><rect x="5" y="3" width="1" height="8" fill="currentColor"/><rect x="6" y="2" width="2" height="10" fill="currentColor"/><rect x="9" y="5" width="1" height="1" fill="#fe5f55"/><rect x="10" y="6" width="1" height="2" fill="#fe5f55"/><rect x="11" y="5" width="1" height="1" fill="#fe5f55"/><rect x="9" y="8" width="1" height="1" fill="#fe5f55"/><rect x="11" y="8" width="1" height="1" fill="#fe5f55"/></svg>`;
    const icoBgmOn = `<svg class="px-svg" viewBox="0 0 14 14" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="2" width="7" height="2" fill="currentColor"/><rect x="5" y="4" width="2" height="7" fill="currentColor"/><rect x="10" y="4" width="2" height="6" fill="currentColor"/><rect x="2" y="9" width="4" height="3" fill="currentColor"/><rect x="8" y="8" width="4" height="3" fill="currentColor"/></svg>`;
    const icoBgmOff = `<svg class="px-svg" viewBox="0 0 14 14" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><rect x="5" y="2" width="7" height="2" fill="currentColor"/><rect x="5" y="4" width="2" height="7" fill="currentColor"/><rect x="10" y="4" width="2" height="6" fill="currentColor"/><rect x="2" y="9" width="4" height="3" fill="currentColor"/><rect x="8" y="8" width="4" height="3" fill="currentColor"/><rect x="2" y="2" width="2" height="2" fill="#fe5f55"/><rect x="4" y="4" width="2" height="2" fill="#fe5f55"/><rect x="6" y="6" width="2" height="2" fill="#fe5f55"/><rect x="8" y="8" width="2" height="2" fill="#fe5f55"/><rect x="10" y="10" width="2" height="2" fill="#fe5f55"/></svg>`;
    const bgmBtn = document.getElementById('btn-bgm');
    bgmBtn.innerHTML = this.prefs.bgmOn ? icoBgmOn : icoBgmOff;
    bgmBtn.classList.toggle('is-muted', !this.prefs.bgmOn);
    bgmBtn.title = t(L, 'titleBgm');
    bgmBtn.setAttribute('aria-label', t(L, 'titleBgm'));

    const muteBtn = document.getElementById('btn-mute');
    muteBtn.innerHTML = this.prefs.soundOn ? icoSoundOn : icoSoundOff;
    muteBtn.classList.toggle('is-muted', !this.prefs.soundOn);
    muteBtn.title = t(L, 'titleSound');
    muteBtn.setAttribute('aria-label', t(L, 'titleSound'));
    const settingsBtn = document.getElementById('btn-settings');
    settingsBtn.title = t(L, 'titleSettings');
    settingsBtn.setAttribute('aria-label', t(L, 'titleSettings'));

    document.getElementById('w-eyebrow').textContent = t(L, 'welcomeEyebrow');
    document.getElementById('w-title').textContent = t(L, 'welcomeTitle');
    document.getElementById('w-lead').textContent = t(L, 'welcomeLead');
    document.getElementById('w-diff-label').textContent = t(L, 'welcomeDifficulty');
    document.getElementById('w-c1-title').textContent = t(L, 'welcomeCard1Title');
    document.getElementById('w-c1-desc').textContent = t(L, 'welcomeCard1Desc');
    document.getElementById('w-c2-title').textContent = t(L, 'welcomeCard2Title');
    document.getElementById('w-c2-desc').textContent = t(L, 'welcomeCard2Desc');
    document.getElementById('w-c3-title').textContent = t(L, 'welcomeCard3Title');
    document.getElementById('w-c3-desc').textContent = t(L, 'welcomeCard3Desc');

    document.querySelectorAll('[data-set-lang]').forEach((b) => {
      b.classList.toggle('active', b.dataset.setLang === L);
    });

    const diffNames = {
      adaptive: t(L, 'diffAdaptive'),
      casual: t(L, 'diffCasual'),
      club: t(L, 'diffClub'),
      master: t(L, 'diffMaster'),
    };
    document.querySelectorAll('#welcome-diff-seg button, #settings-diff-seg button').forEach((b) => {
      b.textContent = diffNames[b.dataset.diff];
      b.classList.toggle('active', b.dataset.diff === this.prefs.difficulty);
    });

    document.getElementById('s-title').textContent = t(L, 'settingsTitle');
    document.getElementById('s-diff-lbl').textContent = t(L, 'settingDifficulty');
    document.getElementById('s-lang-lbl').textContent = t(L, 'settingLanguage');
    document.getElementById('s-speed-lbl').textContent = t(L, 'settingSpeed');
    document.getElementById('s-goal-lbl').textContent = t(L, 'settingGoal');
    document.getElementById('s-honors-lbl').textContent = t(L, 'settingHonors');
    document.getElementById('s-4c-lbl').textContent = t(L, 'settingFourColor');
    document.getElementById('s-badges-lbl').textContent = t(L, 'settingBadges');
    document.getElementById('s-coach-lbl').textContent = t(L, 'settingCoach');
    document.getElementById('s-hints-lbl').textContent = t(L, 'settingHintStrip');
    document.getElementById('s-two-tap-lbl').textContent = t(L, 'settingTwoTap');
    document.getElementById('s-crt-lbl').textContent = t(L, 'settingCrt');
    document.getElementById('s-bgm-lbl').textContent = t(L, 'settingBgm');
    document.getElementById('btn-bgm-next').textContent = t(L, 'btnNextTrack');
    this.updateBgmTrackLabel();
    document.getElementById('s-sound-lbl').textContent = t(L, 'settingSound');
    const pdfHref = L === 'ko' ? './assets/whist-offline-kit-ko.pdf' : './assets/whist-offline-kit-en.pdf';
    const pdfFile = L === 'ko' ? 'whist-offline-kit-ko.pdf' : 'whist-offline-kit-en.pdf';
    const guidePdfBtn = document.getElementById('btn-guide-pdf');
    if (guidePdfBtn) {
      guidePdfBtn.textContent = t(L, 'btnPrintPdf');
      guidePdfBtn.setAttribute('href', pdfHref);
    }
    const sPdfLbl = document.getElementById('s-pdf-lbl');
    if (sPdfLbl) sPdfLbl.textContent = t(L, 'settingOfflinePdf');
    const sPdfSub = document.getElementById('s-pdf-sub');
    if (sPdfSub) sPdfSub.textContent = t(L, 'settingOfflinePdfSub');
    const sPdfView = document.getElementById('btn-settings-pdf-view');
    if (sPdfView) {
      sPdfView.textContent = t(L, 'btnPrintShort');
      sPdfView.setAttribute('href', pdfHref);
    }
    const sPdfDl = document.getElementById('btn-settings-pdf-dl');
    if (sPdfDl) {
      sPdfDl.textContent = t(L, 'btnPdfShort');
      sPdfDl.setAttribute('href', pdfHref);
      sPdfDl.setAttribute('download', pdfFile);
    }
    document.getElementById('s-music-credit').textContent = t(L, 'musicCredit');
    document.getElementById('btn-settings-tutorial').textContent = t(L, 'btnReplayTutorial');
    document.getElementById('btn-settings-reset').textContent = t(L, 'btnResetScores');
    document.getElementById('s-author-link').textContent = t(L, 'footerAuthor');
    document.getElementById('s-oss-link').textContent = t(L, 'footerOpenSource');
    const wAuthor = document.getElementById('w-author-link');
    if (wAuthor) wAuthor.textContent = t(L, 'footerAuthor');
    const wOss = document.getElementById('w-oss-link');
    if (wOss) wOss.textContent = t(L, 'footerOpenSource');

    const speedNames = { relaxed: t(L, 'speedRelaxed'), normal: t(L, 'speedNormal'), brisk: t(L, 'speedBrisk') };
    document.querySelectorAll('#settings-speed-seg button').forEach((b) => {
      const active = b.dataset.speed === this.prefs.speed;
      b.textContent = speedNames[b.dataset.speed];
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('#settings-lang-seg button').forEach((b) => {
      const active = b.dataset.lang === L;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('#settings-goal-seg button').forEach((b) => {
      const active = Number(b.dataset.goal) === this.prefs.match.gameGoal;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('#welcome-diff-seg button, #settings-diff-seg button').forEach((b) => {
      b.setAttribute('aria-pressed', b.classList.contains('active') ? 'true' : 'false');
    });

    document.getElementById('btn-bgm')?.setAttribute('aria-pressed', this.prefs.bgmOn ? 'true' : 'false');
    document.getElementById('btn-mute')?.setAttribute('aria-pressed', this.prefs.soundOn ? 'true' : 'false');
    document.getElementById('gauge-pips')?.setAttribute('aria-label', t(L, 'ariaTricksGauge'));
    document.getElementById('match-box')?.setAttribute('aria-label', t(L, 'ariaMatchProgress'));
    document.getElementById('mobile-team-strip')?.setAttribute('aria-label', t(L, 'ariaTeamScoreboard'));
    document.getElementById('btn-sb-legend')?.setAttribute('aria-label', t(L, 'ariaToggleLegend'));
    document.getElementById('player-hand')?.setAttribute('aria-label', t(L, 'ariaYourHand'));
    document.getElementById('guide-tabs')?.setAttribute('aria-label', t(L, 'ariaGuideSections'));
    document.getElementById('result-modal')?.setAttribute('aria-label', t(L, 'ariaRoundSummary'));

    document.getElementById('chk-honors').checked = !!this.prefs.match.honorsEnabled;
    document.getElementById('chk-four-color').checked = this.prefs.fourColor;
    document.getElementById('chk-badges').checked = this.prefs.showBadges;
    document.getElementById('chk-coach').checked = !!this.prefs.autoCoach;
    document.getElementById('chk-hints').checked = this.prefs.showHints;
    document.getElementById('chk-two-tap').checked = this.isTwoTapActive();

    const coachBtn = document.getElementById('btn-coach');
    if (coachBtn) coachBtn.title = t(L, 'coachTitle');
    this.syncCoachButtonState();
    document.getElementById('chk-crt').checked = !!this.prefs.crtOn;
    document.getElementById('chk-bgm').checked = !!this.prefs.bgmOn;
    document.getElementById('chk-sound').checked = this.prefs.soundOn;
    document.getElementById('guide-modal-title').textContent = t(L, 'guideModalTitle');
    document.getElementById('tut-pill').textContent = t(L, 'tutBadge');
    document.getElementById('btn-tut-exit').textContent = t(L, 'tutExit');
    const backLbl = t(L, 'btnBack');
    for (const id of ['btn-guide-close', 'btn-settings-close']) {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = backLbl;
        el.setAttribute('aria-label', backLbl);
      }
    }
    document.getElementById('btn-coach-close')?.setAttribute('aria-label', t(L, 'btnClose'));
  }

  toggleTracker() {
    const el = document.getElementById('tracker-drawer');
    const btn = document.getElementById('btn-tracker');
    const open = el.classList.toggle('hidden') === false;
    btn.classList.toggle('active', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) renderCardTracker(el, this.state, this.prefs.lang, this.prefs.fourColor);
  }

  showBanner(text, variant = 'gold', durationMs = 2200) {
    const el = document.getElementById('table-banner');
    el.textContent = text;
    el.className = `table-banner banner-${variant}`;
    clearTimeout(this.bannerTimer);
    if (durationMs > 0) {
      this.bannerTimer = setTimeout(() => el.classList.add('hidden'), durationMs);
    }
  }

  clearBanner() {
    clearTimeout(this.bannerTimer);
    document.getElementById('table-banner').classList.add('hidden');
    const layer = document.getElementById('impact-layer');
    if (layer) layer.innerHTML = '';
  }

  clearSeatBanter(seat) {
    clearTimeout(this.banterTimers[seat]);
    this.banterTimers[seat] = 0;
    this.banterTexts[seat] = '';
    const seatEl = document.getElementById(`seat-${seat}`);
    if (!seatEl) return;
    seatEl.classList.remove('has-banter');
    seatEl.querySelector(':scope > .seat-banter')?.remove();
  }

  clearSeatBanters() {
    for (const p of [1, 2, 3]) {
      this.clearSeatBanter(p);
      clearTimeout(this.banterPokeResetTimers[p]);
      this.banterPokeResetTimers[p] = 0;
      this.banterPokeCount[p] = 0;
    }
  }

  handleBotAvatarPoke(seat) {
    if (!this.state || seat < 1 || seat > 3) return;
    const s = this.getDisplayState();
    const curTrick = s.currentTrick || [];
    const currentTrickWinner =
      curTrick.length > 0
        ? this.computePartialWinnerSeat(curTrick, s.trumpSuit, s.trickLeadSuit)
        : -1;

    this.banterPokeCount[seat] = (this.banterPokeCount[seat] || 0) + 1;
    clearTimeout(this.banterPokeResetTimers[seat]);
    this.banterPokeResetTimers[seat] = setTimeout(() => {
      this.banterPokeCount[seat] = 0;
    }, 7500);

    const line = pickWhistBanter(
      seat,
      {
        state: s,
        aiLevel: this.getEffectiveAiLevel(),
        currentTrickWinner,
        pokeCount: this.banterPokeCount[seat],
        lastText: this.banterLastLine[seat],
      },
      this.prefs.lang
    );
    if (!line) return;

    this.banterLastLine[seat] = line;
    sound.avatarPoke(this.banterPokeCount[seat]);

    // On narrow mobile screens, keep only one active banter bubble so neighboring seats never overlap
    if (window.innerWidth <= 640) {
      for (const p of [1, 2, 3]) {
        if (p !== seat) this.clearSeatBanter(p);
      }
    }

    const seatEl = document.getElementById(`seat-${seat}`);
    if (!seatEl) return;
    const av = seatEl.querySelector('.seat-avatar-wrap');
    if (av) {
      av.classList.remove('is-poked');
      void av.offsetWidth;
      av.classList.add('is-poked');
    }

    this.banterTexts[seat] = line;
    seatEl.classList.add('has-banter');
    seatEl.querySelector(':scope > .seat-banter')?.remove();
    const bubble = document.createElement('div');
    bubble.className = `seat-banter${this.banterPokeCount[seat] >= 3 ? ' is-egg' : ''}`;
    bubble.setAttribute('role', 'status');
    bubble.textContent = line;
    seatEl.appendChild(bubble);

    clearTimeout(this.banterTimers[seat]);
    this.banterTimers[seat] = setTimeout(() => {
      this.clearSeatBanter(seat);
    }, 3400);
  }

  triggerScreenShake(size = 'sm') {
    const col = document.querySelector('.playfield-col');
    if (!col) return;
    col.classList.remove('shake-sm', 'shake-lg');
    void col.offsetWidth;
    col.classList.add(size === 'lg' ? 'shake-lg' : 'shake-sm');
  }

  spawnImpactPopup(text, style = 'gold', leftPct = 50, topPct = 44) {
    const layer = document.getElementById('impact-layer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `impact-popup impact-${style}`;
    el.style.left = `${leftPct}%`;
    el.style.top = `${topPct}%`;
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  pulseScoreTile(tileId) {
    const el = document.getElementById(tileId);
    if (!el) return;
    el.classList.remove('tile-pop');
    void el.offsetWidth;
    el.classList.add('tile-pop');
  }

  isCoachTurnReady() {
    if (!this.state || this.state.phase !== 'playing' || this.state.currentPlayer !== 0) return false;
    if (this.botBusy || this.trickFreeze) return false;
    return true;
  }

  isCoachVisible() {
    const el = document.getElementById('coach-popover');
    return !!el && !el.classList.contains('hidden');
  }

  syncCoachButtonState() {
    const coachBtn = document.getElementById('btn-coach');
    if (!coachBtn) return;
    const ready = this.isCoachTurnReady();
    const active = ready && (this.isCoachVisible() || this.coachPending);
    coachBtn.disabled = !ready;
    coachBtn.classList.toggle('active', active);
    coachBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  hideCoach() {
    this.coachRequestId++;
    this.coachPending = false;
    this.coachRevealed = false;
    document.getElementById('coach-popover').classList.add('hidden');
    this.coachHighlightCard = -1;
    this.coachTurnKey = '';
    this.syncCoachButtonState();
    if (this.state) this.renderPlayerHand();
  }

  toggleTurnCoach() {
    if (!this.isCoachTurnReady() || this.coachPending) return;
    if (this.isCoachVisible()) {
      this.dismissTurnCoach();
      return;
    }
    this.coachDismissedTurnKey = '';
    this.coachRevealed = true;
    this.syncCoachButtonState();
    this.requestCoachHint({ silent: false });
  }

  dismissTurnCoach() {
    this.coachDismissedTurnKey = this.getCoachTurnKey();
    this.hideCoach();
    sound.bidClick();
  }

  setCoachEnabled(enabled, { userTriggered = false } = {}) {
    this.prefs.autoCoach = !!enabled;
    this.savePrefs();
    this.applyPrefsToUI();
    if (!this.prefs.autoCoach) {
      this.hideCoach();
      if (userTriggered) sound.bidClick();
    } else {
      this.coachDismissedTurnKey = '';
      this.coachTurnKey = '';
      if (userTriggered) sound.bidClick();
      this.maybeAutoCoach();
    }
  }

  getCoachStateSignature() {
    const s = this.state;
    if (!s) return '';
    const hand = [...(s.hands?.[0] || [])].sort((a, b) => a - b).join(',');
    const cur = (s.currentTrick || []).map((p) => `${p.player}:${p.card}`).join(',');
    const done = (s.completedTricks || []).map((tr) => (tr.plays || []).map((p) => p.card).join('.')).join('/');
    return `w|${s.roundNumber}|${s.dealer}|${s.trumpSuit}|${s.turnUpCard}|${s.trickNumber}|${hand}|${cur}|${done}`;
  }

  hashCoachSeed(sig) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < sig.length; i++) {
      h ^= sig.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h === 0 ? 1 : h;
  }

  getCoachTurnKey() {
    const sig = this.getCoachStateSignature();
    return sig ? `${sig}|${this.prefs.lang}` : '';
  }

  maybeAutoCoach() {
    this.syncCoachButtonState();
    if (!this.prefs.autoCoach && !this.tutorialMode) return;
    if (!this.isCoachTurnReady()) return;
    if (document.getElementById('welcome-modal').classList.contains('open')) return;
    const key = this.getCoachTurnKey();
    if (!key || this.coachTurnKey === key || this.coachDismissedTurnKey === key || this.coachPending) return;
    this.coachRevealed = true;
    this.requestCoachHint({ silent: true, turnKey: key });
  }

  // ==================== ROUND LIFECYCLE ====================
  async startNewRound({ silent = false, pauseBots = false } = {}) {
    const tok = ++this.runToken;
    this.coachRequestId++;
    this.coachPending = false;
    this.botBusy = false;
    this.actionBusy = false;
    this.trickFreeze = null;
    this.freezeDisplayState = null;
    this.clearBanner();
    this.clearSeatBanters();
    this.hideCoach();
    this.closeModal('result-modal');
    const slots = document.getElementById('trick-slots');
    if (slots) slots.className = 'trick-slots';

    this.roundCommitted = false;
    let resp;
    try {
      resp = await this.engine.call({
        op: 'newRound',
        dealer: this.prefs.dealer,
        roundNumber: this.prefs.roundNumber,
        match: this.prefs.match,
      });
    } catch (err) {
      if (tok === this.runToken) {
        this.showBanner(t(this.prefs.lang, 'bannerEngineError', { msg: err.message }), 'crimson', 3200);
      }
      return;
    }
    if (tok !== this.runToken) return;
    this.ingestResponse(resp);
    this.tableGL.setMood('playing');
    if (!silent) {
      sound.cardDeal();
      const L = this.prefs.lang;
      this.showBanner(
        t(L, 'bannerTurnUp', {
          dealer: SEAT_NAMES[L][this.state.dealer],
          card: this.state.turnUpCard,
          suit: this.state.trumpSuit,
        }),
        'gold',
        2600
      );
    }
    this.render();
    if (!pauseBots) {
      this.advanceBotsIfNeeded();
    }
  }

  async startTutorial() {
    const tok = ++this.runToken;
    this.coachRequestId++;
    this.coachPending = false;
    this.tutorialMode = true;
    this.botBusy = false;
    this.actionBusy = false;
    this.trickFreeze = null;
    this.freezeDisplayState = null;
    this.clearBanner();
    this.clearSeatBanters();
    this.hideCoach();
    this.closeModal('result-modal');
    const slots = document.getElementById('trick-slots');
    if (slots) slots.className = 'trick-slots';

    this.roundCommitted = false;
    let resp;
    try {
      resp = await this.engine.call({ op: 'newTutorial' });
    } catch (err) {
      if (tok === this.runToken) {
        this.showBanner(t(this.prefs.lang, 'bannerEngineError', { msg: err.message }), 'crimson', 3200);
      }
      return;
    }
    if (tok !== this.runToken) return;
    this.ingestResponse(resp);
    this.tableGL.setMood('playing');
    sound.cardDeal();
    this.render();
  }

  isTwoTapActive() {
    return this.prefs.twoTapPlay === true;
  }

  getStagedCard() {
    if (this.stagedCard === null || !this.state || this.botBusy || this.actionBusy || this.trickFreeze) return null;
    if (this.state.phase !== 'playing' || this.state.currentPlayer !== 0) return null;
    if (!this.isTwoTapActive() || this.legal.legalCards.length <= 1) return null;
    if (!this.legal.legalCards.includes(this.stagedCard)) return null;
    return this.stagedCard;
  }

  setStagedCard(card) {
    if (this.stagedCard === card) return;
    this.stagedCard = card;
    if (card === null) this.renderedStagedCard = null;
    if (this.state) {
      this.renderPlayerHand();
      this.renderTrickArena();
      this.renderHintStrip();
    }
  }

  ingestResponse(resp) {
    this.state = resp.state;
    this.legal = resp.legal || { legalCards: [], reasons: {} };
    this.stagedCard = null;
    this.renderedStagedCard = null;
    this.saveSession();
  }

  // ==================== PLAY EXECUTION ====================
  handleHumanCardClick(card) {
    if (!this.state || this.botBusy || this.actionBusy || this.trickFreeze) return;
    if (this.state.phase !== 'playing' || this.state.currentPlayer !== 0) return;

    if (!this.legal.legalCards.includes(card)) {
      if (this.stagedCard !== null) this.setStagedCard(null);
      const reasonCode = this.legal.reasons[card];
      if (reasonCode) {
        this.showBanner(t(this.prefs.lang, `reason_${reasonCode}`), 'crimson', 1800);
      }
      return;
    }

    if (this.isTwoTapActive() && this.legal.legalCards.length > 1) {
      if (this.getStagedCard() === card) {
        sound.bidClick();
        this.setStagedCard(null);
        return;
      }
      sound.cardHover();
      this.setStagedCard(card);
      return;
    }

    this.stagedCard = null;
    this.renderedStagedCard = null;
    this.executePlayCard(0, card);
  }

  commitStagedCard() {
    const card = this.getStagedCard();
    if (card === null) return;
    this.stagedCard = null;
    this.renderedStagedCard = null;
    this.executePlayCard(0, card);
  }

  async executePlayCard(player, card, { deferBotAdvance = false } = {}) {
    if (player === 0) {
      if (this.actionBusy) return;
      this.actionBusy = true;
      this.hideCoach();
    }
    const tok = this.runToken;

    let resp;
    try {
      resp = await this.engine.call({
        op: 'applyPlay',
        state: this.state,
        player,
        card,
      });
    } catch (err) {
      if (tok === this.runToken) {
        if (player === 0) this.actionBusy = false;
        this.showBanner(err.message || t(this.prefs.lang, 'bannerPlayError'), 'crimson', 2200);
      }
      return;
    }
    if (player === 0 && tok === this.runToken) this.actionBusy = false;
    if (tok !== this.runToken) return;

    const nextState = resp.state;
    const ev = nextState.lastEvent;
    const L = this.prefs.lang;

    if (ev?.wasRuff) {
      sound.trumpThud();
      this.triggerScreenShake('sm');
      const [gx, gy] = SEAT_GL_COORDS[player] || [0.5, 0.5];
      this.tableGL.triggerEffect('mighty', gx, gy);
      this.spawnImpactPopup(t(L, 'impactRuff'), 'gold', 50, 42);
    } else {
      sound.cardSnap();
    }

    if (ev?.trickCompleted) {
      const completed = nextState.completedTricks[nextState.completedTricks.length - 1];
      // Freeze displayed trick counts, books, gauge, and Trick N label until winner highlight & sweep finish!
      this.freezeDisplayState = {
        ...this.state,
        hands: nextState.hands,
        turnUpVisible: nextState.turnUpVisible,
      };
      this.trickFreeze = completed;
      if (nextState.phase === 'round_end') {
        this.roundCommitted = false;
      }
      this.ingestResponse(resp);
      this.render();

      const pace = PACE_MS[this.prefs.speed] || PACE_MS.normal;
      await this.sleep(pace.trickPause);
      if (tok !== this.runToken) return;

      // Sweep cards toward the trick winner before awarding the book & incrementing counts
      const slotsEl = document.getElementById('trick-slots');
      if (slotsEl) slotsEl.className = `trick-slots is-sweeping sweep-to-${completed.winner}`;
      await this.sleep(240);
      if (tok !== this.runToken) return;

      this.trickFreeze = null;
      this.freezeDisplayState = null;
      if (slotsEl) slotsEl.className = 'trick-slots';

      const winTeam = completed.winner % 2;
      const teamTricks = this.state.tricksWonByTeam[winTeam];
      const overBook = teamTricks > 6;
      sound.scoreCombo(overBook ? 3 : 1);
      const [wx, wy] = SEAT_GL_COORDS[completed.winner] || [0.5, 0.5];
      this.tableGL.triggerEffect(overBook ? 'friend_reveal' : 'trick_win', wx, wy);
      this.pulseScoreTile(winTeam === 0 ? 'tile-us' : 'tile-them');

      if (overBook) {
        this.spawnImpactPopup(
          t(L, 'impactOverBook', { pts: teamTricks - 6 }),
          winTeam === 0 ? 'jade' : 'crimson',
          50,
          44
        );
      }

      this.render();

      if (this.state.phase === 'round_end') {
        this.handleRoundEnd();
        return;
      }
      if (!deferBotAdvance) {
        this.advanceBotsIfNeeded();
      }
      return;
    }

    this.ingestResponse(resp);
    this.render();
    if (!deferBotAdvance) {
      this.advanceBotsIfNeeded();
    }
  }

  // ==================== AUTOMATED BOT LOOP ====================
  async advanceBotsIfNeeded() {
    if (this.botBusy || !this.state || this.trickFreeze || this.isAnyPageViewOpen()) return;
    if (this.state.phase !== 'playing' || this.state.currentPlayer === 0) return;

    this.botBusy = true;
    const tok = this.runToken;
    const pace = PACE_MS[this.prefs.speed] || PACE_MS.normal;

    try {
      while (
        tok === this.runToken &&
        this.state &&
        this.state.phase === 'playing' &&
        this.state.currentPlayer !== 0 &&
        !this.trickFreeze &&
        !this.isAnyPageViewOpen()
      ) {
        const p = this.state.currentPlayer;
        this.render();

        const seatLevel =
          p === 2 && this.prefs.difficulty === 'adaptive'
            ? Math.max(55, this.getEffectiveAiLevel())
            : this.getEffectiveAiLevel();
        const [decResp] = await Promise.all([
          this.engine.call({
            op: 'computeDecision',
            state: this.state,
            player: p,
            difficulty: this.prefs.difficulty,
            aiLevel: seatLevel,
          }),
          this.sleep(pace.play),
        ]);
        if (tok !== this.runToken) return;

        await this.executePlayCard(p, decResp.decision.card, { deferBotAdvance: true });
        if (tok !== this.runToken) return;
      }
    } catch (err) {
      if (tok === this.runToken) {
        this.showBanner(t(this.prefs.lang, 'bannerEngineError', { msg: err.message }), 'crimson', 3200);
      }
    } finally {
      if (tok === this.runToken) {
        this.botBusy = false;
        this.render();
      }
    }
  }

  // ==================== AI COACH ====================
  renderCoachDecision(dec, { silent = false } = {}) {
    const L = this.prefs.lang;
    this.coachHighlightCard = dec.card;
    this.renderPlayerHand();

    document.getElementById('coach-title').textContent = t(L, 'coachTitle');
    document.getElementById('coach-body').textContent = t(L, dec.reasonKey, dec.reasonParams || {});
    const wrEl = document.getElementById('coach-winrate');
    if (dec.winRatePct >= 0) {
      wrEl.textContent = t(L, 'coachWinChance', { pct: dec.winRatePct });
      wrEl.classList.remove('hidden');
    } else {
      wrEl.classList.add('hidden');
    }
    document.getElementById('coach-popover').classList.remove('hidden');
    this.syncCoachButtonState();
    if (!silent) sound.bidClick();
  }

  async requestCoachHint({ silent = false, turnKey = null } = {}) {
    if (!this.isCoachTurnReady()) return;
    const sig = this.getCoachStateSignature();
    const key = turnKey || this.getCoachTurnKey();
    if (!sig || !key) return;

    if (this.coachCacheSig === sig && this.coachCacheDecision) {
      this.coachTurnKey = key;
      this.renderCoachDecision(this.coachCacheDecision, { silent });
      return;
    }

    const tok = this.runToken;
    const reqId = ++this.coachRequestId;
    this.coachPending = true;
    this.coachTurnKey = key;
    this.syncCoachButtonState();

    try {
      const resp = await this.engine.call({
        op: 'computeDecision',
        state: this.state,
        player: 0,
        difficulty: 'master',
        seed: this.hashCoachSeed(sig),
      });
      if (
        reqId !== this.coachRequestId ||
        tok !== this.runToken ||
        !(this.coachRevealed || this.prefs.autoCoach || this.tutorialMode) ||
        this.getCoachTurnKey() !== key
      ) return;
      const dec = resp.decision;
      this.coachCacheSig = sig;
      this.coachCacheDecision = dec;
      this.renderCoachDecision(dec, { silent });
    } catch (err) {
      if (reqId === this.coachRequestId && tok === this.runToken) {
        this.coachRevealed = false;
        this.showBanner(t(this.prefs.lang, 'bannerEngineError', { msg: err.message }), 'crimson', 2400);
      }
    } finally {
      if (reqId === this.coachRequestId) {
        this.coachPending = false;
        this.syncCoachButtonState();
      }
    }
  }

  // ==================== ADAPTIVE AI SCALING ====================
  getEffectiveAiLevel() {
    switch (this.prefs.difficulty) {
      case 'casual': return 15;
      case 'club':   return 55;
      case 'master': return 85;
      default:       return Math.max(0, Math.min(100, Number(this.prefs.aiLevel ?? 50)));
    }
  }

  getAiTier(level) {
    if (level < 20) return { key: 'tierBronze', cls: 'tier-bronze', rank: 0 };
    if (level < 40) return { key: 'tierSilver', cls: 'tier-silver', rank: 1 };
    if (level < 55) return { key: 'tierGold', cls: 'tier-gold', rank: 2 };
    if (level < 70) return { key: 'tierPlatinum', cls: 'tier-platinum', rank: 3 };
    if (level < 85) return { key: 'tierDiamond', cls: 'tier-diamond', rank: 4 };
    return { key: 'tierMaster', cls: 'tier-master', rank: 5 };
  }

  freshRubberStats() {
    return {
      handsPlayed: 0,
      handsWon: 0,
      tricksUs: 0,
      tricksThem: 0,
      ptsUs: 0,
      ptsThem: 0,
      youTricks: 0,
      minaTricks: 0,
      bestHandUs: 0,
      gamesUs: 0,
      gamesThem: 0,
    };
  }

  buildScoreLegendHtml(L, goal) {
    const g = goal || 5;
    return `<span class="lg-plain">${t(L, 'scoreLegendPlain', { goal: g })}</span>`;
  }

  // ==================== ROUND END SUMMARY ====================
  commitRoundEnd() {
    const res = this.state?.result;
    if (!res || this.roundCommitted) return;
    this.roundCommitted = true;
    this.lastAiAdaptation = null;
    this.lastRubberSummary = null;
    if (!this.tutorialMode) {
      const rs = { ...this.freshRubberStats(), ...(this.prefs.rubberStats || {}) };
      rs.handsPlayed++;
      if (res.winningTeam === 0) rs.handsWon++;
      rs.tricksUs += res.teamTricks[0];
      rs.tricksThem += res.teamTricks[1];
      rs.ptsUs += res.totalDelta[0];
      rs.ptsThem += res.totalDelta[1];
      rs.youTricks += res.seatTricks[0] || 0;
      rs.minaTricks += res.seatTricks[2] || 0;
      if (res.teamTricks[0] > rs.bestHandUs) rs.bestHandUs = res.teamTricks[0];
      if (res.gameWonBy === 0) rs.gamesUs++;
      else if (res.gameWonBy === 1) rs.gamesThem++;

      if (res.rubberWonBy >= 0) {
        this.lastRubberSummary = {
          winner: res.rubberWonBy,
          handsPlayed: rs.handsPlayed,
          handsWon: rs.handsWon,
          tricksUs: rs.tricksUs,
          tricksThem: rs.tricksThem,
          ptsUs: rs.ptsUs,
          ptsThem: rs.ptsThem,
          youTricks: rs.youTricks,
          minaTricks: rs.minaTricks,
          bestHandUs: rs.bestHandUs,
          gamesUs: res.rubberWonBy === 0 ? Math.max(2, rs.gamesUs) : rs.gamesUs,
          gamesThem: res.rubberWonBy === 1 ? Math.max(2, rs.gamesThem) : rs.gamesThem,
          rubbersUs: this.state.match.rubbers[0],
          rubbersThem: this.state.match.rubbers[1],
        };
        this.prefs.rubberStats = this.freshRubberStats();
      } else {
        this.prefs.rubberStats = rs;
      }

      const prevMatchPts = this.prefs.match?.points || [0, 0];
      this.prefs.match = { ...this.state.match };
      this.prefs.roundNumber++;
      this.prefs.dealer = (this.prefs.dealer + 1) % 4;

      // Adapt AI strength per completed Set (not every noisy single round)
      if (res.gameWonBy >= 0) {
        if (this.prefs.difficulty === 'adaptive') {
          const prev = this.getEffectiveAiLevel();
          const setWinner = res.gameWonBy;
          const usWonSet = setWinner === 0;
          const goal = this.state.match.gameGoal || 5;
          const loserIdx = 1 - setWinner;
          const loserPts = (prevMatchPts[loserIdx] || 0) + (res.totalDelta[loserIdx] || 0);
          let step = 4;
          if (loserPts <= 0) step = 7;
          else if (loserPts <= Math.floor(goal / 2)) step = 5;
          const rawDelta = usWonSet ? step : -step;
          const next = Math.max(0, Math.min(100, prev + rawDelta));
          this.prefs.aiLevel = next;
          this.lastAiAdaptation = {
            adaptive: true,
            prev,
            next,
            delta: next - prev,
            usWon: usWonSet,
            prevTier: this.getAiTier(prev),
            nextTier: this.getAiTier(next),
          };
        } else {
          const lvl = this.getEffectiveAiLevel();
          this.lastAiAdaptation = {
            adaptive: false,
            prev: lvl,
            next: lvl,
            delta: 0,
            usWon: res.gameWonBy === 0,
            prevTier: this.getAiTier(lvl),
            nextTier: this.getAiTier(lvl),
          };
        }
      }
      this.savePrefs();
    }
    this.saveSession();
  }

  handleRoundEnd() {
    const res = this.state?.result;
    if (!res) return;
    this.commitRoundEnd();

    if (res.winningTeam === 0) {
      sound.roundWin();
      this.tableGL.setMood('victory');
      this.tableGL.triggerEffect('victory', 0.5, 0.45);
    } else {
      sound.roundLose();
      this.tableGL.setMood('bidding');
    }

    this.renderHud();
    if (this.lastAiAdaptation?.adaptive && this.lastAiAdaptation.delta !== 0) {
      const box = document.getElementById('ai-meter-box');
      if (box) {
        box.classList.remove('meter-pulse');
        void box.offsetWidth;
        box.classList.add('meter-pulse');
      }
    }
    this.renderResultModal();
    this.openModal('result-modal');
  }

  renderResultModal() {
    const res = this.state?.result;
    if (!res) return;
    const L = this.prefs.lang;
    const card = document.getElementById('result-card');
    const m = this.state.match;

    let specialBanner = '';
    if (res.gameWonBy === 0) {
      specialBanner = `<div class="mult-tag">${t(L, 'resultGameBannerUs', { usG: m.games[0], themG: m.games[1] })}</div>`;
    } else if (res.gameWonBy === 1) {
      specialBanner = `<div class="mult-tag tag-danger">${t(L, 'resultGameBannerThem', { usG: m.games[0], themG: m.games[1] })}</div>`;
    }

    const honorsLine = res.honorsEnabled
      ? `<div class="result-breakdown">${t(L, 'resultHonorsLine', {
          trump: this.state.trumpSuit,
          usH: res.honorsCount[0],
          usHPts: res.honorPoints[0],
          themH: res.honorsCount[1],
          themHPts: res.honorPoints[1],
        })}</div>`
      : '';

    const fmtHandMath = (teamIdx) => {
      const tr = res.teamTricks[teamIdx];
      const delta = res.totalDelta[teamIdx];
      if (tr > 6) {
        return t(L, 'resultTricksOverBook', { tr, pts: delta });
      }
      if (delta > 0) {
        return t(L, 'resultTricksHonorsOnly', { pts: delta });
      }
      return t(L, 'resultTricksUnderBook');
    };

    const rowsHtml = [0, 2, 1, 3]
      .map((p) => {
        const teamName = p % 2 === 0 ? t(L, 'teamUsShort') : t(L, 'teamThemShort');
        return `
          <tr>
            <td><strong>${SEAT_NAMES[L][p]}</strong> <small class="seat-dir-dim">(${SEAT_DIRS[L][p]})</small></td>
            <td>${teamName}</td>
            <td class="num"><strong>${res.seatTricks[p]}</strong></td>
          </tr>
        `;
      })
      .join('');

    const usRoadRings = buildSetRingsPairHtml(m.games[0], m.points[0], m.gameGoal, 'us', 24);
    const themRoadRings = buildSetRingsPairHtml(m.games[1], m.points[1], m.gameGoal, 'them', 24);
    const roadNote = this.getMatchGoalNote(m, L);

    if (res.rubberWonBy >= 0) {
      const rub = this.lastRubberSummary || {
        winner: res.rubberWonBy,
        handsPlayed: 1,
        handsWon: res.winningTeam === 0 ? 1 : 0,
        tricksUs: res.teamTricks[0],
        tricksThem: res.teamTricks[1],
        ptsUs: res.totalDelta[0],
        ptsThem: res.totalDelta[1],
        youTricks: res.seatTricks[0] || 0,
        minaTricks: res.seatTricks[2] || 0,
        bestHandUs: res.teamTricks[0],
        gamesUs: res.rubberWonBy === 0 ? 2 : 0,
        gamesThem: res.rubberWonBy === 1 ? 2 : 0,
        rubbersUs: m.rubbers[0],
        rubbersThem: m.rubbers[1],
      };
      const usWonRub = rub.winner === 0;
      const isSweep = (usWonRub && rub.gamesThem === 0) || (!usWonRub && rub.gamesUs === 0);
      const winPct = rub.handsPlayed > 0 ? Math.round((rub.handsWon * 100) / rub.handsPlayed) : 0;
      const decidingPts = res.totalDelta[res.winningTeam];
      const winnerRingsHtml = buildSetRingsPairHtml(2, 0, m.gameGoal, usWonRub ? 'us' : 'them', 24);

      card.innerHTML = `
        <div class="rubber-splash-hero ${usWonRub ? 'is-won' : 'is-lost'}">
          <div class="rubber-trophy-wrap">${pixelTrophySvg(34)}</div>
          <h2>${usWonRub ? t(L, 'rubberSplashWinTitle') : t(L, 'rubberSplashLoseTitle')}</h2>
          <div class="rubber-stars-row">${winnerRingsHtml}</div>
          ${isSweep ? `<div class="mult-tag">${t(L, 'rubberSweepTag')}</div>` : ''}
          <div class="rubber-final-score">${t(L, 'rubberFinalScore', { usG: rub.gamesUs, themG: rub.gamesThem })}</div>
          <span class="rubber-career-pill">${t(L, 'rubberCareerLine', { usR: rub.rubbersUs, themR: rub.rubbersThem })}</span>
        </div>

        <div class="rubber-stats-grid">
          <div class="rubber-stat-tile">
            <span class="rs-lbl">${t(L, 'rubberStatHands')}</span>
            <strong class="rs-val">${rub.handsWon} / ${rub.handsPlayed}</strong>
            <small class="rs-sub">${winPct}%</small>
          </div>
          <div class="rubber-stat-tile">
            <span class="rs-lbl">${t(L, 'rubberStatTricks')}</span>
            <strong class="rs-val">${rub.tricksUs} – ${rub.tricksThem}</strong>
            <small class="rs-sub">${t(L, 'rubberPartnerSplit', { you: rub.youTricks, mina: rub.minaTricks })}</small>
          </div>
          <div class="rubber-stat-tile">
            <span class="rs-lbl">${t(L, 'rubberStatPoints')}</span>
            <strong class="rs-val">${rub.ptsUs} – ${rub.ptsThem}</strong>
            <small class="rs-sub">${t(L, 'matchRoadCompact', { goal: m.gameGoal })}</small>
          </div>
          <div class="rubber-stat-tile">
            <span class="rs-lbl">${t(L, 'rubberStatBestHand')}</span>
            <strong class="rs-val">${t(L, 'resultTricksCount', { n: rub.bestHandUs })}</strong>
            <small class="rs-sub">${t(L, 'teamUsShort')}</small>
          </div>
        </div>

        <div class="rubber-deciding-note">${t(L, 'rubberFinalHandNote', { usT: res.teamTricks[0], themT: res.teamTricks[1], pts: decidingPts })}</div>
        ${honorsLine}
        ${this.buildAiAdaptCardHtml(L)}

        <div class="panel-actions result-actions">
          <button type="button" id="btn-next-round" class="btn btn-gold">${t(L, 'btnNewRubber')}</button>
          <button type="button" id="btn-res-guide" class="btn btn-secondary">${t(L, 'btnGuide')}</button>
        </div>
      `;
    } else {
      const heroWon = res.gameWonBy >= 0 ? res.gameWonBy === 0 : res.winningTeam === 0;
      const heroTitle =
        res.gameWonBy === 0
          ? t(L, 'resultSetWonUs')
          : res.gameWonBy === 1
            ? t(L, 'resultSetWonThem')
            : res.winningTeam === 0
              ? t(L, 'resultUsWon')
              : t(L, 'resultThemWon');
      const nextBtnLabel = this.tutorialMode
        ? t(L, 'btnQuickPlay')
        : res.gameWonBy >= 0
          ? t(L, 'btnNextSet')
          : t(L, 'btnNextRound');

      card.innerHTML = `
        <div class="result-hero ${heroWon ? 'won' : 'lost'}">
          <h2>${heroTitle}</h2>
          ${specialBanner ? `<div class="result-tags">${specialBanner}</div>` : ''}
          <div class="result-score-grid">
            <div class="result-score-tile is-us ${res.winningTeam === 0 ? 'is-winner' : ''}">
              <span class="rst-label">${t(L, 'teamUsShort')}</span>
              <strong class="rst-num">${t(L, 'resultTricksCount', { n: res.teamTricks[0] })}</strong>
              <span class="rst-sub">${fmtHandMath(0)}</span>
            </div>
            <div class="result-score-tile is-them ${res.winningTeam === 1 ? 'is-winner' : ''}">
              <span class="rst-label">${t(L, 'teamThemShort')}</span>
              <strong class="rst-num">${t(L, 'resultTricksCount', { n: res.teamTricks[1] })}</strong>
              <span class="rst-sub">${fmtHandMath(1)}</span>
            </div>
          </div>
          <div class="result-road-box">
            <div class="rrb-head">
              <span>${t(L, 'sbMatchLabel')}</span>
              <span class="rrb-rule">${t(L, 'matchSetsShort')} ${pixelTrophySvg(11)}</span>
            </div>
            <div class="rrb-row">
              <strong class="rrb-team is-us">${t(L, 'teamUsShort')}</strong>
              <span class="rrb-rings">${usRoadRings}</span>
              <span class="rrb-stat">${t(L, 'matchPtsRatio', { cur: m.points[0], goal: m.gameGoal })}</span>
              <span class="rrb-div" aria-hidden="true"></span>
              <span class="rrb-stat">${t(L, 'matchGamesRatio', { g: m.games[0] })}</span>
            </div>
            <div class="rrb-row">
              <strong class="rrb-team is-them">${t(L, 'teamThemShort')}</strong>
              <span class="rrb-rings">${themRoadRings}</span>
              <span class="rrb-stat">${t(L, 'matchPtsRatio', { cur: m.points[1], goal: m.gameGoal })}</span>
              <span class="rrb-div" aria-hidden="true"></span>
              <span class="rrb-stat">${t(L, 'matchGamesRatio', { g: m.games[1] })}</span>
            </div>
            <div class="result-road-note">${roadNote}</div>
          </div>
          ${honorsLine}
        </div>

        <table class="result-table">
          <thead>
            <tr>
              <th>${t(L, 'resultColPlayer')}</th>
              <th>${t(L, 'resultColTeam')}</th>
              <th class="num">${t(L, 'resultColTricks')}</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        ${this.buildAiAdaptCardHtml(L)}

        <div class="panel-actions result-actions">
          <button type="button" id="btn-next-round" class="btn btn-gold">${nextBtnLabel}</button>
          <button type="button" id="btn-res-guide" class="btn btn-secondary">${t(L, 'btnGuide')}</button>
        </div>
      `;
    }

    card.querySelector('#btn-next-round').addEventListener('click', () => {
      this.tutorialMode = false;
      this.updateTutorialBanner();
      this.startNewRound();
    });
    card.querySelector('#btn-res-guide').addEventListener('click', () => {
      this.openPageView('guide', 'scoring');
    });

    // Animate AI adaptation bar from previous level to new level
    const fillEl = card.querySelector('#ai-adapt-fill');
    if (fillEl && this.lastAiAdaptation?.adaptive) {
      const targetPct = this.lastAiAdaptation.next;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          fillEl.style.width = `${targetPct}%`;
        });
      });
    }
  }

  buildAiAdaptCardHtml(L) {
    const ad = this.lastAiAdaptation;
    if (!ad) return '';
    if (!ad.adaptive) {
      const tierName = t(L, ad.nextTier.key);
      return `<div class="ai-adapt-card"><p class="ai-adapt-note">${t(L, 'aiAdaptFixedNote', { tier: tierName })}</p></div>`;
    }
    const prevTierName = t(L, ad.prevTier.key);
    const nextTierName = t(L, ad.nextTier.key);
    let pillCls = 'delta-flat';
    let pillText = '0';
    let noteText = ad.usWon ? t(L, 'aiAdaptMax') : t(L, 'aiAdaptMin');
    if (ad.delta > 0) {
      pillCls = 'delta-up';
      pillText = `+${ad.delta} ▲`;
      noteText = t(L, 'aiAdaptUp');
    } else if (ad.delta < 0) {
      pillCls = 'delta-down';
      pillText = `${ad.delta} ▼`;
      noteText = t(L, 'aiAdaptDown');
    }
    let tierBadge = '';
    if (ad.nextTier.rank > ad.prevTier.rank) {
      tierBadge = `<span class="ai-tier-badge">${t(L, 'aiAdaptTierUp', { tier: nextTierName })}</span>`;
    } else if (ad.nextTier.rank < ad.prevTier.rank) {
      tierBadge = `<span class="ai-tier-badge">${t(L, 'aiAdaptTierDown', { tier: nextTierName })}</span>`;
    }
    return `
      <div class="ai-adapt-card" id="ai-adapt-card">
        <div class="ai-adapt-top">
          <span class="ai-adapt-title">${t(L, 'aiAdaptTitle')}</span>
          ${tierBadge}
        </div>
        <div class="ai-adapt-change">
          <span>${t(L, 'aiLevelTag', { tier: prevTierName, lvl: ad.prev })} → ${t(L, 'aiLevelTag', { tier: nextTierName, lvl: ad.next })}</span>
          <span class="ai-adapt-pill ${pillCls}">${pillText}</span>
        </div>
        <div class="ai-adapt-bar">
          <div id="ai-adapt-fill" class="ai-adapt-fill ${ad.nextTier.cls}" style="width:${ad.prev}%"></div>
          <div class="ai-adapt-grid" aria-hidden="true"></div>
        </div>
        <p class="ai-adapt-note">${noteText}</p>
      </div>
    `;
  }

  // ==================== MASTER RENDER PIPELINE ====================
  render() {
    if (!this.state) return;
    this.renderHud();
    this.updateTutorialBanner();
    this.renderSeats();
    this.renderTrickArena();
    this.renderPlayerHand();
    this.renderHintStrip();

    const tracker = document.getElementById('tracker-drawer');
    if (!tracker.classList.contains('hidden')) {
      renderCardTracker(tracker, this.state, this.prefs.lang, this.prefs.fourColor);
    }
    this.maybeAutoCoach();
  }

  buildZigZagBooksHtml(seat, state, lang) {
    const won = state.tricksWonBySeat[seat];
    if (won <= 0) return '';

    // Track exact chronological team trick numbers so the Book-of-6 gap lands accurately
    const teamCounts = [0, 0];
    const seatTricks = [];
    for (const tr of state.completedTricks || []) {
      const tm = tr.winner % 2;
      teamCounts[tm]++;
      if (tr.winner === seat) {
        seatTricks.push({ overBook: teamCounts[tm] > 6 });
      }
    }
    while (seatTricks.length < won) {
      seatTricks.push({ overBook: state.tricksWonByTeam[seat % 2] > 6 });
    }

    const items = [];
    let hadUnderBook = false;
    let gapInserted = false;
    for (let i = 0; i < seatTricks.length; i++) {
      const isOver = seatTricks[i].overBook;
      let afterGap = false;
      if (!isOver) {
        hadUnderBook = true;
      } else if (hadUnderBook && !gapInserted) {
        items.push('<span class="book-gap" aria-hidden="true"></span>');
        gapInserted = true;
        afterGap = true;
      }
      const orient = i % 2 === 0 ? 'book-v' : 'book-h';
      items.push(
        `<span class="trick-book ${orient} ${isOver ? 'is-overbook' : ''} ${afterGap ? 'after-gap' : ''}"><img class="px-img" src="./assets/card-back-px.png" alt="" /></span>`
      );
    }
    return `${items.join('')}<span class="book-count">${won}</span>`;
  }

  buildTrickPipsHtml(usTricks, themTricks) {
    const cells = [];
    for (let i = 0; i < 13; i++) {
      let cls = 'trick-pip';
      if (i === 6) cls += ' is-mid-target';
      if (i < usTricks) {
        cls += ' is-us';
        if (i >= 6) cls += ' is-over';
      } else if (i >= 13 - themTricks) {
        cls += ' is-them';
        if (i <= 6) cls += ' is-over';
      }
      cells.push(`<span class="${cls}"></span>`);
    }
    return cells.join('');
  }

  getMatchLeader(m) {
    if (m.rubbers[0] !== m.rubbers[1]) return m.rubbers[0] > m.rubbers[1] ? 0 : 1;
    if (m.games[0] !== m.games[1]) return m.games[0] > m.games[1] ? 0 : 1;
    if (m.points[0] !== m.points[1]) return m.points[0] > m.points[1] ? 0 : 1;
    return -1;
  }

  getMatchGoalNote(m, L) {
    const need = Math.max(1, (m.gameGoal || 5) - m.points[0]);
    const s = need === 1 ? '' : 's';
    if (m.games[0] >= 1) {
      if (need <= 2) return t(L, 'matchRoadRubberPoint', { need, s });
      return t(L, 'matchRoadOneSetAway', { need });
    }
    if (m.points[0] > 0 || m.points[1] > 0 || m.games[1] > 0) {
      return t(L, 'matchRoadGoalUs', { need, s });
    }
    return t(L, 'matchRoadRule', { goal: m.gameGoal || 5 });
  }

  renderHud() {
    const s = this.getDisplayState();
    const L = this.prefs.lang;

    const meta = `${t(L, 'roundLabel', { n: s.roundNumber })} · ${t(L, 'trickLabel', { n: s.trickNumber })}`;
    document.getElementById('hud-round-meta').textContent = meta;

    const suitName = SUIT_NAMES[L][s.trumpSuit];
    const suitCls = suitColorClass(s.trumpSuit, this.prefs.fourColor);
    const deskPip = `<span class="suit-pip-chip ${suitCls}" aria-hidden="true">${suitPixelSvg(s.trumpSuit, 13)}</span>`;
    const mobPip = `<span class="suit-pip-chip is-compact ${suitCls}" aria-hidden="true">${suitPixelSvg(s.trumpSuit, 9)}</span>`;
    document.getElementById('trump-text').innerHTML = `<span class="c-giruda">${deskPip}<span>${suitName}</span></span>`;
    const mtsTrump = document.getElementById('mts-trump');
    if (mtsTrump) mtsTrump.innerHTML = `${mobPip}<span>${suitName}</span>`;

    // Show mini face-up Turn-Up card in the HUD during Trick 1!
    const miniSlot = document.getElementById('turnup-mini-slot');
    miniSlot.innerHTML = '';
    if (s.turnUpVisible) {
      miniSlot.classList.remove('hidden');
      miniSlot.appendChild(
        createCardElement(s.turnUpCard, {
          trump: s.trumpSuit,
          showBadges: false,
          fourColor: this.prefs.fourColor,
          lang: L,
          size: 'mini',
        })
      );
    } else {
      miniSlot.classList.add('hidden');
    }

    // Unified Scoreboard section labels
    const m = s.match;
    document.getElementById('sb-hand-lbl').textContent = t(L, 'sbHandLabel');
    document.getElementById('sb-hand-sub').textContent = t(L, 'sbHandBook');
    document.getElementById('sb-match-lbl').textContent = t(L, 'sbMatchLabel');
    document.getElementById('sb-match-sub').innerHTML = `${t(L, 'matchSetsShort')} ${pixelTrophySvg(11)}`;

    // 13-Trick Visual Tug-of-War (pure pips + color-coded counts)
    const usTricks = s.tricksWonByTeam[0];
    const themTricks = s.tricksWonByTeam[1];
    document.getElementById('gauge-us-label').textContent = t(L, 'teamUsShort');
    document.getElementById('gauge-them-label').textContent = t(L, 'teamThemShort');
    document.getElementById('gauge-us-val').textContent = String(usTricks);
    document.getElementById('gauge-them-val').textContent = String(themTricks);
    const usOverEl = document.getElementById('gauge-us-over');
    if (usOverEl) {
      usOverEl.textContent = usTricks >= 7 ? `+${usTricks - 6}` : '';
      usOverEl.classList.toggle('hidden', usTricks < 7);
    }
    const themOverEl = document.getElementById('gauge-them-over');
    if (themOverEl) {
      themOverEl.textContent = themTricks >= 7 ? `+${themTricks - 6}` : '';
      themOverEl.classList.toggle('hidden', themTricks < 7);
    }
    const pipsHtml = this.buildTrickPipsHtml(usTricks, themTricks);
    const desktopPips = document.getElementById('gauge-pips');
    if (desktopPips) desktopPips.innerHTML = pipsHtml;
    document.getElementById('tile-us').classList.toggle('is-blazing', usTricks >= 7);

    // Visual Match Progress (5-slice Filling Circle Set Stars -> 2 Sets = Match Win)
    const matchLeader = this.getMatchLeader(m);
    const matchBox = document.getElementById('match-box');
    if (matchBox) matchBox.title = this.getMatchGoalNote(m, L);
    document.getElementById('m-us-name').textContent = t(L, 'teamUsShort');
    document.getElementById('m-them-name').textContent = t(L, 'teamThemShort');
    document.getElementById('m-row-us')?.classList.toggle('is-leader-us', matchLeader === 0);
    document.getElementById('m-row-them')?.classList.toggle('is-leader-them', matchLeader === 1);
    const goal = m.gameGoal || 5;
    const usRingsDesktop = buildSetRingsPairHtml(m.games[0], m.points[0], goal, 'us', 22);
    const themRingsDesktop = buildSetRingsPairHtml(m.games[1], m.points[1], goal, 'them', 22);
    const usRingsEl = document.getElementById('m-us-rings');
    if (usRingsEl) usRingsEl.innerHTML = usRingsDesktop;
    const themRingsEl = document.getElementById('m-them-rings');
    if (themRingsEl) themRingsEl.innerHTML = themRingsDesktop;
    const usPtsEl = document.getElementById('m-us-pts');
    if (usPtsEl) usPtsEl.textContent = `${m.points[0]}/${goal}`;
    const themPtsEl = document.getElementById('m-them-pts');
    if (themPtsEl) themPtsEl.textContent = `${m.points[1]}/${goal}`;
    const usRub = document.getElementById('m-us-rubbers');
    if (usRub) {
      usRub.innerHTML = m.rubbers[0] > 0 ? `${pixelTrophySvg(11)}${m.rubbers[0]}` : '';
      usRub.classList.toggle('hidden', m.rubbers[0] <= 0);
    }
    const themRub = document.getElementById('m-them-rubbers');
    if (themRub) {
      themRub.innerHTML = m.rubbers[1] > 0 ? `${pixelTrophySvg(11)}${m.rubbers[1]}` : '';
      themRub.classList.toggle('hidden', m.rubbers[1] <= 0);
    }

    // Compact Visual Mobile/Tablet Team Bar (Filling-Circle Set Stars + 13-Trick Bar)
    const mtsUs = document.getElementById('mts-us');
    const mtsThem = document.getElementById('mts-them');
    const mtsPips = document.getElementById('m-trick-pips');
    if (mtsUs && mtsThem && mtsPips) {
      const usOver = usTricks >= 7 ? `<span class="mts-over">+${usTricks - 6}</span>` : '';
      const themOver = themTricks >= 7 ? `<span class="mts-over">+${themTricks - 6}</span>` : '';
      mtsUs.innerHTML = `${t(L, 'teamUsShort')} ${usTricks}${usOver}`;
      mtsThem.innerHTML = `${themOver}${themTricks} ${t(L, 'teamThemShort')}`;
      mtsPips.innerHTML = pipsHtml;
      const mtsUsRings = document.getElementById('mts-us-rings');
      const mtsThemRings = document.getElementById('mts-them-rings');
      if (mtsUsRings) mtsUsRings.innerHTML = buildSetRingsPairHtml(m.games[0], m.points[0], goal, 'us', 20);
      if (mtsThemRings) mtsThemRings.innerHTML = buildSetRingsPairHtml(m.games[1], m.points[1], goal, 'them', 20);
    }
    const legendHtml = this.buildScoreLegendHtml(L, m.gameGoal);
    const sbLegend = document.getElementById('sb-legend');
    if (sbLegend) sbLegend.innerHTML = legendHtml;
    const mtsLegend = document.getElementById('mts-legend');
    if (mtsLegend) mtsLegend.innerHTML = legendHtml;

    // Live AI Intelligence Meter
    const lvl = this.getEffectiveAiLevel();
    const tier = this.getAiTier(lvl);
    const meterBox = document.getElementById('ai-meter-box');
    if (meterBox) {
      meterBox.className = `ai-meter-box ${tier.cls}`;
      document.getElementById('ai-meter-mode').textContent =
        this.prefs.difficulty === 'adaptive' ? t(L, 'aiModeAdaptive') : t(L, 'aiModeLocked');
      const lvlText = t(L, 'aiLevelTag', {
        tier: t(L, tier.key),
        lvl,
      });
      document.getElementById('ai-meter-lvl').textContent = lvlText;
      const deltaEl = document.getElementById('ai-meter-delta');
      let deltaHtml = '';
      if (this.lastAiAdaptation?.adaptive && this.lastAiAdaptation.delta !== 0) {
        const d = this.lastAiAdaptation.delta;
        const dTxt = d > 0 ? `+${d}▲` : `${d}▼`;
        const dCls = d > 0 ? 'delta-up' : 'delta-down';
        deltaEl.textContent = dTxt;
        deltaEl.className = `ai-meter-delta ${dCls}`;
        deltaHtml = `<span class="ai-meter-delta ${dCls}">${dTxt}</span>`;
      } else {
        deltaEl.className = 'ai-meter-delta hidden';
      }
      const mtsAi = document.getElementById('mts-ai');
      if (mtsAi) {
        mtsAi.className = `mts-ai ${tier.cls}`;
        mtsAi.innerHTML = `${lvlText}${deltaHtml}`;
      }
      const lit = Math.max(1, Math.round(lvl / 10));
      const segsEl = document.getElementById('ai-meter-segments');
      if (segsEl) {
        segsEl.innerHTML = Array.from({ length: 10 }, (_, idx) => `<span class="ai-seg ${idx < lit ? 'is-on' : ''}"></span>`).join('');
      }
    }
  }

  updateTutorialBanner() {
    const el = document.getElementById('tutorial-banner');
    const s = this.getDisplayState();
    if (!this.tutorialMode || !s) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    const L = this.prefs.lang;
    let key = 'tutStep3';
    if (s.phase === 'round_end') key = 'tutStepComplete';
    else if (s.trickNumber <= 2) key = 'tutStep1';
    else if (s.trickNumber <= 6) key = 'tutStep2';
    document.getElementById('tut-message').textContent = t(L, key);
  }

  buildSeatDotsHtml(count, isUs) {
    if (count <= 0) return '';
    const dotCls = isUs ? 'dot-us' : 'dot-them';
    const shown = Math.min(count, 6);
    const dots = Array.from({ length: shown }, () => `<span class="seat-dot ${dotCls}"></span>`).join('');
    const extra = count > 6 ? `<span class="seat-dot-more">+${count - 6}</span>` : '';
    return `<span class="seat-trick-dots" aria-label="${count}">${dots}${extra}</span>`;
  }

  renderSeats() {
    const s = this.getDisplayState();
    const L = this.prefs.lang;

    for (const p of [1, 2, 3]) {
      const seatEl = document.getElementById(`seat-${p}`);
      const isActive = s.currentPlayer === p && !this.trickFreeze;
      seatEl.classList.toggle('is-active', isActive);

      const isPartner = p === 2;
      const roleBadge = isPartner
        ? `<span class="role-badge role-partner">${t(L, 'rolePartner')}</span>`
        : '';
      const dealerBadge =
        s.dealer === p ? `<span class="role-badge role-dealer">${t(L, 'roleDealer')}</span>` : '';
      let turnUpTag = '';
      if (s.turnUpVisible && s.dealer === p && s.turnUpCard >= 0) {
        const tuSuit = cardSuit(s.turnUpCard);
        const tuRank = cardRank(s.turnUpCard);
        const tuCls = suitColorClass(tuSuit, this.prefs.fourColor);
        turnUpTag = `<span class="turnup-chip ${tuCls}" aria-label="${formatCardText(s.turnUpCard)}" title="${formatCardText(s.turnUpCard)}"><span class="chip-suit" aria-hidden="true">${suitPixelSvg(tuSuit, 10)}</span><span class="chip-rank">${RANK_LABELS[tuRank]}</span></span>`;
      }

      const handLen = (s.hands[p] || []).length;
      const backsHtml = Array.from({ length: Math.min(handLen, 13) })
        .map(() => `<span class="mini-back"><img class="px-img" src="./assets/card-back-px.png" alt="" /></span>`)
        .join('');

      const won = s.tricksWonBySeat[p];
      const tip = won === 1 ? t(L, 'tricksWonTooltipOne') : t(L, 'tricksWonTooltip', { n: won });
      const booksInner = this.buildZigZagBooksHtml(p, s, L);
      const booksHtml = won > 0
        ? `<div class="trick-book-stack" title="${tip}">${booksInner}</div>`
        : '';
      const dotsHtml = this.buildSeatDotsHtml(won, isPartner);
      const statsInner = `${dotsHtml}${turnUpTag}`;

      let core = seatEl.querySelector(':scope > .seat-core');
      if (!core) {
        core = document.createElement('div');
        core.className = 'seat-core';
        seatEl.prepend(core);
      }
      core.innerHTML = `
        <div class="seat-card">
          <div class="seat-avatar-wrap" role="button" tabindex="0" aria-label="${SEAT_NAMES[L][p]}">
            <img class="px-img" src="${SEAT_AVATARS[p]}" alt="${SEAT_NAMES[L][p]}" />
          </div>
          <div class="seat-info">
            <div class="seat-name-row">
              <span class="seat-name">${SEAT_NAMES[L][p]}</span>
              ${roleBadge}
              ${dealerBadge}
            </div>
            ${statsInner ? `<div class="seat-stats">${statsInner}</div>` : ''}
          </div>
        </div>
        <div class="seat-hand-backs">${backsHtml}</div>
        ${booksHtml}
      `;
    }

    // Seat 0 (South / You)
    const p0Meta = document.getElementById('seat-0-meta');
    p0Meta.classList.toggle('is-active', s.currentPlayer === 0 && !this.trickFreeze);
    document.getElementById('seat-0-name').textContent = SEAT_NAMES[L][0];
    document.getElementById('seat-0-dir').classList.add('hidden');
    const d0 = document.getElementById('seat-0-dealer');
    d0.textContent = t(L, 'roleDealer');
    d0.classList.toggle('hidden', s.dealer !== 0);
    const won0 = s.tricksWonBySeat[0];
    const t0El = document.getElementById('seat-0-tricks');
    if (t0El) {
      t0El.innerHTML = this.buildSeatDotsHtml(won0, true);
      t0El.classList.toggle('hidden', won0 <= 0);
      t0El.parentElement?.classList.toggle('hidden', won0 <= 0);
    }
    const books0El = document.getElementById('seat-0-books');
    if (won0 > 0) {
      books0El.innerHTML = this.buildZigZagBooksHtml(0, s, L);
      books0El.title = won0 === 1 ? t(L, 'tricksWonTooltipOne') : t(L, 'tricksWonTooltip', { n: won0 });
      books0El.classList.remove('hidden');
    } else {
      books0El.innerHTML = '';
      books0El.classList.add('hidden');
    }
  }

  renderTrickArena() {
    const s = this.state;
    const L = this.prefs.lang;
    const slots = document.getElementById('trick-slots');
    const activePlays = this.trickFreeze ? this.trickFreeze.plays : s.currentTrick || [];
    const nextRendered = new Map();

    for (let p = 0; p < 4; p++) {
      const slot = slots.querySelector(`.slot-${p}`);
      slot.innerHTML = '';
      slot.classList.remove('is-winning', 'is-staged');
    }

    if (activePlays.length > 0) {
      const leadSuit = this.trickFreeze ? this.trickFreeze.leadSuit : s.trickLeadSuit;
      const winSeat = this.trickFreeze
        ? this.trickFreeze.winner
        : this.computePartialWinnerSeat(activePlays, s.trumpSuit, leadSuit);

      for (const pl of activePlays) {
        const slot = slots.querySelector(`.slot-${pl.player}`);
        const cardEl = createCardElement(pl.card, {
          trump: s.trumpSuit,
          showBadges: this.prefs.showBadges,
          fourColor: this.prefs.fourColor,
          lang: L,
          size: 'trick',
        });
        if (this.renderedTrickCards.get(pl.player) !== pl.card) {
          cardEl.classList.add('card-just-played');
        }
        nextRendered.set(pl.player, pl.card);
        slot.appendChild(cardEl);
        const tag = document.createElement('span');
        tag.className = 'trick-seat-tag';
        tag.textContent = SEAT_NAMES[L][pl.player];
        slot.appendChild(tag);
        if (pl.player === winSeat) {
          slot.classList.add('is-winning');
        }
      }
    }
    this.renderedTrickCards = nextRendered;

    // Position-as-state: staged card sits right in front of your deck in slot-0
    const staged = this.getStagedCard();
    if (staged !== null && !nextRendered.has(0)) {
      const slot0 = slots.querySelector('.slot-0');
      slot0.classList.add('is-staged');
      const stagedEl = createCardElement(staged, {
        trump: s.trumpSuit,
        turnUpCard: s.turnUpCard,
        turnUpVisible: s.turnUpVisible && s.dealer === 0,
        showBadges: this.prefs.showBadges,
        fourColor: this.prefs.fourColor,
        lang: L,
        size: 'trick',
      });
      stagedEl.classList.add('card-staged');
      if (this.renderedStagedCard !== staged) {
        stagedEl.classList.add('card-just-staged');
      }
      stagedEl.setAttribute('role', 'button');
      stagedEl.setAttribute('tabindex', '0');
      stagedEl.setAttribute('aria-label', `${formatCardText(staged)} — ${t(L, 'stageTapToPlay')}`);
      const commit = (e) => {
        e.stopPropagation();
        this.commitStagedCard();
      };
      stagedEl.addEventListener('click', commit);
      stagedEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          commit(e);
        }
      });
      slot0.appendChild(stagedEl);

      const tagBtn = document.createElement('button');
      tagBtn.type = 'button';
      tagBtn.className = 'trick-seat-tag stage-play-tag';
      tagBtn.textContent = t(L, 'stageTapToPlay');
      tagBtn.addEventListener('click', commit);
      slot0.appendChild(tagBtn);
      this.renderedStagedCard = staged;
    } else {
      this.renderedStagedCard = null;
    }
  }

  computePartialWinnerSeat(plays, trump, leadSuit) {
    let best = null;
    for (const pl of plays) {
      if (cardSuit(pl.card) === trump) {
        if (!best || (pl.card % 13) > (best.card % 13)) best = pl;
      }
    }
    if (best) return best.player;
    for (const pl of plays) {
      if (cardSuit(pl.card) === leadSuit) {
        if (!best || (pl.card % 13) > (best.card % 13)) best = pl;
      }
    }
    return best ? best.player : plays[0].player;
  }

  renderPlayerHand() {
    const container = document.getElementById('player-hand');
    container.innerHTML = '';
    const s = this.state;
    const L = this.prefs.lang;
    const hand = s.hands[0] || [];
    const myTurn = s.phase === 'playing' && s.currentPlayer === 0 && !this.botBusy && !this.trickFreeze;
    const staged = this.getStagedCard();

    // Group consecutive same-suit cards into horizontal overlapping clusters
    const clusters = [];
    for (const card of hand) {
      const su = cardSuit(card);
      const prev = clusters[clusters.length - 1];
      if (prev && prev.suit === su) {
        prev.cards.push(card);
      } else {
        clusters.push({ suit: su, isTrump: su === s.trumpSuit, cards: [card] });
      }
    }
    container.dataset.dense = hand.length >= 11 ? '1' : '0';
    container.dataset.clusters = String(clusters.length);

    let idx = 0;
    const mid = (hand.length - 1) / 2;

    for (const cluster of clusters) {
      const groupEl = document.createElement('div');
      groupEl.className = `suit-cluster${cluster.isTrump ? ' cluster-trump' : ''}`;
      groupEl.dataset.suit = String(cluster.suit);
      if (cluster.cards.length >= 10) {
        groupEl.style.setProperty('--m-overlap', '-22px');
      } else if (cluster.cards.length >= 8) {
        groupEl.style.setProperty('--m-overlap', '-18px');
      }

      for (const card of cluster.cards) {
        const offset = idx - mid;
        const arcDrop = Math.min(20, offset * offset * 0.52);

        if (myTurn && card === staged) {
          const ghost = document.createElement('button');
          ghost.type = 'button';
          ghost.className = 'playing-card card-size-hand card-staged-ghost';
          ghost.dataset.card = String(card);
          ghost.setAttribute('aria-pressed', 'true');
          ghost.setAttribute('aria-label', formatCardText(card));
          ghost.innerHTML = '<span class="ghost-return-ico" aria-hidden="true">↩</span>';
          ghost.style.zIndex = String(10 + idx);
          ghost.style.setProperty('--card-idx', String(idx));
          ghost.style.setProperty('--fan-rot', `${(offset * 1.45).toFixed(2)}deg`);
          ghost.style.setProperty('--fan-y', `${arcDrop.toFixed(1)}px`);
          ghost.addEventListener('click', (e) => {
            e.stopPropagation();
            sound.bidClick();
            this.setStagedCard(null);
          });
          groupEl.appendChild(ghost);
          idx++;
          continue;
        }

        let legal = true;
        let illegalTooltip = '';
        if (myTurn) {
          legal = this.legal.legalCards.includes(card);
          if (!legal) {
            const code = this.legal.reasons[card];
            illegalTooltip = code ? t(L, `reason_${code}`) : '';
          }
        }

        const el = createCardElement(card, {
          trump: s.trumpSuit,
          turnUpCard: s.turnUpCard,
          turnUpVisible: s.turnUpVisible && s.dealer === 0,
          showBadges: this.prefs.showBadges,
          fourColor: this.prefs.fourColor,
          lang: L,
          size: 'hand',
          isCoach: card === this.coachHighlightCard,
          legal,
          illegalTooltip,
        });

        el.style.zIndex = String(10 + idx);
        el.style.setProperty('--card-idx', String(idx));
        el.style.setProperty('--fan-rot', `${(offset * 1.45).toFixed(2)}deg`);
        el.style.setProperty('--fan-y', `${arcDrop.toFixed(1)}px`);

        el.addEventListener('pointerenter', (e) => {
          if (e.pointerType !== 'touch' && !el.classList.contains('card-illegal')) sound.cardHover();
        });
        el.addEventListener('click', () => this.handleHumanCardClick(card));
        groupEl.appendChild(el);
        idx++;
      }

      container.appendChild(groupEl);
    }
  }

  renderHintStrip() {
    const strip = document.getElementById('hint-strip');
    const textEl = document.getElementById('hint-strip-text');
    const s = this.state;
    const L = this.prefs.lang;

    const staged = this.getStagedCard();
    strip.classList.toggle('is-staged-hint', staged !== null);

    if (!this.prefs.showHints || !s) {
      strip.classList.add('hidden');
      return;
    }
    strip.classList.remove('hidden');

    if (staged !== null) {
      textEl.textContent = t(L, 'hintStaged');
      return;
    }

    let msg = '';

    if (this.trickFreeze) {
      msg = t(L, 'bannerTrickWon', {
        name: SEAT_NAMES[L][this.trickFreeze.winner],
        n: this.trickFreeze.trickNumber,
      });
    } else if (s.currentPlayer > 0 && s.phase === 'playing') {
      msg = t(L, 'hintBotThinking', { name: SEAT_NAMES[L][s.currentPlayer] });
    } else if (s.phase === 'playing' && s.currentPlayer === 0) {
      const isLeader = (s.currentTrick || []).length === 0;
      if (isLeader) {
        msg = t(L, 'hintYourLead', { suit: s.trumpSuit });
      } else {
        const ls = s.trickLeadSuit;
        const hand0 = s.hands[0] || [];
        const hasFollow = hand0.some((c) => cardSuit(c) === ls);
        const canRuff = ls !== s.trumpSuit && hand0.some((c) => cardSuit(c) === s.trumpSuit);
        msg = hasFollow
          ? t(L, 'hintFollowSuit', { suit: ls })
          : canRuff
          ? t(L, 'hintFollowVoid', { suit: ls, trump: s.trumpSuit })
          : t(L, 'hintFollowVoidNoTrump', { suit: ls });
      }
    }

    textEl.textContent = msg;
  }

  sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__whistApp = new WhistApp();
});
