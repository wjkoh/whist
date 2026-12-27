// Whist — Chunky Pixelated WebGL2 Vortex with 4x4 Bayer Ordered Dithering
// Quantizes swirling plasma to crisp integer arcade pixels, applies Bayer dithering between
// color bands, emits square pixel confetti sparks, and layers subtle CRT scanlines.

const BG_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const BG_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform float uSpinPhase;
uniform vec2 uPointer;
uniform vec3 uCol1;
uniform vec3 uCol2;
uniform vec3 uCol3;
uniform float uEnergy;
uniform float uCrt;
uniform vec4 uWaves[4];
uniform vec3 uWaveColors[4];

// Classic 4x4 Bayer ordered dithering threshold (0..1)
float bayer4(vec2 cell) {
  int x = int(mod(cell.x, 4.0));
  int y = int(mod(cell.y, 4.0));
  int idx = y * 4 + x;
  const float M[16] = float[16](
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (M[idx] + 0.5) / 16.0;
}

vec2 barrelWarp(vec2 uv, float amt) {
  vec2 cc = uv - 0.5;
  float dist = dot(cc, cc);
  return uv + cc * dist * 0.10 * amt;
}

vec3 pixelBalatroVortex(vec2 qUv, vec2 pixelCell, float spinTime, vec3 c1, vec3 c2, vec3 c3, float energy) {
  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (qUv - 0.5) * aspect * 2.1;
  p -= (uPointer - 0.5) * 0.10;

  float uvLen = length(p);
  float angle = atan(p.y, p.x) + spinTime * 0.20 - 1.65 * (0.28 * uvLen + 0.72) * (1.0 + energy * 0.35);
  vec2 mid = vec2(uvLen * cos(angle), uvLen * sin(angle));

  vec2 w = mid * 2.35;
  float speed = spinTime * (0.46 + energy * 0.22);
  vec2 uv2 = vec2(w.x + w.y, w.x - w.y);

  for (int i = 0; i < 4; i++) {
    uv2 += sin(max(w.x, w.y)) + w;
    w += 0.5 * vec2(
      cos(4.1 + 0.35 * uv2.y + speed * 0.14),
      sin(uv2.x - 0.12 * speed)
    );
    w -= 1.0 * cos(w.x + w.y) - 1.0 * sin(w.x * 0.71 - w.y);
  }

  float contrast = 2.8 + energy * 0.35;
  float paintRes = clamp(length(w) * 0.055 * contrast, 0.0, 2.0);

  // Ordered Bayer dithering across discrete retro color steps (authentic Hi-Bit pixel look!)
  float dither = bayer4(pixelCell) - 0.5;
  float levels = 6.0;
  float stepped = clamp(floor(paintRes * levels + dither * 0.85) / levels, 0.0, 2.0);

  float c1p = max(0.0, 1.0 - contrast * abs(1.0 - stepped));
  float c2p = max(0.0, 1.0 - contrast * abs(stepped));
  float c3p = 1.0 - min(1.0, c1p + c2p);

  vec3 col = c1 * c1p + c2 * c2p + c3 * c3p;

  // Subtle stepped highlight band
  float hi = step(0.76, c1p + dither * 0.22) * 0.12;
  col += c1 * hi;
  return col;
}

void main() {
  vec2 uv = barrelWarp(vUv, uCrt);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.04, 0.05, 0.08, 1.0);
    return;
  }

  // Always-on crisp 4 CSS-px pixel block quantization!
  float blockPx = max(3.0, floor(4.0 * uDpr));
  vec2 pixelCell = floor((uv * uRes) / blockPx);
  vec2 qUv = (pixelCell + 0.5) * blockPx / uRes;

  vec3 col = pixelBalatroVortex(qUv, pixelCell, uSpinPhase, uCol1, uCol2, uCol3, uEnergy);

  vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  vec2 p = (qUv - 0.5) * aspect;

  // Pixel-stepped shockwaves for Mighty / Joker / Joker Call / Friend Reveal / Victory
  float dither = bayer4(pixelCell) - 0.5;
  for (int i = 0; i < 4; i++) {
    float age = uWaves[i].z;
    if (age > 0.0 && age < 1.5) {
      vec2 center = (uWaves[i].xy - 0.5) * aspect;
      float d = length(p - center);
      float radius = age * 0.88;
      float fade = 1.0 - smoothstep(0.15, 1.45, age);
      float ring = exp(-pow((d - radius) / (0.028 + age * 0.05), 2.0));
      float core = exp(-d * d * (7.5 + age * 10.0)) * (1.0 - smoothstep(0.0, 0.7, age));
      float band = step(0.32, (ring * 0.85 + core * 0.65) * fade + dither * 0.28);
      vec3 wCol = uWaveColors[i];
      if (uWaves[i].w > 1.5 && uWaves[i].w < 2.5) {
        float ang = atan(p.y - center.y, p.x - center.x);
        wCol = 0.55 + 0.45 * cos(vec3(0.0, 2.1, 4.2) + ang * 3.0 - age * 8.0);
      }
      col = mix(col, wCol, band * 0.65 * fade);
    }
  }

  // Dithered arcade vignette
  float dist = length(p * vec2(0.84, 1.02));
  float vigBand = smoothstep(1.24, 0.34, dist + dither * 0.08);
  col *= mix(0.40, 1.0, vigBand);

  // Subtle CRT scanlines (gentle at uCrt=0.28 default, bold at uCrt=0.85 full CRT)
  if (uCrt > 0.01) {
    float scan = step(0.5, fract(gl_FragCoord.y / max(2.0, floor(2.0 * uDpr))));
    col *= 1.0 - uCrt * 0.14 * scan;
  }

  fragColor = vec4(col, 1.0);
}`;

const PARTICLE_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in float aSize;
layout(location = 2) in vec4 aColor;
uniform float uDpr;
out vec4 vColor;
void main() {
  vColor = aColor;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = max(4.0, floor(aSize * uDpr));
}`;

// Hard-edged crisp square pixel particles!
const PARTICLE_FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor.rgb * vColor.a, vColor.a);
}`;

const MOOD_PALETTES = {
  // Balatro iconic crimson-red + cobalt-blue + deep midnight
  bidding:    { c1: [0.88, 0.24, 0.32], c2: [0.06, 0.46, 0.72], c3: [0.10, 0.12, 0.19], speed: 1.0, energy: 0.25 },
  // Focused trick play: Balatro emerald-green felt swirl + teal + deep navy
  playing:    { c1: [0.12, 0.56, 0.44], c2: [0.09, 0.36, 0.56], c3: [0.08, 0.12, 0.18], speed: 0.72, energy: 0.12 },
  // Kitty / Friend anticipation: rich violet + fiery gold-amber + charcoal
  kitty:      { c1: [0.54, 0.24, 0.78], c2: [0.92, 0.55, 0.14], c3: [0.10, 0.10, 0.18], speed: 1.15, energy: 0.38 },
  // Joker Call alarm: intense Balatro Boss-Blind crimson + orange
  joker_call: { c1: [0.96, 0.20, 0.26], c2: [0.98, 0.54, 0.12], c3: [0.13, 0.06, 0.09], speed: 2.1, energy: 0.88 },
  // Mighty surge: molten gold + magenta
  mighty:     { c1: [0.99, 0.74, 0.16], c2: [0.80, 0.24, 0.54], c3: [0.11, 0.10, 0.17], speed: 1.9, energy: 0.78 },
  // Victory: bright jade + gold
  victory:    { c1: [0.16, 0.78, 0.54], c2: [0.98, 0.76, 0.20], c3: [0.09, 0.14, 0.22], speed: 1.5, energy: 0.62 },
};

const EFFECT_PALETTES = {
  mighty:        { rgb: [1.00, 0.82, 0.20], style: 1, count: 64, speed: 0.52 },
  joker:         { rgb: [0.76, 0.44, 1.00], style: 2, count: 56, speed: 0.46 },
  joker_call:    { rgb: [1.00, 0.28, 0.30], style: 3, count: 52, speed: 0.54 },
  friend_reveal: { rgb: [0.22, 0.94, 0.64], style: 4, count: 54, speed: 0.44 },
  trick_win:     { rgb: [1.00, 0.78, 0.24], style: 1, count: 24, speed: 0.28 },
  victory:       { rgb: [1.00, 0.86, 0.28], style: 2, count: 88, speed: 0.58 },
};

export class TableGL {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.ctx2d = null;
    this.pointer = [0.5, 0.5];
    this.targetPointer = [0.5, 0.5];
    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.spinPhase = 0;
    this.rafId = 0;

    this.mood = 'bidding';
    this.tempMoodUntil = 0;
    this.baseMood = 'bidding';
    this.curC1 = [...MOOD_PALETTES.bidding.c1];
    this.curC2 = [...MOOD_PALETTES.bidding.c2];
    this.curC3 = [...MOOD_PALETTES.bidding.c3];
    this.curSpeed = MOOD_PALETTES.bidding.speed;
    this.curEnergy = MOOD_PALETTES.bidding.energy;
    this.crtAmount = 0.0;
    this.contextLost = false;
    this.paused = typeof document !== 'undefined' && document.hidden;

    this.waves = Array.from({ length: 4 }, () => ({
      x: 0.5, y: 0.5, age: 99, style: 0, color: [1.0, 0.82, 0.24],
    }));
    this.waveVec = new Float32Array(16);
    this.waveCol = new Float32Array(12);
    this.nextWaveIdx = 0;

    this.ambient = Array.from({ length: 28 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.012,
      vy: 0.006 + Math.random() * 0.012,
      size: 4.0,
      phase: Math.random() * Math.PI * 2,
    }));
    this.sparks = [];
    this.maxParticles = 280;
    this.particleBufferData = new Float32Array(this.maxParticles * 7);

    this.init();
  }

  init() {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (gl) {
      try {
        this.setupWebGL2(gl);
        this.gl = gl;
      } catch (_err) {
        this.gl = null;
      }
    }
    if (!this.gl) {
      this.ctx2d = this.canvas.getContext('2d');
    }
    this._onContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this._onContextRestored = () => {
      this.contextLost = false;
      if (this.gl) {
        try {
          this.setupWebGL2(this.gl);
          this.resize();
        } catch {
          this.gl = null;
          this.ctx2d = this.canvas.getContext('2d');
        }
      }
    };
    this._onVisibility = () => {
      this.paused = document.hidden;
      if (!this.paused && !this.rafId) {
        this.lastTime = performance.now();
        this.loop();
      }
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibility);
    }
    this.resize();
    if (!this.paused) this.loop();
  }

  compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + info);
    }
    return sh;
  }

  linkProgram(gl, vsSrc, fsSrc) {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed: ' + info);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  setupWebGL2(gl) {
    this.bgProg = this.linkProgram(gl, BG_VERT, BG_FRAG);
    this.bgVao = gl.createVertexArray();
    this.uRes = gl.getUniformLocation(this.bgProg, 'uRes');
    this.uDprBg = gl.getUniformLocation(this.bgProg, 'uDpr');
    this.uTime = gl.getUniformLocation(this.bgProg, 'uTime');
    this.uSpinPhase = gl.getUniformLocation(this.bgProg, 'uSpinPhase');
    this.uPointer = gl.getUniformLocation(this.bgProg, 'uPointer');
    this.uCol1 = gl.getUniformLocation(this.bgProg, 'uCol1');
    this.uCol2 = gl.getUniformLocation(this.bgProg, 'uCol2');
    this.uCol3 = gl.getUniformLocation(this.bgProg, 'uCol3');
    this.uEnergy = gl.getUniformLocation(this.bgProg, 'uEnergy');
    this.uCrt = gl.getUniformLocation(this.bgProg, 'uCrt');
    this.uWaves = gl.getUniformLocation(this.bgProg, 'uWaves');
    this.uWaveColors = gl.getUniformLocation(this.bgProg, 'uWaveColors');

    this.pProg = this.linkProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
    this.uDpr = gl.getUniformLocation(this.pProg, 'uDpr');
    this.pVao = gl.createVertexArray();
    this.pVbo = gl.createBuffer();

    gl.bindVertexArray(this.pVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.particleBufferData.byteLength, gl.DYNAMIC_DRAW);
    const stride = 7 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 12);
    gl.bindVertexArray(null);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    if (this.gl) {
      this.gl.viewport(0, 0, w, h);
    }
  }

  setPointer(nx, ny) {
    this.targetPointer[0] = nx;
    this.targetPointer[1] = 1.0 - ny;
  }

  setCrt(enabled) {
    this.crtAmount = enabled ? 0.85 : 0.0;
  }

  setMood(mood, tempDurationMs = 0) {
    if (!MOOD_PALETTES[mood]) return;
    if (tempDurationMs > 0) {
      this.mood = mood;
      this.tempMoodUntil = performance.now() + tempDurationMs;
    } else {
      this.baseMood = mood;
      if (performance.now() >= this.tempMoodUntil) {
        this.mood = mood;
      }
    }
  }

  triggerEffect(type, nx = 0.56, ny = 0.46) {
    const cfg = EFFECT_PALETTES[type] || EFFECT_PALETTES.trick_win;
    const glY = 1.0 - ny;

    if (type === 'mighty') this.setMood('mighty', 2200);
    else if (type === 'joker_call') this.setMood('joker_call', 2400);
    else if (type === 'victory') this.setMood('victory', 3500);

    const w = this.waves[this.nextWaveIdx];
    this.nextWaveIdx = (this.nextWaveIdx + 1) % this.waves.length;
    w.x = nx;
    w.y = glY;
    w.age = 0.001;
    w.style = cfg.style;
    w.color = [...cfg.rgb];

    const aspect = this.canvas.width / Math.max(this.canvas.height, 1);
    for (let i = 0; i < cfg.count; i++) {
      if (this.sparks.length >= this.maxParticles - this.ambient.length) break;
      const angle = (Math.PI * 2 * i) / cfg.count + (Math.random() - 0.5) * 0.45;
      const spd = cfg.speed * (0.3 + Math.random() * 0.9);
      let rgb = cfg.rgb;
      if (cfg.style === 2) {
        const h = (i / cfg.count) * Math.PI * 2;
        rgb = [0.6 + 0.4 * Math.cos(h), 0.6 + 0.4 * Math.cos(h + 2.1), 0.6 + 0.4 * Math.cos(h + 4.2)];
      }
      this.sparks.push({
        x: nx,
        y: glY,
        vx: (Math.cos(angle) * spd) / Math.max(aspect, 0.7),
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: 0.62 + Math.random() * 0.68,
        size: 4.0 + Math.floor(Math.random() * 3) * 2.0,
        rgb,
      });
    }
  }

  step(dt, tSec) {
    if (this.tempMoodUntil > 0 && performance.now() >= this.tempMoodUntil) {
      this.tempMoodUntil = 0;
      this.mood = this.baseMood;
    }

    const target = MOOD_PALETTES[this.mood] || MOOD_PALETTES.playing;
    const lerp = Math.min(1, dt * 2.6);
    for (let i = 0; i < 3; i++) {
      this.curC1[i] += (target.c1[i] - this.curC1[i]) * lerp;
      this.curC2[i] += (target.c2[i] - this.curC2[i]) * lerp;
      this.curC3[i] += (target.c3[i] - this.curC3[i]) * lerp;
    }
    this.curSpeed += (target.speed - this.curSpeed) * lerp;
    this.curEnergy += (target.energy - this.curEnergy) * lerp;
    this.spinPhase += dt * this.curSpeed;

    this.pointer[0] += (this.targetPointer[0] - this.pointer[0]) * Math.min(1, dt * 4);
    this.pointer[1] += (this.targetPointer[1] - this.pointer[1]) * Math.min(1, dt * 4);

    for (const w of this.waves) {
      if (w.age < 5) w.age += dt;
    }

    for (const m of this.ambient) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y > 1.04) { m.y = -0.04; m.x = Math.random(); }
      if (m.x < -0.04) m.x = 1.04;
      if (m.x > 1.04) m.x = -0.04;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.sparks.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-2.6 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 0.04 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    if (this.gl && !this.contextLost) {
      this.renderWebGL2(tSec);
    } else if (this.ctx2d) {
      this.renderFallback2D();
    }
  }

  renderWebGL2(tSec) {
    const gl = this.gl;

    gl.disable(gl.BLEND);
    gl.useProgram(this.bgProg);
    gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uDprBg, this.dpr || 1);
    gl.uniform1f(this.uTime, tSec);
    gl.uniform1f(this.uSpinPhase, this.spinPhase);
    gl.uniform2f(this.uPointer, this.pointer[0], this.pointer[1]);
    gl.uniform3fv(this.uCol1, this.curC1);
    gl.uniform3fv(this.uCol2, this.curC2);
    gl.uniform3fv(this.uCol3, this.curC3);
    gl.uniform1f(this.uEnergy, this.curEnergy);
    gl.uniform1f(this.uCrt, this.crtAmount);

    const waveVec = this.waveVec;
    const waveCol = this.waveCol;
    for (let i = 0; i < 4; i++) {
      const w = this.waves[i];
      waveVec[i * 4 + 0] = w.x;
      waveVec[i * 4 + 1] = w.y;
      waveVec[i * 4 + 2] = w.age;
      waveVec[i * 4 + 3] = w.style;
      waveCol[i * 3 + 0] = w.color[0];
      waveCol[i * 3 + 1] = w.color[1];
      waveCol[i * 3 + 2] = w.color[2];
    }
    gl.uniform4fv(this.uWaves, waveVec);
    gl.uniform3fv(this.uWaveColors, waveCol);

    gl.bindVertexArray(this.bgVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    let count = 0;
    const data = this.particleBufferData;
    for (const m of this.ambient) {
      const a = 0.08 + 0.08 * Math.sin(tSec * 1.5 + m.phase);
      const off = count * 7;
      data[off + 0] = m.x;
      data[off + 1] = m.y;
      data[off + 2] = m.size;
      data[off + 3] = 1.0;
      data[off + 4] = 0.90;
      data[off + 5] = 0.62;
      data[off + 6] = a;
      count++;
    }
    for (const s of this.sparks) {
      if (count >= this.maxParticles) break;
      const t = s.life / s.maxLife;
      const a = (1 - t) * (1 - t);
      const off = count * 7;
      data[off + 0] = s.x;
      data[off + 1] = s.y;
      data[off + 2] = s.size;
      data[off + 3] = s.rgb[0];
      data[off + 4] = s.rgb[1];
      data[off + 5] = s.rgb[2];
      data[off + 6] = a;
      count++;
    }

    if (count > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.pProg);
      gl.uniform1f(this.uDpr, this.dpr || 1);
      gl.bindVertexArray(this.pVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, count * 7));
      gl.drawArrays(gl.POINTS, 0, count);
    }
    gl.bindVertexArray(null);
  }

  renderFallback2D() {
    const ctx = this.ctx2d;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = '#182436';
    ctx.fillRect(0, 0, w, h);
  }

  loop() {
    if (this.paused) {
      this.rafId = 0;
      return;
    }
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.step(dt, (now - this.startTime) / 1000);
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  destroy() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
  }
}
