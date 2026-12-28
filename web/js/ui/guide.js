// Whist — 4-Tab Visual Guide & 52-Card Memory Tracker

import {
  SUIT_SPADES,
  SUIT_DIAMONDS,
  SUIT_HEARTS,
  SUIT_CLUBS,
  SUIT_SYMBOLS,
  RANK_LABELS,
  createCardElement,
} from './cards-svg.js?v=20261227z';
import { t } from '../i18n.js?v=20261227z';

const GUIDE_TABS = {
  en: [
    { id: 'basics', label: '1. Basics (60s)' },
    { id: 'scoring', label: '2. Book & Rubber' },
    { id: 'tactics', label: '3. Classic Tactics' },
    { id: 'glossary', label: '4. EN ↔ 한국어' },
  ],
  ko: [
    { id: 'basics', label: '1. 60초 핵심' },
    { id: 'scoring', label: '2. 북과 러버 점수' },
    { id: 'tactics', label: '3. 정통 전략' },
    { id: 'glossary', label: '4. 용어 사전' },
  ],
};

export class GuideController {
  constructor(modalEl, bodyEl, tabsEl, { getLang, getFourColor, onStartTutorial, onClose }) {
    this.modalEl = modalEl;
    this.bodyEl = bodyEl;
    this.tabsEl = tabsEl;
    this.getLang = getLang;
    this.getFourColor = getFourColor;
    this.onStartTutorial = onStartTutorial;
    this.onClose = onClose;
    this.activeTab = 'basics';
  }

  open(tab = 'basics') {
    this.activeTab = tab;
    this.render();
    this.modalEl.classList.add('open');
  }

  close() {
    const wasOpen = this.modalEl.classList.contains('open');
    this.modalEl.classList.remove('open');
    if (wasOpen && this.onClose) this.onClose();
  }

  isOpen() {
    return this.modalEl.classList.contains('open');
  }

  render() {
    const lang = this.getLang();
    const tabs = GUIDE_TABS[lang] || GUIDE_TABS.en;

    this.tabsEl.innerHTML = '';
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = this.activeTab === tab.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      btn.className = `guide-tab ${isSelected ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }

    this.bodyEl.innerHTML = '';
    switch (this.activeTab) {
      case 'basics':
        this.renderBasics(lang);
        break;
      case 'scoring':
        this.renderScoring(lang);
        break;
      case 'tactics':
        this.renderTactics(lang);
        break;
      case 'glossary':
        this.renderGlossary(lang);
        break;
    }
  }

  renderBasics(lang) {
    const isKo = lang === 'ko';
    const fc = this.getFourColor();
    const wrap = document.createElement('div');
    wrap.className = 'guide-section';
    wrap.innerHTML = isKo
      ? `
        <h3>휘스트란 무엇인가요?</h3>
        <p>휘스트는 18세기 영국에서 완성되어 브리지, 스페이드, 하트, 마이티의 원형이 된 <strong>4인용 정통 파트너십 트릭 테이킹 게임</strong>입니다. 경매나 복잡한 예외 없이 오직 카드 수읽기와 파트너 호흡으로 승부합니다.</p>
        <div class="guide-grid-2">
          <div class="guide-box accent-gold">
            <h4>고정 2 대 2 파트너십</h4>
            <p>마주 앉은 남(나)과 북(미나)이 한 팀, 서(준호)와 동(태현)이 상대 팀입니다. 두 사람이 따낸 트릭을 합산합니다.</p>
          </div>
          <div class="guide-box accent-jade">
            <h4>딜러 공개 카드로 트럼프 결정</h4>
            <p>52장을 13장씩 나누고 딜러의 마지막 13번째 카드를 앞면으로 공개합니다. 그 무늬가 이번 판의 <strong>트럼프</strong>가 되며, 1트릭에 딜러가 낼 때까지 공개 상태를 유지합니다.</p>
          </div>
        </div>
        <h3>트릭 승패 규칙 및 카드 서열</h3>
        <p>선공 무늬가 있다면 반드시 같은 무늬를 내야 합니다. 해당 무늬가 없을 때만 <strong>트럼프로 제압(러프)</strong>하거나 다른 카드를 버릴 수 있습니다. 트럼프 중 가장 높은 카드가 이기며, 트럼프가 없으면 선공 무늬의 최고 카드가 이깁니다.</p>
        <div class="guide-box accent-gold">
          <h4>무늬별 카드 서열 (높은 순 → 낮은 순)</h4>
          <p><strong>J는 10보다 강합니다.</strong> 모든 무늬에서 <strong>A &gt; K &gt; Q &gt; J &gt; 10 &gt; 9 &gt; 8 &gt; 7 &gt; 6 &gt; 5 &gt; 4 &gt; 3 &gt; 2</strong> 순서이며, 상위 4장(A, K, Q, J)을 <strong>아너(Honors)</strong>라고 부릅니다.</p>
          <div class="rank-ladder" aria-label="카드 서열 A부터 2까지">
            <span class="rank-chip is-honor">A</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">K</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">Q</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">J</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">10</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">9</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">8</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">7</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">6</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">5</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">4</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">3</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">2</span>
          </div>
        </div>
        <div class="guide-card-strip" id="guide-trump-strip"></div>
        <div class="guide-cta-bar">
          <span>한 판 직접 해보면 규칙과 템포가 바로 익혀집니다.</span>
          <button type="button" class="btn btn-gold" id="guide-launch-tut">2분 튜토리얼 시작</button>
        </div>
      `
      : `
        <h3>What Is Classic Whist?</h3>
        <p>Whist is the timeless <strong>4-player partnership trick-taking game</strong> that inspired Bridge, Spades, Hearts, and Mighty. With no bidding overhead, every decision is pure card reading and teamwork.</p>
        <div class="guide-grid-2">
          <div class="guide-box accent-gold">
            <h4>Fixed 2 vs. 2 Partnerships</h4>
            <p>South (You) and North (Mina) sit across the table as partners against West (Junho) and East (Taehyun). Partners pool all captured tricks.</p>
          </div>
          <div class="guide-box accent-jade">
            <h4>Turned-Up Trump</h4>
            <p>Deal all 52 cards (13 each). The dealer's final card turns face-up to set the <strong>Trump suit</strong> and stays visible until the dealer plays to Trick 1.</p>
          </div>
        </div>
        <h3>Winning a Trick &amp; Card Ranks</h3>
        <p>You must follow the led suit if you hold it. When void, you may ruff with a <strong>Trump</strong> or discard any card. The highest Trump wins; otherwise the highest card of the led suit wins.</p>
        <div class="guide-box accent-gold">
          <h4>Card Rank Order (Highest to Lowest)</h4>
          <p><strong>J is stronger than 10.</strong> In every suit, cards rank <strong>A &gt; K &gt; Q &gt; J &gt; 10 &gt; 9 &gt; 8 &gt; 7 &gt; 6 &gt; 5 &gt; 4 &gt; 3 &gt; 2</strong>. The top four cards (A, K, Q, J) are called <strong>Honors</strong>.</p>
          <div class="rank-ladder" aria-label="Card ranks from Ace to 2">
            <span class="rank-chip is-honor">A</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">K</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">Q</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip is-honor">J</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">10</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">9</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">8</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">7</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">6</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">5</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">4</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">3</span><span class="rank-sep">&gt;</span>
            <span class="rank-chip">2</span>
          </div>
        </div>
        <div class="guide-card-strip" id="guide-trump-strip"></div>
        <div class="guide-cta-bar">
          <span>Fastest way to learn: play our curated 2-minute tutorial hand.</span>
          <button type="button" class="btn btn-gold" id="guide-launch-tut">Start 2-Min Tutorial</button>
        </div>
      `;

    this.bodyEl.appendChild(wrap);
    const strip = wrap.querySelector('#guide-trump-strip');
    const samples = [
      { id: SUIT_HEARTS * 13 + 12, note: isKo ? '트럼프 A (최강)' : 'Trump A (Best)' },
      { id: SUIT_HEARTS * 13 + 0, note: isKo ? '트럼프 2 (제압 승리)' : 'Trump 2 (Ruffs)' },
      { id: SUIT_SPADES * 13 + 12, note: isKo ? '선공 A' : 'Lead Ace' },
      { id: SUIT_SPADES * 13 + 11, note: isKo ? '선공 K' : 'Lead King' },
    ];
    for (const sc of samples) {
      const col = document.createElement('div');
      col.className = 'guide-card-col';
      col.appendChild(
        createCardElement(sc.id, {
          trump: SUIT_HEARTS,
          showBadges: true,
          fourColor: fc,
          lang,
          size: 'guide',
        })
      );
      const cap = document.createElement('span');
      cap.className = `guide-card-cap ${Math.floor(sc.id / 13) === SUIT_HEARTS ? 'cap-gold' : 'cap-muted'}`;
      cap.textContent = sc.note;
      col.appendChild(cap);
      strip.appendChild(col);
    }

    wrap.querySelector('#guide-launch-tut')?.addEventListener('click', () => {
      this.close();
      this.onStartTutorial();
    });
  }

  renderScoring(lang) {
    const isKo = lang === 'ko';
    const wrap = document.createElement('div');
    wrap.className = 'guide-section';
    wrap.innerHTML = isKo
      ? `
        <h3>북(Book)과 트릭 점수</h3>
        <ol class="guide-steps">
          <li><strong>6트릭 = 북(Book):</strong> 한 판의 13트릭 중 처음 6트릭은 기본 몫인 <em>북</em>입니다.</li>
          <li><strong>7트릭 이상부터 득점:</strong> 7트릭을 넘긴 팀이 <code>획득 트릭 − 6</code>점을 얻습니다. 예를 들어 9트릭을 따면 3점을 얻습니다.</li>
          <li><strong>게임과 러버:</strong> 먼저 목표 점수(기본 <strong>5점</strong>, 설정에서 5/7/10 선택 가능)에 도달한 팀이 1게임을 이기며, <strong>2게임</strong>을 먼저 이기면 1러버를 완성합니다.</li>
          <li><strong>선택 규칙 아너(Honors):</strong> 설정에서 아너를 켜면 트럼프 A, K, Q, J 중 3장을 잡은 팀에 +2점, 4장 모두 잡은 팀에 +4점이 주어집니다. 트릭 점수를 먼저 계산하며, 목표 1점 앞(예: 5점 게임의 4점)에서는 아너만으로 게임 승점을 채울 수 없습니다.</li>
        </ol>
        <div class="guide-box accent-gold">
          <h4>테이블 위 지그재그 트릭 묶음</h4>
          <p>실제 카드 테이블처럼 각 플레이어가 따낸 트릭이 자리 앞에 지그재그 모양으로 쌓입니다. 팀 합계가 6트릭을 넘어 득점 구간에 들어가면 금색 테두리가 켜집니다.</p>
        </div>
      `
      : `
        <h3>The Book, Games, and Rubbers</h3>
        <ol class="guide-steps">
          <li><strong>The Book (6 Tricks):</strong> The first 6 tricks of a 13-trick hand form the <em>book</em> and score 0 points.</li>
          <li><strong>Odd Tricks Score:</strong> The partnership winning 7 or more tricks scores <code>Tricks Won − 6</code> points (1 to 7 points per hand).</li>
          <li><strong>Game &amp; Rubber:</strong> First partnership to the Game Target (default <strong>5 points</strong>; 5, 7, or 10 in Settings) wins a Game. Winning <strong>2 Games</strong> wins the Rubber.</li>
          <li><strong>Optional Honors:</strong> Enable Classic Honors in Settings to award +2 points for holding 3 of the 4 trump honors (A, K, Q, J) or +4 for all 4. Under classic English Whist law, tricks count before honors, and honors alone cannot win the final point when one point shy of Game.</li>
        </ol>
        <div class="guide-box accent-gold">
          <h4>Tabletop Zig-Zag Trick Stacks</h4>
          <p>Just like live tabletop play, every won trick stacks face-down in an alternating zig-zag book in front of its winner. Tricks past the 6-trick book glow gold so you can read the score at a glance.</p>
        </div>
      `;
    this.bodyEl.appendChild(wrap);
  }

  renderTactics(lang) {
    const isKo = lang === 'ko';
    const wrap = document.createElement('div');
    wrap.className = 'guide-section';
    wrap.innerHTML = isKo
      ? `
        <h3>정통 휘스트 6대 기본 원칙</h3>
        <div class="tactics-list">
          <div class="tactic-card">
            <h4>1. 세컨드 핸드 로우 &amp; 아너 커버</h4>
            <p>두 번째 순서에서는 낮게 내어 높은 카드를 아끼는 것이 정석입니다. 단, 선공이 Q나 J 같은 아너를 냈고 바로 위 아너(K, A)를 쥐고 있다면 덮어씌워(커버) 4번 자리의 공짜 승리를 막습니다.</p>
          </div>
          <div class="tactic-card">
            <h4>2. 서드 핸드 하이 (세 번째는 높게)</h4>
            <p>파트너가 선공했을 때 세 번째 순서에서는 보유한 가장 높은 카드로 압박해 4번 자리의 높은 카드를 빼냅니다. 연속 카드(예: K, Q, J)가 있다면 가장 낮은 J를 내어 파트너에게 상위 카드 보유를 알립니다.</p>
          </div>
          <div class="tactic-card">
            <h4>3. 긴 무늬에서는 4번째 높은 카드 선공</h4>
            <p>연속된 아너(K, Q 등)가 없는 4장 이상의 일반 무늬를 열 때는 전통 캐번디시 정석대로 위에서 4번째 카드를 선공해 긴 무늬를 알리고 상위 카드를 보존합니다.</p>
          </div>
          <div class="tactic-card">
            <h4>4. 트럼프가 5장 이상이면 먼저 뽑고, 파트너 무늬로 돌려주세요</h4>
            <p>트럼프를 5장 이상 잡았다면 초반에 상대 트럼프를 먼저 뺍니다. 파트너가 처음 연 일반 무늬는 가장 긴 무늬일 가능성이 높으므로 선공을 잡았을 때 돌려주면 후반 카드가 살아납니다.</p>
          </div>
          <div class="tactic-card">
            <h4>5. 딜러의 공개 카드와 트럼프 장수를 기억하세요</h4>
            <p>1트릭에 공개된 딜러의 트럼프 카드는 나올 때까지 딜러 손에 있습니다. 상대가 특정 무늬를 못 따라 냈다면 빈 무늬(보이드)이므로 그 무늬 선공을 피하세요.</p>
          </div>
          <div class="tactic-card">
            <h4>6. 파트너 신호(하이-로우)와 전략적 덕킹</h4>
            <p>일반 무늬를 낮게 따라 낼 때 높은 숫자 다음 낮은 숫자(예: 6 다음 3)를 순서대로 내면 파트너에게 트럼프 선공을 요청하는 신호입니다. 반대로 버릴 때 2~6은 약세, 7~10은 강세를 뜻하며, A 같은 최상위 카드를 일부러 아껴 넘기는 덕킹(양보)으로 주도권을 지킬 수 있습니다.</p>
          </div>
        </div>
      `
      : `
        <h3>Six Classic Whist Principles</h3>
        <div class="tactics-list">
          <div class="tactic-card">
            <h4>1. Second Hand Low &amp; Cover an Honor</h4>
            <p>Play low in second seat by default to keep your Aces and Kings behind the leader. Exception: when an opponent leads an honor like Q or J, cover with a higher honor to promote your partner’s cards.</p>
          </div>
          <div class="tactic-card">
            <h4>2. Third Hand High (Bottom of Equals)</h4>
            <p>When your partner leads, play high in third seat to force out fourth seat’s top card. From touching equals (K, Q, J), play the lowest equal (J) to signal the higher cards to partner.</p>
          </div>
          <div class="tactic-card">
            <h4>3. Fourth-Best from Long Suits</h4>
            <p>Without touching top honors (like K, Q), Cavendish Whist leads the fourth-highest card of a 4+ card plain suit to establish length while preserving tenaces like A, Q.</p>
          </div>
          <div class="tactic-card">
            <h4>4. Draw Trumps with 5+ &amp; Return Partner’s Suit</h4>
            <p>With five or more trumps, draw enemy trumps early so your long suits cash safely. Returning your partner’s opening plain-suit lead helps clear their best suit.</p>
          </div>
          <div class="tactic-card">
            <h4>5. Track the Turn-Up Card &amp; Voids</h4>
            <p>Everyone sees the dealer’s turned-up trump on Trick 1. Track when it falls, count remaining trumps, and avoid leading suits where an opponent already showed void.</p>
          </div>
          <div class="tactic-card">
            <h4>6. Partner Signals (High-Low Echo) &amp; Ducking</h4>
            <p>Following a plain suit high-then-low with spot cards (e.g. 6 then 3) is the classic “Peter” calling for partner to lead trumps. Discarding 2–6 warns of weakness while 7–10 hints strength, and strategically ducking an Ace preserves late-hand suit control.</p>
          </div>
        </div>
      `;
    this.bodyEl.appendChild(wrap);
  }

  renderGlossary(lang) {
    const isKo = lang === 'ko';
    const rows = [
      ['Trump', '트럼프', isKo ? '딜러의 마지막 공개 카드로 정해진 으뜸 무늬' : 'Suit set by the dealer’s turned-up 13th card'],
      ['Turn-Up', '공개 카드', isKo ? '1트릭에 딜러 앞에 공개되는 트럼프 결정 카드' : 'Dealer’s 13th card shown face-up during Trick 1'],
      ['Book', '북 (6트릭)', isKo ? '득점 기준이 되는 기본 6트릭' : 'First 6 tricks won by a team (tricks above 6 score)'],
      ['Odd Trick', '오드 트릭', isKo ? '7번째 트릭, 1점의 시작점' : 'The 7th trick, worth the first point'],
      ['Ruff', '러프 (트럼프 제압)', isKo ? '선공 무늬가 없을 때 트럼프로 트릭을 따는 수' : 'Playing a trump when void in the led suit'],
      ['Honors', '아너', isKo ? '트럼프 A, K, Q, J (선택 규칙 +2 / +4점)' : 'Trump A, K, Q, J (optional +2 or +4 bonus)'],
      ['Rubber', '러버', isKo ? '목표 점수 게임을 먼저 2번 이기는 매치 단위' : 'Best-of-three match (first to win 2 Games)'],
      ['Eldest Hand', '첫 선공', isKo ? '딜러 왼쪽에서 1트릭을 여는 플레이어' : 'Player to the dealer’s left who leads Trick 1'],
      ['Peter / Echo', '하이-로우 신호', isKo ? '일반 무늬에 높은 숫자 다음 낮은 숫자로 트럼프 요청' : 'High-then-low plain follow signaling partner to lead trumps'],
      ['Duck', '덕킹 (양보)', isKo ? '최상위 카드를 아끼고 낮게 내어 주도권을 유지하는 수' : 'Intentionally losing a trick to preserve a high winner or control'],
    ];
    const wrap = document.createElement('div');
    wrap.className = 'guide-section';
    wrap.innerHTML = `
      <h3>${isKo ? '휘스트 영한 용어 사전' : 'English ↔ Korean Whist Glossary'}</h3>
      <table class="glossary-table">
        <thead>
          <tr>
            <th>English</th>
            <th>한국어</th>
            <th>${isKo ? '의미' : 'Meaning'}</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(([en, ko, desc]) => `<tr><td><strong>${en}</strong></td><td>${ko}</td><td>${desc}</td></tr>`).join('')}
        </tbody>
      </table>
    `;
    this.bodyEl.appendChild(wrap);
  }
}

export function renderCardTracker(containerEl, state, lang, fourColor) {
  if (!state) return;
  const played = new Set();
  for (const tr of state.completedTricks || []) {
    for (const pl of tr.plays || []) played.add(pl.card);
  }
  for (const pl of state.currentTrick || []) played.add(pl.card);

  const myHand = new Set(state.hands?.[0] || []);
  let remainingTrumps = 0;
  for (let r = 0; r < 13; r++) {
    const c = state.trumpSuit * 13 + r;
    if (!played.has(c)) remainingTrumps++;
  }

  const suitsHtml = [SUIT_SPADES, SUIT_HEARTS, SUIT_CLUBS, SUIT_DIAMONDS]
    .map((s) => {
      const chips = [];
      for (let r = 12; r >= 0; r--) {
        const c = s * 13 + r;
        const cls = [
          't-chip',
          played.has(c) ? 'is-played' : '',
          myHand.has(c) ? 'is-mine' : '',
          c === state.turnUpCard && !played.has(c) ? 'is-turnup' : '',
          s === state.trumpSuit && r >= 9 ? 'is-honor' : '',
        ]
          .filter(Boolean)
          .join(' ');
        chips.push(`<span class="${cls}">${RANK_LABELS[r]}</span>`);
      }
      const suitCls = fourColor
        ? ['s-spade', 's-diamond-4c', 's-heart', 's-club-4c'][s]
        : ['s-spade', 's-diamond', 's-heart', 's-club'][s];
      const tMark = state.trumpSuit === s ? `<em class="tracker-g-tag">T</em>` : '';
      return `
        <div class="tracker-row">
          <span class="tracker-suit ${suitCls}">${SUIT_SYMBOLS[s]}${tMark}</span>
          <div class="tracker-chips">${chips.join('')}</div>
        </div>
      `;
    })
    .join('');

  containerEl.innerHTML = `
    <div class="tracker-head">
      <div>
        <h4>${t(lang, 'trackerTitle')}</h4>
        <p>${t(lang, 'trackerSub')}</p>
      </div>
      <div class="tracker-stats">
        <span class="tracker-stat">${t(lang, 'trackerRemainingTrumps', { suit: state.trumpSuit, n: remainingTrumps })}</span>
        <span class="tracker-stat">${t(lang, 'trackerTurnUp', { card: state.turnUpCard })}</span>
      </div>
    </div>
    <div class="tracker-grid">${suitsHtml}</div>
  `;
}
