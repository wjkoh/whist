// Whist — Public Domain Parlor BGM Synthesizer (Web Audio API)
// Compositions (100% Public Domain worldwide):
//   1. Erik Satie — Gymnopédie No. 1 (1888)
//   2. Frédéric Chopin — Waltz in A Minor, B.150 (1847)

import { sound } from './sound.js?v=20261227k';

const NOTE_FREQ = {};
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
for (let oct = 1; oct <= 7; oct++) {
  for (let i = 0; i < 12; i++) {
    const midi = (oct + 1) * 12 + i;
    NOTE_FREQ[`${NOTE_NAMES[i]}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
  }
}
// Flat aliases
for (let oct = 1; oct <= 7; oct++) {
  NOTE_FREQ[`Db${oct}`] = NOTE_FREQ[`C#${oct}`];
  NOTE_FREQ[`Eb${oct}`] = NOTE_FREQ[`D#${oct}`];
  NOTE_FREQ[`Gb${oct}`] = NOTE_FREQ[`F#${oct}`];
  NOTE_FREQ[`Ab${oct}`] = NOTE_FREQ[`G#${oct}`];
  NOTE_FREQ[`Bb${oct}`] = NOTE_FREQ[`A#${oct}`];
}

// Erik Satie — Gymnopédie No. 1 (1888, Public Domain), 3/4 waltz, 16-bar main phrase
const SATIE_GYMNOPEDIE = {
  bpm: 74,
  beatsPerBar: 3,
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

// Frédéric Chopin — Waltz in A Minor, B.150 (1847, Public Domain), 3/4 parlor waltz, 16-bar phrase
const CHOPIN_WALTZ_AM = {
  bpm: 94,
  beatsPerBar: 3,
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

const PLAYLIST = [SATIE_GYMNOPEDIE, CHOPIN_WALTZ_AM];

class ParlorBgm {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.delayNode = null;
    this.enabled = true;
    this.started = false;
    this.timer = 0;
    this.trackIdx = 0;
    this.barIdx = 0;
    this.nextBarTime = 0;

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

  ensureGraph() {
    if (this.ctx && this.master) return this.ctx;
    const ctx = sound.getSharedContext();
    if (!ctx) return null;
    this.ctx = ctx;

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0001;

    // Warm parlor lowpass filter
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1350;
    this.filter.Q.value = 0.6;

    // Gentle room resonance delay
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
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    if (this.enabled && !document.hidden) {
      sound.unlock(true);
      this.master.gain.setTargetAtTime(0.14, now, 0.28);
      this.nextBarTime = Math.max(this.nextBarTime, now + 0.08);
      if (!this.started) this.startScheduler();
      else this.tick();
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
    if (ctx.state !== 'running') {
      ctx.resume().then(() => {
        if (this.enabled && !document.hidden) {
          this.nextBarTime = Math.max(this.nextBarTime, ctx.currentTime + 0.08);
          if (!this.started) this.startScheduler();
          else this.tick();
        }
      }).catch(() => {});
    }
    if (!this.started) {
      this.startScheduler();
    } else {
      this.tick();
    }
    const now = ctx.currentTime;
    if (!document.hidden) {
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.14, now, 0.45);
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

    osc1.type = isBass ? 'triangle' : 'triangle';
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
    g.connect(this.filter);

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
      const track = PLAYLIST[this.trackIdx];
      const bar = track.bars[this.barIdx];
      const beatSec = 60 / track.bpm;
      const tBar = this.nextBarTime;

      // Beat 1: warm bass root
      if (bar.bass) {
        this.playFeltNote(bar.bass, tBar, beatSec * 2.7, 0.24, true);
      }
      // Beat 2: soft waltz chord
      if (bar.chord) {
        bar.chord.forEach((n, idx) => {
          this.playFeltNote(n, tBar + beatSec + idx * 0.012, beatSec * 1.65, 0.105, false);
        });
      }
      // Melody voice
      if (bar.mel) {
        for (const [beatOff, note, lenBeats] of bar.mel) {
          this.playFeltNote(note, tBar + beatOff * beatSec, lenBeats * beatSec * 0.96, 0.165, false);
        }
      }

      this.nextBarTime += beatSec * track.beatsPerBar;
      this.barIdx++;
      if (this.barIdx >= track.bars.length) {
        this.barIdx = 0;
        this.trackIdx = (this.trackIdx + 1) % PLAYLIST.length;
        // Brief musical breath between pieces
        this.nextBarTime += 0.9;
      }
    }
  }
}

export const bgm = new ParlorBgm();
