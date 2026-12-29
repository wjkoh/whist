// Whist — 4-Tab Visual Guide & 52-Card Memory Tracker

import {
  SUIT_SPADES,
  SUIT_DIAMONDS,
  SUIT_HEARTS,
  SUIT_CLUBS,
  SUIT_SYMBOLS,
  RANK_LABELS,
  createCardElement,
} from './cards-svg.js?v=20261228j';
import { buildSetRingSvg, pixelTrophySvg } from './score-icons.js?v=20261228j';
import { t } from '../i18n.js?v=20261228j';

const GUIDE_TABS = {
  en: [
    { id: 'basics', label: '1. Basics (60s)' },
    { id: 'scoring', label: '2. Scoring & Match' },
    { id: 'tactics', label: '3. Classic Tactics' },
    { id: 'glossary', label: '4. Glossary' },
  ],
  ko: [
    { id: 'basics', label: '1. 60초 핵심' },
    { id: 'scoring', label: '2. 점수 및 매치' },
    { id: 'tactics', label: '3. 정통 전략' },
    { id: 'glossary', label: '4. 용어 사전' },
  ],
};

export class GuideController {
  constructor(modalEl, bodyEl, tabsEl, { getLang, getFourColor, onStartTutorial, onClose, onTabChange }) {
    this.modalEl = modalEl;
    this.bodyEl = bodyEl;
    this.tabsEl = tabsEl;
    this.getLang = getLang;
    this.getFourColor = getFourColor;
    this.onStartTutorial = onStartTutorial;
    this.onClose = onClose;
    this.onTabChange = onTabChange;
    this.activeTab = 'basics';
    this.scrollSpyLockUntil = 0;

    this.modalEl.addEventListener(
      'scroll',
      () => {
        if (!this.isOpen() || Date.now() < this.scrollSpyLockUntil) return;
        this.syncActiveTocFromScroll();
      },
      { passive: true }
    );
  }

  open(tab = 'basics') {
    const valid = GUIDE_TABS.en.some((x) => x.id === tab) ? tab : 'basics';
    this.activeTab = valid;
    this.render();
    this.modalEl.classList.add('open');
    if (valid === 'basics') {
      this.modalEl.scrollTop = 0;
    } else {
      requestAnimationFrame(() => this.scrollToSection(valid, { instant: true }));
    }
  }

  close({ silent = false } = {}) {
    const wasOpen = this.modalEl.classList.contains('open');
    this.modalEl.classList.remove('open');
    if (wasOpen && !silent && this.onClose) this.onClose();
  }

  isOpen() {
    return this.modalEl.classList.contains('open');
  }

  setActiveTocButton(sectionId) {
    this.activeTab = sectionId;
    this.tabsEl.querySelectorAll('.guide-tab').forEach((btn) => {
      const isActive = btn.dataset.sec === sectionId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'true' : 'false');
    });
  }

  scrollToSection(sectionId, { instant = false } = {}) {
    const target = this.bodyEl.querySelector(`#guide-sec-${sectionId}`);
    if (!target) return;
    const bar = document.getElementById('guide-sticky-bar');
    const barH = bar ? bar.getBoundingClientRect().height : 92;
    const top = Math.max(0, target.offsetTop - barH - 12);
    this.scrollSpyLockUntil = Date.now() + (instant ? 120 : 450);
    this.setActiveTocButton(sectionId);
    this.modalEl.scrollTo({ top, behavior: instant ? 'auto' : 'smooth' });
  }

  syncActiveTocFromScroll() {
    const bar = document.getElementById('guide-sticky-bar');
    const barH = bar ? bar.getBoundingClientRect().height : 92;
    const probeY = this.modalEl.scrollTop + barH + 36;
    let current = GUIDE_TABS.en[0].id;
    for (const tab of GUIDE_TABS.en) {
      const sec = this.bodyEl.querySelector(`#guide-sec-${tab.id}`);
      if (sec && sec.offsetTop <= probeY) {
        current = tab.id;
      }
    }
    if (current !== this.activeTab) {
      this.setActiveTocButton(current);
    }
  }

  render() {
    const lang = this.getLang();
    const isKo = lang === 'ko';
    const tabs = GUIDE_TABS[lang] || GUIDE_TABS.en;

    this.tabsEl.innerHTML = '';
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isSelected = this.activeTab === tab.id;
      btn.dataset.sec = tab.id;
      btn.setAttribute('aria-current', isSelected ? 'true' : 'false');
      btn.className = `guide-tab ${isSelected ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        this.scrollToSection(tab.id);
        if (this.onTabChange) this.onTabChange(tab.id);
      });
      this.tabsEl.appendChild(btn);
    }

    this.bodyEl.innerHTML = '';

    // Printable Offline Kit Card at top of Guide
    const pdfHref = isKo ? './assets/whist-offline-kit-ko.pdf' : './assets/whist-offline-kit-en.pdf';
    const pdfFile = isKo ? 'whist-offline-kit-ko.pdf' : 'whist-offline-kit-en.pdf';
    const kitBanner = document.createElement('div');
    kitBanner.className = 'guide-print-banner';
    kitBanner.innerHTML = isKo
      ? `
        <div class="gpb-copy">
          <strong>실제 카드로 오프라인 플레이</strong>
          <span>준비물, 진행 순서, 2라운드 예시 시나리오, 4매치 인쇄용 점수판이 담긴 2페이지 흑백 인쇄 PDF입니다.</span>
        </div>
        <div class="gpb-actions">
          <a class="btn btn-gold btn-sm" href="${pdfHref}" target="_blank" rel="noopener noreferrer">${t(lang, 'btnPrintPdf')}</a>
          <a class="btn btn-secondary btn-sm" href="${pdfHref}" download="${pdfFile}">${t(lang, 'btnDownloadPdf')}</a>
        </div>
      `
      : `
        <div class="gpb-copy">
          <strong>Play Offline with a Real Deck</strong>
          <span>2-page print-friendly US Letter PDF with what you need, step-by-step tabletop rules, a worked example, and a 4-match scorecard.</span>
        </div>
        <div class="gpb-actions">
          <a class="btn btn-gold btn-sm" href="${pdfHref}" target="_blank" rel="noopener noreferrer">${t(lang, 'btnPrintPdf')}</a>
          <a class="btn btn-secondary btn-sm" href="${pdfHref}" download="${pdfFile}">${t(lang, 'btnDownloadPdf')}</a>
        </div>
      `;
    this.bodyEl.appendChild(kitBanner);

    // Render all 4 sections sequentially as one continuous readable webpage
    this.renderBasics(lang);
    this.renderScoring(lang);
    this.renderTactics(lang);
    this.renderGlossary(lang);
  }

  renderBasics(lang) {
    const isKo = lang === 'ko';
    const fc = this.getFourColor();
    const wrap = document.createElement('section');
    wrap.id = 'guide-sec-basics';
    wrap.className = 'guide-section guide-doc-section';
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
          <span>Fastest way to learn: play our curated 2-minute tutorial round.</span>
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
    const wrap = document.createElement('section');
    wrap.id = 'guide-sec-scoring';
    wrap.className = 'guide-section guide-doc-section';
    const trophySvg = pixelTrophySvg(18);
    const ring2of5 = buildSetRingSvg({ filled: 2, total: 5, won: false, team: 'us', size: 22 });
    const ringWon = buildSetRingSvg({ won: true, total: 5, team: 'us', size: 22 });
    const ladderHtml = isKo
      ? `
        <div class="guide-scoring-ladder">
          <div class="gsl-step">
            <div class="gsl-ico"><i class="lg-ico-trick" style="background:var(--jade-bright);border-color:#d7fff9"></i><i class="lg-ico-trick"></i></div>
            <strong>1. 7트릭+ 득점</strong>
            <span>13트릭 중 처음 6트릭은 기본(0점). 7번째 금색 트릭부터 점수가 쌓입니다.</span>
          </div>
          <div class="gsl-step">
            <div class="gsl-ico">${ring2of5}</div>
            <strong>2. 점수 (1/5 링)</strong>
            <span>획득 트릭 − 6 = 획득 점수. 1점마다 세트 링이 1칸씩 채워집니다.</span>
          </div>
          <div class="gsl-step">
            <div class="gsl-ico">${ringWon}</div>
            <strong>3. 세트 (별 완성)</strong>
            <span>목표 점수(기본 5점)로 링을 모두 채우면 1세트(★) 획득!</span>
          </div>
          <div class="gsl-step is-gold">
            <div class="gsl-ico" style="color:var(--amber-bright)">${trophySvg}</div>
            <strong>4. 매치 승리</strong>
            <span>먼저 2세트(★★)를 따내면 최종 매치 승리!</span>
          </div>
        </div>
      `
      : `
        <div class="guide-scoring-ladder">
          <div class="gsl-step">
            <div class="gsl-ico"><i class="lg-ico-trick" style="background:var(--jade-bright);border-color:#d7fff9"></i><i class="lg-ico-trick"></i></div>
            <strong>1. 7+ Tricks</strong>
            <span>First 6 of 13 tricks score 0. Tricks 7–13 glow gold and score.</span>
          </div>
          <div class="gsl-step">
            <div class="gsl-ico">${ring2of5}</div>
            <strong>2. Points (1/5 Ring)</strong>
            <span>Tricks − 6 = points. Each point lights one slice around your Set Star.</span>
          </div>
          <div class="gsl-step">
            <div class="gsl-ico">${ringWon}</div>
            <strong>3. Set (Full Star)</strong>
            <span>Fill all 5 slices (5, 7, or 10 in Settings) to ignite 1 Set Star.</span>
          </div>
          <div class="gsl-step is-gold">
            <div class="gsl-ico" style="color:var(--amber-bright)">${trophySvg}</div>
            <strong>4. Match Win</strong>
            <span>First team to ignite 2 Set Stars wins the Best-of-3 Match!</span>
          </div>
        </div>
      `;
    wrap.innerHTML = isKo
      ? `
        <h3>점수 및 매치 규칙</h3>
        ${ladderHtml}
        <ol class="guide-steps">
          <li><strong>기본 6트릭:</strong> 한 라운드 13트릭 중 처음 6트릭은 점수가 없습니다.</li>
          <li><strong>7트릭 이상부터 득점:</strong> 7트릭을 넘긴 팀이 <code>획득 트릭 − 6</code>점을 얻습니다. 예: 8트릭이면 +2점으로 세트 링 2칸이 채워집니다.</li>
          <li><strong>세트와 매치:</strong> 목표 점수(기본 <strong>5점</strong>, 설정에서 5/7/10 선택 가능)에 먼저 도달해 링을 채우면 1세트(★)를 얻고, 양 팀 점수는 0점으로 초기화되어 다음 세트를 시작합니다. 먼저 <strong>2세트(★★)</strong>를 따면 매치 승리입니다.</li>
          <li><strong>선택 규칙 아너(Honors):</strong> 설정에서 아너를 켜면 트럼프 A, K, Q, J 중 3장을 잡은 팀에 +2점, 4장 모두 잡은 팀에 +4점이 주어집니다. 트릭 점수를 먼저 계산하며, 목표 1점 앞에서는 아너만으로 세트 승점을 채울 수 없습니다.</li>
        </ol>
        <div class="guide-box accent-jade">
          <h4>전통 휘스트 용어 안내</h4>
          <p>18세기 영국 정통 휘스트 규칙에서는 기본 6트릭을 <strong>북(Book)</strong>, 5점 1세트를 <strong>게임(Game)</strong>, 2세트 선취 매치를 <strong>러버(Rubber)</strong>라고 부릅니다.</p>
        </div>
        <div class="guide-box accent-gold">
          <h4>테이블 위 지그재그 트릭 묶음</h4>
          <p>실제 카드 테이블처럼 각 플레이어가 따낸 트릭이 자리 앞에 지그재그 모양으로 쌓입니다. 팀 합계가 6트릭을 넘어 득점 구간에 들어가면 금색 테두리가 켜집니다.</p>
        </div>
      `
      : `
        <h3>Scoring &amp; Match Rules</h3>
        ${ladderHtml}
        <ol class="guide-steps">
          <li><strong>6-Trick Baseline:</strong> The first 6 tricks of a 13-trick round score 0 points.</li>
          <li><strong>7+ Tricks Score:</strong> The partnership winning 7 or more tricks scores <code>Tricks Won − 6</code> points (1 to 7 points per round). Each point fills one slice of your active Set ring.</li>
          <li><strong>Sets &amp; Match:</strong> Fill the full ring (default <strong>5 points</strong>; 5, 7, or 10 in Settings) to light up a Set Star; both teams then reset to 0 points for the next Set. First partnership to win <strong>2 Sets</strong> wins the Match.</li>
          <li><strong>Optional Honors:</strong> Enable Classic Honors in Settings to award +2 points for holding 3 of the 4 trump honors (A, K, Q, J) or +4 for all 4. Under classic Whist law, tricks count before honors, and honors alone cannot win the final point when one point shy of a Set.</li>
        </ol>
        <div class="guide-box accent-jade">
          <h4>Traditional Whist Terms</h4>
          <p>In classic 18th-century English Whist, the 6-trick baseline is called the <strong>Book</strong>, a 5-point Set is called a <strong>Game</strong>, and a Best-of-3 Match is called a <strong>Rubber</strong>.</p>
        </div>
        <div class="guide-box accent-gold">
          <h4>Tabletop Zig-Zag Trick Stacks</h4>
          <p>Just like live tabletop play, every won trick stacks face-down in an alternating zig-zag book in front of its winner. Tricks past 6 glow gold so you can read the score at a glance.</p>
        </div>
      `;
    this.bodyEl.appendChild(wrap);
  }

  renderTactics(lang) {
    const isKo = lang === 'ko';
    const wrap = document.createElement('section');
    wrap.id = 'guide-sec-tactics';
    wrap.className = 'guide-section guide-doc-section';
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
            <p>Following a plain suit high-then-low with spot cards (e.g. 6 then 3) is the classic “Peter” calling for partner to lead trumps. Discarding 2–6 warns of weakness while 7–10 hints strength, and strategically ducking an Ace preserves late-round suit control.</p>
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
      ['Set (Game)', '세트 (게임)', isKo ? '목표 점수(기본 5점)를 먼저 모아 완성하는 매치 단위' : 'First team to reach the target points (default 5) wins 1 Set'],
      ['Match (Rubber)', '매치 (러버)', isKo ? '먼저 2세트를 이겨 최종 승리하는 3판 2선승 매치 단위' : 'Best-of-three match (first to win 2 Sets, traditionally called Games)'],
      ['Eldest Hand', '첫 선공', isKo ? '딜러 왼쪽에서 1트릭을 여는 플레이어' : 'Player to the dealer’s left who leads Trick 1'],
      ['Peter / Echo', '하이-로우 신호', isKo ? '일반 무늬에 높은 숫자 다음 낮은 숫자로 트럼프 요청' : 'High-then-low plain follow signaling partner to lead trumps'],
      ['Duck', '덕킹 (양보)', isKo ? '최상위 카드를 아끼고 낮게 내어 주도권을 유지하는 수' : 'Intentionally losing a trick to preserve a high winner or control'],
    ];
    const wrap = document.createElement('section');
    wrap.id = 'guide-sec-glossary';
    wrap.className = 'guide-section guide-doc-section';
    wrap.innerHTML = `
      <h3>${isKo ? '휘스트 용어 사전' : 'Whist Glossary'}</h3>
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
