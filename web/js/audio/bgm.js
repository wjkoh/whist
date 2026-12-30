// Whist — Public Domain Parlor BGM Synthesizer (Web Audio API)
// 6 Curated Compositions (100% Public Domain worldwide):
//   1. Erik Satie — Gymnopédie No. 1 (1888)
//   2. Frédéric Chopin — Waltz in A Minor, B. 150 (1847)
//   3. Claude Debussy — Clair de Lune (1890)
//   4. Frédéric Chopin — Nocturne in E-flat Major, Op. 9 No. 2 (1832)
//   5. Johannes Brahms — Waltz in A-flat Major, Op. 39 No. 15 (1865)
//   6. Johann Sebastian Bach — Prelude in C Major, BWV 846 (1722)

import { sound } from './sound.js?v=20261229g';

const NOTE_FREQ = {};
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
for (let oct = 1; oct <= 7; oct++) {
  for (let i = 0; i < 12; i++) {
    const midi = (oct + 1) * 12 + i;
    NOTE_FREQ[`${NOTE_NAMES[i]}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
  }
}
for (let oct = 1; oct <= 7; oct++) {
  NOTE_FREQ[`Db${oct}`] = NOTE_FREQ[`C#${oct}`];
  NOTE_FREQ[`Eb${oct}`] = NOTE_FREQ[`D#${oct}`];
  NOTE_FREQ[`Gb${oct}`] = NOTE_FREQ[`F#${oct}`];
  NOTE_FREQ[`Ab${oct}`] = NOTE_FREQ[`G#${oct}`];
  NOTE_FREQ[`Bb${oct}`] = NOTE_FREQ[`A#${oct}`];
}

// 1. Erik Satie — Gymnopédie No. 1 (1888, Public Domain)
const SATIE_GYMNOPEDIE = {
  id: 'satie-gymnopedie',
  titleEn: 'Gymnopédie No. 1',
  titleKo: '짐노페디 1번',
  composerEn: 'Erik Satie',
  composerKo: '에릭 사티',
  bpm: 74,
  beatsPerBar: 3,
  style: 'waltz',
  bars: [
    { bass: 'G2', chord: ['B3', 'D4', 'F#4'], mel: [] },
    { bass: 'D2', chord: ['A3', 'C#4', 'F#4'], mel: [] },
    { bass: 'G2', chord: ['B3', 'D4', 'F#4'], mel: [] },
    { bass: 'D2', chord: ['A3', 'C#4', 'F#4'], mel: [] },
    { bass: 'G2', chord: ['B3', 'D4', 'F#4'], mel: [[1, 'F#5', 1], [2, 'A5', 1]] },
    { bass: 'D2', chord: ['A3', 'C#4', 'F#4'], mel: [[0, 'G5', 1], [1, 'F#5', 1], [2, 'C#5', 1]] },
    { bass: 'G2', chord: ['B3', 'D4', 'F#4'], mel: [[0, 'B4', 1], [1, 'C#5', 1], [2, 'D5', 1]] },
    { bass: 'D2', chord: ['A3', 'C#4', 'F#4'], mel: [[0, 'A4', 3]] },
    { bass: 'F#2', chord: ['A3', 'C#4', 'F#4'], mel: [[0, 'F#4', 3]] },
    { bass: 'B2', chord: ['D4', 'F#4', 'A4'], mel: [[0, 'F#4', 3]] },
    { bass: 'E2', chord: ['B3', 'D4', 'G4'], mel: [[0, 'F#4', 3]] },
    { bass: 'A2', chord: ['C#4', 'E4', 'G4'], mel: [[0, 'F#4', 3]] },
    { bass: 'D2', chord: ['A3', 'D4', 'F#4'], mel: [[1, 'F#5', 1], [2, 'A5', 1]] },
    { bass: 'G2', chord: ['B3', 'D4', 'F#4'], mel: [[0, 'G5', 1], [1, 'F#5', 1], [2, 'C#5', 1]] },
    { bass: 'A2', chord: ['C#4', 'E4', 'G4'], mel: [[0, 'B4', 1], [1, 'C#5', 1], [2, 'D5', 1]] },
    { bass: 'D2', chord: ['A3', 'D4', 'F#4'], mel: [[0, 'D5', 2.8]] },
  ],
};

// 2. Frédéric Chopin — Waltz in A Minor, B. 150 (1847, Public Domain)
const CHOPIN_WALTZ_AM = {
  id: 'chopin-waltz-am',
  titleEn: 'Waltz in A Minor',
  titleKo: '왈츠 가단조',
  composerEn: 'Frédéric Chopin',
  composerKo: '쇼팽',
  bpm: 94,
  beatsPerBar: 3,
  style: 'waltz',
  bars: [
    { bass: 'A2', chord: ['C4', 'E4'], mel: [[0, 'A4', 1], [1, 'B4', 1], [2, 'C5', 1]] },
    { bass: 'A2', chord: ['C4', 'E4'], mel: [[0, 'E5', 2], [2, 'D5', 1]] },
    { bass: 'D3', chord: ['F4', 'A4'], mel: [[0, 'D5', 1], [1, 'C5', 1], [2, 'B4', 1]] },
    { bass: 'G2', chord: ['B3', 'F4'], mel: [[0, 'B4', 2], [2, 'A4', 1]] },
    { bass: 'C3', chord: ['E4', 'G4'], mel: [[0, 'G4', 1], [1, 'A4', 1], [2, 'B4', 1]] },
    { bass: 'F2', chord: ['A3', 'C4'], mel: [[0, 'C5', 2], [2, 'B4', 1]] },
    { bass: 'E2', chord: ['G#3', 'B3', 'E4'], mel: [[0, 'B4', 1.5], [1.5, 'A4', 0.5], [2, 'G#4', 1]] },
    { bass: 'A2', chord: ['C4', 'E4'], mel: [[0, 'A4', 2.5]] },
    { bass: 'A2', chord: ['C4', 'E4'], mel: [[0, 'E5', 1], [1, 'F5', 1], [2, 'E5', 1]] },
    { bass: 'D3', chord: ['F4', 'A4'], mel: [[0, 'D5', 1.5], [1.5, 'C5', 0.5], [2, 'A4', 1]] },
    { bass: 'G2', chord: ['B3', 'D4'], mel: [[0, 'D5', 1], [1, 'E5', 1], [2, 'D5', 1]] },
    { bass: 'C3', chord: ['E4', 'G4'], mel: [[0, 'C5', 2], [2, 'G4', 1]] },
    { bass: 'F2', chord: ['A3', 'C4'], mel: [[0, 'A4', 1], [1, 'B4', 1], [2, 'C5', 1]] },
    { bass: 'D2', chord: ['F3', 'A3', 'D4'], mel: [[0, 'D5', 2], [2, 'B4', 1]] },
    { bass: 'E2', chord: ['G#3', 'B3', 'D4'], mel: [[0, 'C5', 1], [1, 'B4', 1], [2, 'G#4', 1]] },
    { bass: 'A2', chord: ['C4', 'E4'], mel: [[0, 'A4', 2.8]] },
  ],
};

// 3. Claude Debussy — Clair de Lune (1890, Public Domain), dreamy Db major felt-piano phrasing
const DEBUSSY_CLAIR_DE_LUNE = {
  id: 'debussy-clair-de-lune',
  titleEn: 'Clair de Lune',
  titleKo: '달빛',
  composerEn: 'Claude Debussy',
  composerKo: '드뷔시',
  bpm: 64,
  beatsPerBar: 3,
  style: 'nocturne',
  bars: [
    { bass: 'Db2', chord: ['Ab3', 'Db4'], mel: [[0, 'F5', 1.5], [0, 'Db5', 1.5], [1.5, 'Db5', 1.5], [1.5, 'Bb4', 1.5]] },
    { bass: 'F2', chord: ['Ab3', 'C4'], mel: [[0, 'C5', 1], [0, 'Ab4', 1], [1, 'Db5', 0.5], [1.5, 'C5', 1.5]] },
    { bass: 'Gb2', chord: ['Bb3', 'Db4'], mel: [[0, 'Bb4', 1.5], [0, 'Gb4', 1.5], [1.5, 'C5', 0.75], [2.25, 'Bb4', 0.75]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'Ab4', 2.8], [0, 'F4', 2.8]] },
    { bass: 'Bb2', chord: ['Db4', 'F4'], mel: [[0, 'Gb4', 1.5], [1.5, 'Ab4', 0.75], [2.25, 'Gb4', 0.75]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Db4'], mel: [[0, 'F4', 1.5], [1.5, 'Gb4', 0.75], [2.25, 'F4', 0.75]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4', 'Gb4'], mel: [[0, 'Eb4', 1.5], [1.5, 'F4', 0.75], [2.25, 'Eb4', 0.75]] },
    { bass: 'Db2', chord: ['Ab3', 'Db4', 'F4'], mel: [[0, 'Db4', 2.8]] },
    { bass: 'Db2', chord: ['F3', 'Ab3', 'Db4'], mel: [[0, 'Ab4', 1], [1, 'Db5', 1], [2, 'F5', 1]] },
    { bass: 'Gb2', chord: ['Bb3', 'Db4', 'Gb4'], mel: [[0, 'Ab5', 1.5], [1.5, 'Gb5', 0.75], [2.25, 'F5', 0.75]] },
    { bass: 'F2', chord: ['Ab3', 'C4', 'F4'], mel: [[0, 'Eb5', 1.5], [1.5, 'F5', 0.75], [2.25, 'Eb5', 0.75]] },
    { bass: 'Bb2', chord: ['Db4', 'F4', 'Ab4'], mel: [[0, 'Db5', 2], [2, 'Bb4', 1]] },
    { bass: 'Gb2', chord: ['Bb3', 'Db4', 'F4'], mel: [[0, 'C5', 1], [1, 'Bb4', 1], [2, 'Ab4', 1]] },
    { bass: 'Eb2', chord: ['Gb3', 'Bb3', 'Db4'], mel: [[0, 'Gb4', 1.5], [1.5, 'F4', 1.5]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4', 'Gb4'], mel: [[0, 'Eb4', 1.5], [1.5, 'Ab4', 1.5]] },
    { bass: 'Db2', chord: ['F3', 'Ab3', 'Db4'], mel: [[0, 'Db5', 2.8], [0, 'F4', 2.8]] },
  ],
};

// 4. Frédéric Chopin — Nocturne in E-flat Major, Op. 9 No. 2 (1832, Public Domain)
const CHOPIN_NOCTURNE_EB = {
  id: 'chopin-nocturne-eb',
  titleEn: 'Nocturne Op. 9 No. 2',
  titleKo: '녹턴 Op.9-2',
  composerEn: 'Frédéric Chopin',
  composerKo: '쇼팽',
  bpm: 76,
  beatsPerBar: 3,
  style: 'nocturne',
  bars: [
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'G5', 1.5], [1.5, 'F5', 0.5], [2, 'G5', 0.5], [2.5, 'F5', 0.5]] },
    { bass: 'D2', chord: ['F3', 'B3', 'D4'], mel: [[0, 'Eb5', 1], [1, 'D5', 1], [2, 'Eb5', 1]] },
    { bass: 'C2', chord: ['G3', 'C4', 'Eb4'], mel: [[0, 'C5', 2], [2, 'Bb4', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'G5', 2], [2, 'Eb5', 1]] },
    { bass: 'F2', chord: ['Ab3', 'C4', 'Eb4'], mel: [[0, 'Ab5', 1.5], [1.5, 'G5', 0.5], [2, 'F5', 1]] },
    { bass: 'Bb2', chord: ['Ab3', 'D4', 'F4'], mel: [[0, 'Eb5', 1], [1, 'D5', 1], [2, 'C5', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'Bb4', 2], [2, 'C5', 1]] },
    { bass: 'Bb2', chord: ['F3', 'Bb3', 'D4'], mel: [[0, 'D5', 2], [2, 'Bb4', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'Eb5', 1], [1, 'F5', 1], [2, 'G5', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4', 'Ab4'], mel: [[0, 'Ab5', 2], [2, 'G5', 1]] },
    { bass: 'F2', chord: ['Ab3', 'C4', 'F4'], mel: [[0, 'F5', 1.5], [1.5, 'Eb5', 0.5], [2, 'D5', 1]] },
    { bass: 'G2', chord: ['B3', 'D4', 'G4'], mel: [[0, 'Eb5', 1], [1, 'D5', 1], [2, 'C5', 1]] },
    { bass: 'C3', chord: ['Eb4', 'G4'], mel: [[0, 'C5', 1.5], [1.5, 'Bb4', 0.5], [2, 'Ab4', 1]] },
    { bass: 'F2', chord: ['Ab3', 'C4', 'Eb4'], mel: [[0, 'G4', 1], [1, 'Ab4', 1], [2, 'C5', 1]] },
    { bass: 'Bb2', chord: ['Ab3', 'D4', 'F4'], mel: [[0, 'F5', 1.5], [1.5, 'Eb5', 0.5], [2, 'D5', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'Eb5', 2.8]] },
  ],
};

// 5. Johannes Brahms — Waltz in A-flat Major, Op. 39 No. 15 (1865, Public Domain)
const BRAHMS_WALTZ_AB = {
  id: 'brahms-waltz-ab',
  titleEn: 'Waltz in A-flat Major',
  titleKo: '왈츠 내림가장조',
  composerEn: 'Johannes Brahms',
  composerKo: '브람스',
  bpm: 88,
  beatsPerBar: 3,
  style: 'waltz',
  bars: [
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'C5', 1], [1, 'C5', 0.5], [1.5, 'Ab4', 0.5], [2, 'C5', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'Eb5', 1.5], [1.5, 'C5', 0.5], [2, 'Ab4', 1]] },
    { bass: 'Db3', chord: ['F4', 'Ab4'], mel: [[0, 'Db5', 1], [1, 'Db5', 0.5], [1.5, 'Bb4', 0.5], [2, 'Db5', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'C5', 2.6]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Db4'], mel: [[0, 'Bb4', 1], [1, 'Bb4', 0.5], [1.5, 'G4', 0.5], [2, 'Bb4', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'C5', 1.5], [1.5, 'Ab4', 0.5], [2, 'Eb4', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Db4'], mel: [[0, 'F4', 1], [1, 'G4', 1], [2, 'Bb4', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'Ab4', 2.6]] },
    { bass: 'Db3', chord: ['F4', 'Ab4'], mel: [[0, 'F5', 1.5], [1.5, 'Eb5', 0.5], [2, 'Db5', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'Eb5', 1.5], [1.5, 'Db5', 0.5], [2, 'C5', 1]] },
    { bass: 'Bb2', chord: ['Db4', 'F4'], mel: [[0, 'Db5', 1], [1, 'C5', 1], [2, 'Bb4', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Eb4'], mel: [[0, 'Bb4', 2.5]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'C5', 1], [1, 'Eb5', 1], [2, 'C5', 1]] },
    { bass: 'Db3', chord: ['F4', 'Ab4'], mel: [[0, 'Db5', 1.5], [1.5, 'C5', 0.5], [2, 'Bb4', 1]] },
    { bass: 'Eb2', chord: ['G3', 'Bb3', 'Db4'], mel: [[0, 'C5', 1], [1, 'Bb4', 1], [2, 'G4', 1]] },
    { bass: 'Ab2', chord: ['C4', 'Eb4'], mel: [[0, 'Ab4', 2.8]] },
  ],
};

// 6. Johann Sebastian Bach — Prelude in C Major, BWV 846 (1722, Public Domain)
const BACH_PRELUDE_C = {
  id: 'bach-prelude-c',
  titleEn: 'Prelude in C Major',
  titleKo: '평균율 프렐류드 1번',
  composerEn: 'J. S. Bach',
  composerKo: '바흐',
  bpm: 76,
  beatsPerBar: 4,
  style: 'arpeggio',
  bars: [
    { arp: ['C3', 'E3', 'G3', 'C4', 'E4'] },
    { arp: ['C3', 'D3', 'A3', 'D4', 'F4'] },
    { arp: ['B2', 'D3', 'G3', 'D4', 'F4'] },
    { arp: ['C3', 'E3', 'G3', 'C4', 'E4'] },
    { arp: ['C3', 'E3', 'A3', 'E4', 'A4'] },
    { arp: ['C3', 'D3', 'F#3', 'A3', 'D4'] },
    { arp: ['B2', 'D3', 'G3', 'D4', 'G4'] },
    { arp: ['B2', 'C3', 'E3', 'G3', 'C4'] },
    { arp: ['A2', 'C3', 'E3', 'G3', 'C4'] },
    { arp: ['D2', 'A2', 'D3', 'F#3', 'C4'] },
    { arp: ['G2', 'B2', 'D3', 'G3', 'B3'] },
    { arp: ['G2', 'B2', 'D3', 'F3', 'B3'] },
    { arp: ['F2', 'A2', 'D3', 'F3', 'A3'] },
    { arp: ['F2', 'G2', 'B2', 'D3', 'G3'] },
    { arp: ['E2', 'G2', 'C3', 'E3', 'G3'] },
    { arp: ['C2', 'G2', 'C3', 'E3', 'C4'] },
  ],
};

const PLAYLIST = [
  SATIE_GYMNOPEDIE,
  CHOPIN_WALTZ_AM,
  DEBUSSY_CLAIR_DE_LUNE,
  CHOPIN_NOCTURNE_EB,
  BRAHMS_WALTZ_AB,
  BACH_PRELUDE_C,
];

function buildShuffledOrder(len, avoidFirst = -1) {
  const arr = Array.from({ length: len }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (avoidFirst >= 0 && arr.length > 1 && arr[0] === avoidFirst) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

class ParlorBgm {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.trackBus = null;
    this.filter = null;
    this.delayNode = null;
    this.enabled = true;
    this.started = false;
    this.timer = 0;
    this.order = buildShuffledOrder(PLAYLIST.length);
    this.orderPos = 0;
    this.barIdx = 0;
    this.nextBarTime = 0;
    this.listeners = new Set();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.master || !this.ctx) return;
        const now = this.ctx.currentTime;
        if (document.hidden) {
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setTargetAtTime(0.0001, now, 0.15);
          this.stopScheduler();
        } else if (this.enabled) {
          this.ctx.resume().catch(() => {});
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setTargetAtTime(0.14, now, 0.35);
          this.nextBarTime = now + 0.1;
          this.startScheduler();
        }
      });
    }
  }

  getCurrentTrack() {
    return PLAYLIST[this.order[this.orderPos]] || PLAYLIST[0];
  }

  onTrackChange(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  notifyTrackChange() {
    const track = this.getCurrentTrack();
    for (const cb of this.listeners) {
      try { cb(track); } catch {}
    }
  }

  advanceTrackIndex() {
    const prevIdx = this.order[this.orderPos];
    this.orderPos++;
    if (this.orderPos >= this.order.length) {
      this.order = buildShuffledOrder(PLAYLIST.length, prevIdx);
      this.orderPos = 0;
    }
    this.barIdx = 0;
    this.notifyTrackChange();
  }

  resetTrackBus() {
    if (!this.ctx || !this.filter) return;
    const now = this.ctx.currentTime;
    if (this.trackBus) {
      const oldBus = this.trackBus;
      try {
        oldBus.gain.cancelScheduledValues(now);
        oldBus.gain.setValueAtTime(oldBus.gain.value, now);
        oldBus.gain.linearRampToValueAtTime(0.0001, now + 0.06);
        window.setTimeout(() => {
          try { oldBus.disconnect(); } catch {}
        }, 120);
      } catch {}
    }
    this.trackBus = this.ctx.createGain();
    this.trackBus.gain.value = 1.0;
    this.trackBus.connect(this.filter);
  }

  nextTrack() {
    this.advanceTrackIndex();
    if (this.ctx && this.enabled && !document.hidden) {
      this.resetTrackBus();
      this.nextBarTime = this.ctx.currentTime + 0.12;
      if (!this.started) this.startScheduler();
      else this.tick();
    }
    return this.getCurrentTrack();
  }

  ensureGraph() {
    if (this.ctx && this.master) return this.ctx;
    const ctx = sound.getSharedContext();
    if (!ctx) return null;
    this.ctx = ctx;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1450;
    this.filter.Q.value = 0.6;

    this.delayNode = this.ctx.createDelay(0.5);
    this.delayNode.delayTime.value = 0.24;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.18;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.22;

    this.filter.connect(this.master);
    this.filter.connect(this.delayNode);
    this.delayNode.connect(fb);
    fb.connect(this.delayNode);
    this.delayNode.connect(wet);
    wet.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.resetTrackBus();
    return this.ctx;
  }

  setEnabled(on) {
    const next = !!on;
    const changed = this.enabled !== next;
    this.enabled = next;
    if (!this.ctx || !this.master) return;
    if (!changed && (this.enabled ? this.started || document.hidden : !this.started)) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    if (this.enabled && !document.hidden) {
      sound.unlock(true);
      this.master.gain.setTargetAtTime(0.14, now, 0.28);
      this.nextBarTime = Math.max(this.nextBarTime, now + 0.08);
      if (this.ctx.state === 'running') {
        if (!this.started) this.startScheduler();
        else this.tick();
      }
    } else {
      this.master.gain.setTargetAtTime(0.0001, now, 0.18);
      this.stopScheduler();
    }
  }

  unlock() {
    if (!this.enabled) return;
    if (this.ctx && this.master && this.ctx.state === 'running' && this.started && !document.hidden) {
      return;
    }
    const ctx = this.ensureGraph();
    if (!ctx) return;
    sound.unlock(true);
    const activate = () => {
      if (!this.enabled || document.hidden || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.14, now, 0.45);
      this.nextBarTime = Math.max(this.nextBarTime, now + 0.08);
      if (!this.started) this.startScheduler();
      else this.tick();
    };
    if (ctx.state === 'running') {
      activate();
    } else {
      ctx.resume().then(activate).catch(() => {});
    }
  }

  startScheduler() {
    if (this.started || !this.ctx) return;
    this.started = true;
    this.nextBarTime = this.ctx.currentTime + 0.15;
    this.timer = window.setInterval(() => this.tick(), 250);
    this.tick();
  }

  stopScheduler() {
    if (this.timer) {
      window.clearInterval(this.timer);
      this.timer = 0;
    }
    this.started = false;
  }

  playFeltNote(note, t0, dur, vel = 0.18, isBass = false) {
    const freq = NOTE_FREQ[note];
    if (!freq || !this.ctx || !this.filter) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2, t0);

    const g2 = this.ctx.createGain();
    g2.gain.value = isBass ? 0.12 : 0.22;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vel, t0 + (isBass ? 0.025 : 0.018));
    g.gain.exponentialRampToValueAtTime(vel * 0.45, t0 + Math.min(dur * 0.45, 0.65));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.12);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.trackBus || this.filter);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.18);
    osc2.stop(t0 + dur + 0.18);
  }

  tick() {
    if (!this.ctx || !this.enabled || document.hidden) return;
    if (this.ctx.state !== 'running') return;

    if (this.nextBarTime < this.ctx.currentTime - 0.1) {
      this.nextBarTime = this.ctx.currentTime + 0.08;
    }

    const lookahead = 1.4;
    while (this.nextBarTime < this.ctx.currentTime + lookahead) {
      const track = this.getCurrentTrack();
      const bar = track.bars[this.barIdx];
      const beatSec = 60 / track.bpm;
      const tBar = this.nextBarTime;

      if (track.style === 'arpeggio' && bar.arp) {
        // Bach BWV 846 flowing 8-step harp arpeggio (n0-n1-n2-n3-n4-n2-n3-n4)
        const [n0, n1, n2, n3, n4] = bar.arp;
        const seq = [n0, n1, n2, n3, n4, n2, n3, n4];
        const step = beatSec * 0.5;
        seq.forEach((n, idx) => {
          const isBass = idx === 0;
          const dur = isBass ? beatSec * 3.6 : idx === 1 ? beatSec * 3.1 : beatSec * 1.15;
          const vel = isBass ? 0.21 : idx === 4 || idx === 7 ? 0.145 : 0.11;
          this.playFeltNote(n, tBar + idx * step, dur, vel, isBass);
        });
      } else if (track.style === 'nocturne') {
        // Flowing bass + gentle beat-2 and beat-3 chord cushion
        if (bar.bass) {
          this.playFeltNote(bar.bass, tBar, beatSec * 2.8, 0.22, true);
        }
        if (bar.chord) {
          bar.chord.forEach((n, idx) => {
            this.playFeltNote(n, tBar + beatSec * 0.9 + idx * 0.02, beatSec * 1.3, 0.085, false);
            this.playFeltNote(n, tBar + beatSec * 2.0 + idx * 0.02, beatSec * 1.1, 0.075, false);
          });
        }
        if (bar.mel) {
          for (const [beatOff, note, lenBeats] of bar.mel) {
            this.playFeltNote(note, tBar + beatOff * beatSec, lenBeats * beatSec * 0.98, 0.155, false);
          }
        }
      } else {
        // Classic 3/4 parlor waltz
        if (bar.bass) {
          this.playFeltNote(bar.bass, tBar, beatSec * 2.7, 0.24, true);
        }
        if (bar.chord) {
          bar.chord.forEach((n, idx) => {
            this.playFeltNote(n, tBar + beatSec + idx * 0.014, beatSec * 1.65, 0.105, false);
          });
        }
        if (bar.mel) {
          for (const [beatOff, note, lenBeats] of bar.mel) {
            this.playFeltNote(note, tBar + beatOff * beatSec, lenBeats * beatSec * 0.96, 0.165, false);
          }
        }
      }

      this.nextBarTime += beatSec * track.beatsPerBar;
      this.barIdx++;
      if (this.barIdx >= track.bars.length) {
        this.advanceTrackIndex();
        this.nextBarTime += 1.0;
      }
    }
  }
}

export const bgm = new ParlorBgm();
