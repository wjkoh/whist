// Whist — Crisp Integer-Grid Hi-Bit Pixel-Art Playing Card Renderer (52-Card Deck)

export const SUIT_SPADES = 0;
export const SUIT_DIAMONDS = 1;
export const SUIT_HEARTS = 2;
export const SUIT_CLUBS = 3;

export const SUIT_SYMBOLS = ['♠', '♦', '♥', '♣'];
export const RANK_LABELS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export function cardSuit(c) {
  return c < 0 || c >= 52 ? -1 : (c / 13) | 0;
}

export function cardRank(c) {
  return c < 0 || c >= 52 ? -1 : c % 13;
}

export function isHonorCard(c) {
  return c >= 0 && c < 52 && (c % 13) >= 9;
}

export function formatCardText(card) {
  if (card < 0 || card >= 52) return '-';
  return `${SUIT_SYMBOLS[cardSuit(card)]}${RANK_LABELS[cardRank(card)]}`;
}

export function suitColorClass(suit, fourColor = false) {
  if (fourColor) {
    return ['suit-spades', 'suit-diamonds-4c', 'suit-hearts', 'suit-clubs-4c'][suit] || '';
  }
  return ['suit-spades', 'suit-diamonds', 'suit-hearts', 'suit-clubs'][suit] || '';
}

function pixelSvg(rows, colorMap, widthPx, heightPx, extraClass = '') {
  const h = rows.length;
  const w = rows[0].length;
  let rects = '';
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    let x = 0;
    while (x < w) {
      const ch = row[x];
      if (ch === '.' || !colorMap[ch]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < w && row[x + run] === ch) run++;
      rects += `<rect x="${x}" y="${y}" width="${run}" height="1" fill="${colorMap[ch]}"/>`;
      x += run;
    }
  }
  return `<svg class="px-svg ${extraClass}" viewBox="0 0 ${w} ${h}" width="${widthPx}" height="${heightPx}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

const PIXEL_SUITS = {
  [SUIT_SPADES]: [
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXX.XXXX.',
    '..XX.X.XX..',
    '....XXX....',
    '...XXXXX...',
  ],
  [SUIT_HEARTS]: [
    '..XX...XX..',
    '.XXXX.XXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '.....X.....',
  ],
  [SUIT_DIAMONDS]: [
    '.....X.....',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    '.XXXXXXXXX.',
    '..XXXXXXX..',
    '...XXXXX...',
    '....XXX....',
    '.....X.....',
  ],
  [SUIT_CLUBS]: [
    '....XXX....',
    '...XXXXX...',
    '...XXXXX...',
    '....XXX....',
    '.XXX.X.XXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    '.XXX.X.XXX.',
    '....XXX....',
    '...XXXXX...',
    '..XXXXXXX..',
  ],
};

const PIXEL_KING = [
  '.O...........O.',
  '.OG...OOO...GO.',
  '.OG..OGGGO..GO.',
  '.OGG.OGGGO.GGO.',
  '.OGGGOGGGOGGGO.',
  '.OGGGGGGGGGGGO.',
  '.OGGGRGBGRGGGO.',
  '.OGGGGGGGGGGGO.',
  '.OOOOOOOOOOOOO.',
  '..ODDDDDDDDDO..',
  '..OOOOOOOOOOO..',
];

const PIXEL_QUEEN = [
  '......OOO......',
  '.....OGGGO.....',
  '..O..OGPGO..O..',
  '.OGO.OGGGO.OGO.',
  '.OGGOGGGGGOGGO.',
  '..OGGGGGGGGGO..',
  '..OGGOGBGOGGO..',
  '..OGGGGGGGGGO..',
  '..OOOOOOOOOOO..',
  '...ODDDDDDDO...',
  '...OOOOOOOOO...',
];

const PIXEL_JACK = [
  '......OOO......',
  '.....OGGGO.....',
  '....OGGBGGO....',
  '...OGGBBBGGO...',
  '..OGGBBGBBGGO..',
  '.OGGBBGGGBBGGO.',
  '..OGGBBGBBGGO..',
  '...OGGBBBGGO...',
  '....OGGBGGO....',
  '.....OGGGO.....',
  '......OOO......',
];

const COURT_COLORS = {
  O: '#181b24',
  G: '#ffbe0b',
  D: '#cc7a00',
  R: '#fe5f55',
  B: '#009dff',
  P: '#2ec4b6',
};

export function suitPixelSvg(suit, sizePx) {
  const rows = PIXEL_SUITS[suit];
  if (!rows) return '';
  return pixelSvg(rows, { X: 'currentColor' }, sizePx, sizePx, 'px-suit-glyph');
}

function courtPixelSvg(rank, wPx, hPx) {
  const rows = rank === 11 ? PIXEL_KING : rank === 10 ? PIXEL_QUEEN : PIXEL_JACK;
  return pixelSvg(rows, COURT_COLORS, wPx, hPx, 'court-ornament');
}

export function attachCardTilt(el) {
  el.addEventListener('pointermove', (e) => {
    if (el.classList.contains('card-illegal')) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    el.style.setProperty('--rx', `${((0.5 - py) * 24).toFixed(1)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 28).toFixed(1)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  });
  el.addEventListener('pointerleave', () => {
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '35%');
  });
}

export function createCardElement(card, opts = {}) {
  const {
    trump = -1,
    turnUpCard = -1,
    turnUpVisible = false,
    showBadges = true,
    fourColor = false,
    lang = 'en',
    size = 'hand',
    isCoach = false,
    legal = true,
    illegalTooltip = '',
  } = opts;

  const el = document.createElement('button');
  el.type = 'button';
  el.className = `playing-card card-size-${size}`;
  el.dataset.card = String(card);

  const s = cardSuit(card);
  const r = cardRank(card);
  const isTrump = trump >= 0 && s === trump;
  const isTrumpHonor = isTrump && r >= 9;
  const isTurnUp = turnUpVisible && card === turnUpCard;

  el.classList.add(suitColorClass(s, fourColor));
  if (isTrump) el.classList.add('card-is-trump');
  if (isTrumpHonor) el.classList.add('card-is-honor');
  if (isCoach) el.classList.add('card-coach');
  if (!legal) {
    el.classList.add('card-illegal');
    if (illegalTooltip) {
      el.title = illegalTooltip;
      el.dataset.reason = illegalTooltip;
    }
  }

  let badgeHtml = '';
  if (showBadges) {
    if (isTurnUp) {
      badgeHtml = `<span class="card-badge badge-turnup">${lang === 'ko' ? '공개' : 'TURN-UP'}</span>`;
    } else if (isTrump && r === 12) {
      badgeHtml = `<span class="card-badge badge-ace-trump">${lang === 'ko' ? '트럼프 A' : 'TRUMP A'}</span>`;
    } else if (isTrump) {
      badgeHtml = `<span class="card-badge badge-trump">${lang === 'ko' ? '트럼프' : 'TRUMP'}</span>`;
    }
  }

  const rankLabel = RANK_LABELS[r];
  const cornerPipSize = size === 'mini' ? 9 : size === 'guide' ? 13 : size === 'trick' ? 15 : 17;
  let centerHtml = '';

  if (r === 12) {
    centerHtml = `
      <span class="card-center center-ace ${isTrump ? 'trump-halo' : ''}">
        ${suitPixelSvg(s, size === 'mini' ? 22 : size === 'guide' ? 38 : size === 'trick' ? 48 : 56)}
      </span>
    `;
  } else if (r >= 9 && r <= 11) {
    centerHtml = `
      <span class="card-center center-court">
        ${courtPixelSvg(r, size === 'mini' ? 18 : size === 'guide' ? 30 : size === 'trick' ? 38 : 45, size === 'mini' ? 13 : size === 'guide' ? 22 : size === 'trick' ? 28 : 33)}
        <span class="court-letter">${rankLabel}</span>
        ${suitPixelSvg(s, size === 'mini' ? 10 : size === 'guide' ? 17 : size === 'trick' ? 20 : 22)}
      </span>
    `;
  } else {
    centerHtml = `
      <span class="card-center center-num">
        ${suitPixelSvg(s, size === 'mini' ? 18 : size === 'guide' ? 30 : size === 'trick' ? 38 : 44)}
      </span>
    `;
  }

  el.innerHTML = `
    <span class="card-face">
      <span class="card-inner-frame" aria-hidden="true"></span>
      <span class="card-corner corner-tl">
        <span class="rank">${rankLabel}</span>
        <span class="suit">${suitPixelSvg(s, cornerPipSize)}</span>
      </span>
      ${centerHtml}
      <span class="card-corner corner-br">
        <span class="rank">${rankLabel}</span>
        <span class="suit">${suitPixelSvg(s, cornerPipSize)}</span>
      </span>
      <span class="card-foil-sheen" aria-hidden="true"></span>
    </span>
    ${badgeHtml}
  `;

  el.setAttribute('aria-label', `${SUIT_SYMBOLS[s]}${rankLabel}`);
  if (size === 'hand' || size === 'trick') attachCardTilt(el);
  return el;
}
