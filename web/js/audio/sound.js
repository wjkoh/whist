// Mighty — 16-Bit Chiptune-Tactile Web Audio Synthesizer (Balatro-Style Arcade Juice)

// Tiny 1-sample silent WAV for iOS Safari audio session unlock (allows Web Audio even in Silent Mode)
const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.iosSessionPrimed = false;
  }

  setMuted(muted) {
    this.muted = !!muted;
  }

  primeIosAudioSession() {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      try {
        if (navigator.audioSession.type !== 'playback') {
          navigator.audioSession.type = 'playback';
        }
      } catch {}
    }
    if (this.iosSessionPrimed || typeof Audio === 'undefined') return;
    this.iosSessionPrimed = true;
    try {
      const a = new Audio(SILENT_WAV);
      a.setAttribute('playsinline', '');
      a.playsInline = true;
      a.volume = 0.01;
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => { this.iosSessionPrimed = false; });
    } catch {
      this.iosSessionPrimed = false;
    }
  }

  getSharedContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    return this.ctx;
  }

  unlock(fromGesture = false) {
    if (fromGesture) this.primeIosAudioSession();
    const ctx = this.getSharedContext();
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
      if (fromGesture) {
        try {
          const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {}
      }
    }
    return ctx;
  }

  tone(freq, dur, { type = 'square', gain = 0.05, delay = 0, endFreq = null } = {}) {
    if (this.muted) return;
    const ctx = this.unlock(false);
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, { cutoff = 2200, gain = 0.065, delay = 0 } = {}) {
    if (this.muted) return;
    const ctx = this.unlock(false);
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * dur));
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    // Bit-stepped retro noise sample-and-hold
    let held = 0;
    for (let i = 0; i < len; i++) {
      if (i % 4 === 0) held = Math.random() * 2 - 1;
      data[i] = held * Math.exp((-i / len) * 5.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  cardSnap() {
    this.noiseBurst(0.055, { cutoff: 2600, gain: 0.075 });
    this.tone(240, 0.045, { type: 'triangle', gain: 0.075, endFreq: 110 });
  }

  cardHover() {
    this.tone(840, 0.028, { type: 'square', gain: 0.018, endFreq: 1020 });
  }

  cardDeal() {
    for (let i = 0; i < 4; i++) {
      this.noiseBurst(0.04, { cutoff: 2500 + i * 260, gain: 0.045, delay: i * 0.04 });
      this.tone(360 + i * 70, 0.035, { type: 'square', gain: 0.018, delay: i * 0.04 });
    }
  }

  bidClick() {
    this.tone(440, 0.055, { type: 'square', gain: 0.035, endFreq: 660 });
  }

  trumpThud() {
    this.noiseBurst(0.07, { cutoff: 1400, gain: 0.085 });
    this.tone(160, 0.12, { type: 'square', gain: 0.06, endFreq: 64 });
  }

  mightyChord() {
    this.tone(110, 0.22, { type: 'triangle', gain: 0.14, endFreq: 55 });
    this.tone(523.25, 0.45, { type: 'square', gain: 0.045, delay: 0.02 });
    this.tone(659.25, 0.45, { type: 'square', gain: 0.04, delay: 0.06 });
    this.tone(783.99, 0.50, { type: 'square', gain: 0.045, delay: 0.10 });
    this.tone(1046.5, 0.62, { type: 'triangle', gain: 0.085, delay: 0.14 });
  }

  jokerShimmer() {
    const notes = [783.99, 987.77, 1174.66, 1567.98, 1975.53];
    notes.forEach((f, idx) => {
      this.tone(f, 0.20, { type: 'square', gain: 0.032, delay: idx * 0.038 });
    });
  }

  jokerCallAlert() {
    this.tone(622.25, 0.11, { type: 'square', gain: 0.05, delay: 0 });
    this.tone(415.30, 0.20, { type: 'square', gain: 0.055, delay: 0.10 });
  }

  friendReveal() {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => {
      this.tone(f, 0.26, { type: 'square', gain: 0.038, delay: i * 0.06 });
    });
  }

  // Balatro ascending pixel-chip scoring combo!
  scoreCombo(points = 0) {
    this.noiseBurst(0.07, { cutoff: 1600, gain: 0.045 });
    const count = Math.max(1, Math.min(points, 5));
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    for (let i = 0; i < count; i++) {
      this.tone(scale[i], 0.14, { type: 'square', gain: 0.042, delay: i * 0.065, endFreq: scale[i] * 1.05 });
    }
  }

  trickSweep() {
    this.scoreCombo(1);
  }

  roundWin() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, 0.36, { type: 'square', gain: 0.042, delay: i * 0.07 });
    });
  }

  roundLose() {
    [392.0, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.tone(f, 0.30, { type: 'square', gain: 0.038, delay: i * 0.095 });
    });
  }
}

export const sound = new SoundEngine();
