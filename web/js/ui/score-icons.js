// Whist — Shared Scoreboard SVG Icons (Segmented Filling-Circle Set Stars & Pixel Trophy)

const TEAM_PALETTE = {
  us: {
    accent: '#46e5d5',
    glowBg: '#123a3a',
    starWon: '#8ef8ed',
    starCharging: '#355066',
  },
  them: {
    accent: '#ff706b',
    glowBg: '#3e1a21',
    starWon: '#ffa29e',
    starCharging: '#593540',
  },
  gold: {
    accent: '#ffd166',
    glowBg: '#3f2e10',
    starWon: '#ffe7a8',
    starCharging: '#5c4b25',
  },
};

const STAR_POINTS = '12,4.8 14,9.1 18.7,9.6 15.1,12.8 16.1,17.4 12,15 7.9,17.4 8.9,12.8 5.3,9.6 10,9.1';

function arcPath(cx, cy, r, startDeg, endDeg) {
  const rad = Math.PI / 180;
  const x0 = cx + r * Math.cos(startDeg * rad);
  const y0 = cy + r * Math.sin(startDeg * rad);
  const x1 = cx + r * Math.cos(endDeg * rad);
  const y1 = cy + r * Math.sin(endDeg * rad);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/**
 * Renders a single Set Ring badge:
 * - When `won` is true: glowing solid ring + lit 5-point Star inside.
 * - When `won` is false: `total` discrete arc slices around the perimeter (filled 0..total) + dormant inner Star.
 */
export function buildSetRingSvg({ filled = 0, total = 5, won = false, team = 'us', size = 20 } = {}) {
  const pal = TEAM_PALETTE[team] || TEAM_PALETTE.us;
  const n = Math.max(1, total || 5);
  const clamped = Math.max(0, Math.min(n, filled || 0));

  if (won) {
    return `<svg class="set-ring-svg is-won ring-${team}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="9.6" fill="${pal.glowBg}" stroke="${pal.accent}" stroke-width="2.4"/><polygon points="${STAR_POINTS}" fill="${pal.starWon}"/></svg>`;
  }

  const r = 9.4;
  const step = 360 / n;
  const gap = n <= 5 ? 16 : n <= 7 ? 12 : 9;
  const slices = [];
  for (let i = 0; i < n; i++) {
    const start = -90 + i * step + gap / 2;
    const end = -90 + (i + 1) * step - gap / 2;
    const isLit = i < clamped;
    slices.push(
      `<path d="${arcPath(12, 12, r, start, end)}" fill="none" stroke="${isLit ? pal.accent : '#31405e'}" stroke-width="${isLit ? '3.1' : '2.2'}" stroke-linecap="butt"/>`
    );
  }
  const starFill = clamped > 0 ? pal.starCharging : '#212c44';
  return `<svg class="set-ring-svg ${clamped > 0 ? 'is-charging' : 'is-empty'} ring-${team}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="9.4" fill="#0f1420"/>${slices.join('')}<polygon points="${STAR_POINTS}" fill="${starFill}"/></svg>`;
}

/**
 * Renders the 2-Set Match Ring pair for one team:
 * - Set 1 won -> Solid Star, Set 2 actively fills points/goal.
 * - 0 Sets won -> Set 1 actively fills points/goal, Set 2 dormant empty ring.
 * - 2 Sets won -> Both Solid Stars!
 */
export function buildSetRingsPairHtml(setsWon, pts, goal, team = 'us', size = 20) {
  const g = Math.max(0, setsWon || 0);
  const p = Math.max(0, pts || 0);
  const total = Math.max(1, goal || 5);
  const slot0 =
    g >= 1
      ? buildSetRingSvg({ won: true, total, team, size })
      : buildSetRingSvg({ filled: p, total, won: false, team, size });
  const slot1 =
    g >= 2
      ? buildSetRingSvg({ won: true, total, team, size })
      : g === 1
        ? buildSetRingSvg({ filled: p, total, won: false, team, size })
        : buildSetRingSvg({ filled: 0, total, won: false, team, size });
  return `<span class="set-rings-pair">${slot0}${slot1}</span>`;
}

export function pixelTrophySvg(size = 12) {
  return `<svg class="px-svg" viewBox="0 0 12 12" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="1" width="6" height="1" fill="currentColor"/><rect x="1" y="2" width="10" height="2" fill="currentColor"/><rect x="1" y="4" width="2" height="2" fill="currentColor"/><rect x="9" y="4" width="2" height="2" fill="currentColor"/><rect x="3" y="4" width="6" height="3" fill="currentColor"/><rect x="4" y="7" width="4" height="1" fill="currentColor"/><rect x="5" y="8" width="2" height="2" fill="currentColor"/><rect x="3" y="10" width="6" height="1" fill="currentColor"/></svg>`;
}
