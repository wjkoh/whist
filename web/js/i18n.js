// Whist — English (default) & Korean (한국어) Localization Dictionary
import { SUIT_SYMBOLS, formatCardText } from './ui/cards-svg.js';

export const SUIT_NAMES = {
  en: ['Spades', 'Diamonds', 'Hearts', 'Clubs'],
  ko: ['스페이드', '다이아몬드', '하트', '클로버'],
};

export const SEAT_NAMES = {
  en: ['You', 'Junho', 'Mina', 'Taehyun'],
  ko: ['나', '준호', '미나', '태현'],
};

export const SEAT_DIRS = {
  en: ['South', 'West', 'North', 'East'],
  ko: ['남', '서', '북', '동'],
};

export const STRINGS = {
  en: {
    loadingWasm: 'Starting Go WebAssembly AI engine…',
    titleBrand: 'Home',
    titleLang: 'Switch language',
    titleBgm: 'Toggle music',
    titleSound: 'Toggle sound',
    titleSettings: 'Settings',
    guideModalTitle: 'Whist Visual Guide',

    btnGuide: 'Guide',
    btnTracker: 'Cards',
    btnCoach: 'AI Coach',
    btnNewHand: 'New Hand',
    btnQuickPlay: 'Play a Match',
    btnClose: 'Close',

    // Welcome modal
    welcomeEyebrow: 'CLASSIC 4-PLAYER PARTNERSHIP CARD GAME',
    welcomeTitle: 'Whist',
    welcomeLead:
      'Team up with Partner Mina across the table, read the turned-up trump, count books past 6 tricks, and race to 5 points against Go WebAssembly AI bots.',
    welcomeCard1Title: '2-Min Guided Tutorial',
    welcomeCard1Desc: 'Play a curated 13-trick hand learning trump drawing, third-hand high, ruffing, and book scoring.',
    welcomeCard2Title: 'Jump into a Table',
    welcomeCard2Desc: 'Play classic 2 vs. 2 Whist immediately with live legality hints and an on-demand AI Coach.',
    welcomeCard3Title: 'Visual Rulebook',
    welcomeCard3Desc: 'Learn book and rubber scoring, classic partnership tactics, and English/Korean terminology.',
    welcomeDifficulty: 'Bot Strength',

    diffAdaptive: 'Adaptive',
    diffCasual: 'Casual',
    diffClub: 'Club',
    diffMaster: 'Master',

    // Adaptive AI Tiers & Visual Scaling
    tierRookie: 'Rookie',
    tierParlor: 'Parlor',
    tierClub: 'Club',
    tierMaster: 'Master',
    tierGrandmaster: 'Grandmaster',
    aiModeAdaptive: 'ADAPTIVE AI',
    aiModeLocked: 'FIXED AI',
    aiLevelTag: '{tier} LV.{lvl}',
    aiAdaptTitle: 'AI Intelligence Scaled',
    aiAdaptUp: 'You took the hand. Bots sharpened their search for the next deal.',
    aiAdaptDown: 'Opponents took the hand. Bots eased off slightly so you can regroup.',
    aiAdaptMax: 'Bots are already at peak Grandmaster strength (LV.100).',
    aiAdaptMin: 'Bots are already at entry Rookie strength (LV.0).',
    aiAdaptTierUp: 'TIER UP: {tier}',
    aiAdaptTierDown: 'TIER DOWN: {tier}',
    aiAdaptFixedNote: 'Fixed {tier} mode active. Switch to Adaptive in Settings to auto-scale bots.',

    // HUD & Scoreboard
    roundLabel: 'Hand {n}',
    trickLabel: 'Trick {n}/13',
    trumpLabel: 'Trump',
    turnUpLabel: 'Turn-Up: {card} ({dealer})',
    turnUpPickedUp: 'Dealer: {dealer}',
    teamUs: 'Us (S/N)',
    teamThem: 'Them (W/E)',
    teamUsShort: 'Us',
    teamThemShort: 'Them',
    bookTarget: 'Book 6',
    rolePartner: 'Partner',
    roleDealer: 'Dealer',
    roleOpp: 'Opp',
    tricksCount: '{n}T',
    tricksWonTooltip: '{n} tricks won',
    tricksWonTooltipOne: '1 trick won',
    matchGamesLabel: 'Games',
    matchPtsLabel: 'Pts / {goal}',
    matchRubbersLabel: 'Rubbers',

    // Banners & Hints
    bannerTurnUp: '{dealer} turned up {card}. {suit} is Trump!',
    bannerResumed: 'Resumed Hand {round} · Trick {trick}',
    bannerReset: 'Match reset. Fresh Hand 1 dealt!',
    bannerRuff: '{name} ruffs with {card}!',
    bannerTrickWon: '{name} won Trick {n}',
    bannerGameWonUs: 'You and Mina won the Game!',
    bannerGameWonThem: 'West and East won the Game!',
    bannerRubberWonUs: 'Rubber Victory! You and Mina won 2 Games!',
    bannerRubberWonThem: 'West and East won the Rubber!',

    hintYourLead: 'Your lead. Play any card. {suit} is trump.',
    hintFollowSuit: '{suit} led. Follow suit.',
    hintFollowVoid: 'Void in {suit}. Ruff with {trump} or discard a low card.',
    hintFollowVoidNoTrump: 'Void in {suit}. Discard any card.',
    hintBotThinking: '{name} is thinking…',

    reason_must_follow_suit: 'You must follow the led suit.',

    // Round Summary Modal
    resultUsWon: 'Your Team Wins the Hand!',
    resultThemWon: 'Opponents Win the Hand',
    resultGameBannerUs: 'GAME WON! (+1 Game toward Rubber)',
    resultGameBannerThem: 'OPPONENTS WON THE GAME',
    resultRubberBannerUs: 'RUBBER WON! (2 Games)',
    resultRubberBannerThem: 'OPPONENTS WON THE RUBBER',
    resultTricksSummary: 'Us {us} tricks vs. Them {them} tricks (Book = 6)',
    resultScoreLine: 'Trick points: Us +{usPts} · Them +{themPts}',
    resultHonorsLine: 'Honors ({trump} A-K-Q-J): Us {usH}/4 (+{usHPts}) · Them {themH}/4 (+{themHPts})',
    resultMatchStatus: 'Match: Us {usP}/{goal} pts ({usG}G · {usR}R) · Them {themP}/{goal} pts ({themG}G · {themR}R)',
    resultColPlayer: 'Player',
    resultColTeam: 'Team',
    resultColTricks: 'Tricks',
    btnNextRound: 'Deal Next Hand',

    // Settings Modal
    settingsTitle: 'Table Settings',
    settingDifficulty: 'Bot Strength',
    settingLanguage: 'Language',
    settingSpeed: 'Bot Pace',
    settingGoal: 'Game Target',
    settingHonors: 'Classic Honors Scoring (+2 / +4)',
    settingFourColor: '4-Color Deck (♠ ♥ ♦ ♣)',
    settingBadges: 'Trump Card Badges',
    settingCoach: 'AI Coach Always On',
    settingHintStrip: 'Live Rule Hint Bar',
    settingTwoTap: 'Two-Tap Card Confirm',
    btnPlayConfirm: 'Play {card} · Tap Again',
    coachOn: 'ON',
    coachOff: 'OFF',
    settingCrt: 'CRT Scanlines',
    settingBgm: 'Background Music (Public Domain)',
    settingSound: 'Sound Effects',
    musicCredit: 'Music: Erik Satie & Frédéric Chopin (Public Domain)',
    speedRelaxed: 'Relaxed',
    speedNormal: 'Normal',
    speedBrisk: 'Brisk',
    btnReplayTutorial: 'Replay 2-Min Tutorial',
    btnResetScores: 'Reset Match',
    footerOpenSource: 'Open-Source Go + WebAssembly · GitHub',
    footerAlsoPlay: 'Also play Korean Mighty →',

    // Card Memory Tracker
    trackerTitle: 'Card Memory Tracker',
    trackerSub: 'Played cards fade out. Green = your hand.',
    trackerRemainingTrumps: '{suit} Trumps Left: {n}',
    trackerTurnUp: 'Dealer Turn-Up: {card}',

    // AI Coach Messages
    coachTitle: 'AI Coach',
    coachWinChance: 'Est. Win: {pct}%',
    coach_forced: 'Play {card}: Only legal card.',
    coach_lead_trump_draw: 'Lead {card}: Draw enemy trumps while your side controls trump length.',
    coach_lead_master: 'Lead {card}: Cash your master winner in this suit cleanly.',
    coach_lead_return_partner: 'Lead {card}: Return your partner’s suit to build partnership tricks.',
    coach_lead_top_honor: 'Lead {card}: Lead top of touching honors to force out higher cards.',
    coach_lead_long_suit: 'Lead {card}: Establish your longest plain suit for late-hand winners.',
    coach_ruff: 'Ruff with {card}: You are void in the led suit, so trump in to take the trick.',
    coach_fourth_win_cheap: 'Win with {card}: Fourth seat takes the trick as cheaply as possible.',
    coach_third_high: 'Play {card}: Third hand high forces out enemy honors or wins outright.',
    coach_win_trick: 'Play {card}: Takes control of the trick.',
    coach_partner_winning: 'Play {card}: Partner is already winning this trick, so save your high cards.',
    coach_second_low: 'Play {card}: Second hand low preserves honors for later.',
    coach_discard: 'Discard {card}: Shed a low card from a weak suit.',
    coach_general: 'Play {card}: Highest expected trick count across Go Monte Carlo simulations.',

    // Interactive Tutorial Steps
    tutBadge: 'TUTORIAL',
    tutExit: 'Exit Tutorial',
    tutStep1: 'Step 1 (Trump & Lead): East turned up ♥6, making Hearts trump. You hold 5 Hearts (A-K-Q) and K-Q-J♠. Lead ♥A or ♠K.',
    tutStep2: 'Step 2 (Draw Trumps & Ruff): Clear enemy Hearts, then watch your singleton ♦7 let you ruff Diamond leads with low Hearts.',
    tutStep3: 'Step 3 (Count the Book): Watch the zig-zag trick books stack in front of each seat. Every trick past 6 scores +1 point!',
    tutStepComplete: 'Tutorial complete. Ready for a full rubber of Classic Whist?',
  },

  ko: {
    loadingWasm: 'Go WebAssembly AI 엔진을 시작하는 중…',
    titleBrand: '홈으로',
    titleLang: '언어 전환',
    titleBgm: '배경음악 켜기 또는 끄기',
    titleSound: '효과음 켜기 또는 끄기',
    titleSettings: '설정',
    guideModalTitle: '휘스트 규칙 가이드',

    btnGuide: '규칙 가이드',
    btnTracker: '카드 카운팅',
    btnCoach: 'AI 코치',
    btnNewHand: '새 판',
    btnQuickPlay: '실전 대국 시작',
    btnClose: '닫기',

    // Welcome modal
    welcomeEyebrow: '정통 4인 파트너십 트릭 테이킹 게임',
    welcomeTitle: '휘스트',
    welcomeLead:
      '맞은편 파트너 미나와 한 팀이 되어 공개된 트럼프 무늬를 읽고, 6트릭(북)을 넘어 5점 선승에 도전하세요. Go WebAssembly AI와 대결합니다.',
    welcomeCard1Title: '2분 튜토리얼',
    welcomeCard1Desc: '트럼프 뽑기, 서드 핸드 하이, 간(러프), 북 점수 계산까지 한 판으로 익히세요.',
    welcomeCard2Title: '바로 대국 시작',
    welcomeCard2Desc: '정통 2 대 2 휘스트를 바로 플레이합니다. 규칙 힌트와 AI 코치를 언제든 쓸 수 있습니다.',
    welcomeCard3Title: '시각 규칙서',
    welcomeCard3Desc: '북과 러버 점수 계산, 정통 파트너십 전략, 영한 용어 사전을 확인하세요.',
    welcomeDifficulty: 'AI 난이도',

    diffAdaptive: '자동 적응',
    diffCasual: '입문',
    diffClub: '표준',
    diffMaster: '고수',

    // Adaptive AI Tiers & Visual Scaling
    tierRookie: '입문',
    tierParlor: '동네',
    tierClub: '클럽',
    tierMaster: '고수',
    tierGrandmaster: '명인',
    aiModeAdaptive: '자동 적응 AI',
    aiModeLocked: '고정 AI',
    aiLevelTag: '{tier} LV.{lvl}',
    aiAdaptTitle: 'AI 지능 자동 조정',
    aiAdaptUp: '이번 판을 이겼습니다. 다음 판부터 AI 탐색 깊이가 한 단계 강해집니다.',
    aiAdaptDown: '상대 팀이 이겼습니다. 다음 판에서는 AI 강도가 조금 완화됩니다.',
    aiAdaptMax: 'AI가 이미 최고 명인 단계(LV.100)에 도달했습니다.',
    aiAdaptMin: 'AI가 이미 최저 입문 단계(LV.0)입니다.',
    aiAdaptTierUp: '티어 상승: {tier}',
    aiAdaptTierDown: '티어 하락: {tier}',
    aiAdaptFixedNote: '고정 {tier} 모드입니다. 설정에서 자동 적응을 켜면 승패에 따라 AI가 변합니다.',

    // HUD & Scoreboard
    roundLabel: '{n}핸드',
    trickLabel: '{n}/13 트릭',
    trumpLabel: '트럼프',
    turnUpLabel: '공개 카드: {card} ({dealer})',
    turnUpPickedUp: '딜러: {dealer}',
    teamUs: '우리 팀 (남/북)',
    teamThem: '상대 팀 (서/동)',
    teamUsShort: '우리 팀',
    teamThemShort: '상대 팀',
    bookTarget: '북 6',
    rolePartner: '파트너',
    roleDealer: '딜러',
    roleOpp: '상대',
    tricksCount: '{n}승',
    tricksWonTooltip: '{n}트릭 획득',
    tricksWonTooltipOne: '1트릭 획득',
    matchGamesLabel: '게임',
    matchPtsLabel: '점수 / {goal}',
    matchRubbersLabel: '러버',

    // Banners & Hints
    bannerTurnUp: '{dealer}의 공개 카드 {card}. {suit}가 트럼프입니다!',
    bannerResumed: '{round}핸드 · {trick}트릭 이어서 진행',
    bannerReset: '매치가 초기화되었습니다. 새 1핸드를 시작합니다.',
    bannerRuff: '{name}, {card}로 간!',
    bannerTrickWon: '{name}, {n}트릭 승리',
    bannerGameWonUs: '우리 팀이 게임에서 승리했습니다!',
    bannerGameWonThem: '상대 팀이 게임에서 승리했습니다.',
    bannerRubberWonUs: '러버 승리! 우리 팀이 2게임을 먼저 따냈습니다!',
    bannerRubberWonThem: '상대 팀이 러버를 가져갔습니다.',

    hintYourLead: '선공 차례입니다. 원하는 카드를 내세요. 트럼프는 {suit}입니다.',
    hintFollowSuit: '{suit} 선공. 같은 무늬를 따라 내세요.',
    hintFollowVoid: '{suit} 무늬가 없습니다. {trump}로 간하거나 낮은 카드를 버리세요.',
    hintFollowVoidNoTrump: '{suit} 무늬가 없습니다. 아무 카드나 버리세요.',
    hintBotThinking: '{name} 생각 중…',

    reason_must_follow_suit: '선공 무늬를 따라 내야 합니다.',

    // Round Summary Modal
    resultUsWon: '우리 팀 승리!',
    resultThemWon: '상대 팀 승리',
    resultGameBannerUs: '게임 승리! (러버까지 1걸음)',
    resultGameBannerThem: '상대 팀 게임 승리',
    resultRubberBannerUs: '러버 승리! (2게임 선승)',
    resultRubberBannerThem: '상대 팀 러버 승리',
    resultTricksSummary: '우리 팀 {us}트릭 대 상대 팀 {them}트릭 (북 = 6)',
    resultScoreLine: '트릭 점수: 우리 팀 +{usPts} · 상대 팀 +{themPts}',
    resultHonorsLine: '아너 ({trump} A-K-Q-J): 우리 {usH}장 (+{usHPts}) · 상대 {themH}장 (+{themHPts})',
    resultMatchStatus: '매치: 우리 {usP}/{goal}점 ({usG}게임 {usR}러버) · 상대 {themP}/{goal}점 ({themG}게임 {themR}러버)',
    resultColPlayer: '플레이어',
    resultColTeam: '팀',
    resultColTricks: '획득 트릭',
    btnNextRound: '다음 판',

    // Settings Modal
    settingsTitle: '테이블 설정',
    settingDifficulty: 'AI 난이도',
    settingLanguage: '언어',
    settingSpeed: '봇 속도',
    settingGoal: '게임 목표 점수',
    settingHonors: '정통 아너 점수 적용 (+2 / +4)',
    settingFourColor: '4색 카드 덱 (♠ ♥ ♦ ♣)',
    settingBadges: '트럼프 배지 표시',
    settingCoach: 'AI 코치 항상 켜기',
    settingHintStrip: '실시간 규칙 안내 바',
    settingTwoTap: '카드 두 번 탭해서 내기',
    btnPlayConfirm: '{card} 내기 · 한 번 더 탭',
    coachOn: 'ON',
    coachOff: 'OFF',
    settingCrt: 'CRT 주사선 효과',
    settingBgm: '배경음악 (퍼블릭 도메인)',
    settingSound: '효과음',
    musicCredit: '배경음악: 에릭 사티 · 프레데리크 쇼팽 (퍼블릭 도메인)',
    speedRelaxed: '느리게',
    speedNormal: '보통',
    speedBrisk: '빠르게',
    btnReplayTutorial: '2분 튜토리얼 다시 하기',
    btnResetScores: '매치 초기화',
    footerOpenSource: '오픈소스 Go + WebAssembly · GitHub',
    footerAlsoPlay: '한국형 마이티도 해보기 →',

    // Card Memory Tracker
    trackerTitle: '카드 카운팅',
    trackerSub: '나온 카드는 흐려집니다. 초록은 내 손패입니다.',
    trackerRemainingTrumps: '남은 {suit} 트럼프: {n}장',
    trackerTurnUp: '딜러 공개 카드: {card}',

    // AI Coach Messages
    coachTitle: 'AI 코치',
    coachWinChance: '예상 승률: {pct}%',
    coach_forced: '{card} 내기: 규칙상 유일하게 낼 수 있는 카드입니다.',
    coach_lead_trump_draw: '{card} 선공: 트럼프가 많으므로 상대 트럼프를 먼저 뽑아둡니다.',
    coach_lead_master: '{card} 선공: 이 무늬에 남은 최고 카드로 깔끔하게 트릭을 챙깁니다.',
    coach_lead_return_partner: '{card} 선공: 파트너가 먼저 낸 무늬로 화답합니다.',
    coach_lead_top_honor: '{card} 선공: 연속 높은 패의 맨 위 카드로 상대 고패를 끌어냅니다.',
    coach_lead_long_suit: '{card} 선공: 가장 긴 일반 무늬를 개척해 후반 승리를 노립니다.',
    coach_ruff: '{card}로 간: 선공 무늬가 없으므로 트럼프로 트릭을 가져옵니다.',
    coach_fourth_win_cheap: '{card} 내기: 마지막 순서이므로 최소 비용으로 트릭을 이깁니다.',
    coach_third_high: '{card} 내기: 세 번째 순서는 높게 내서 상대 고패를 압박합니다.',
    coach_win_trick: '{card} 내기: 현재 트릭의 주도권을 잡습니다.',
    coach_partner_winning: '{card} 내기: 파트너가 이미 이기고 있으므로 높은 카드를 아낍니다.',
    coach_second_low: '{card} 내기: 두 번째 순서는 낮게 내어 고패를 보존합니다.',
    coach_discard: '{card} 버리기: 약한 무늬의 낮은 카드를 정리합니다.',
    coach_general: '{card} 추천: Go 몬테카를로 시뮬레이션에서 기대 트릭 수가 가장 높습니다.',

    // Interactive Tutorial Steps
    tutBadge: '튜토리얼',
    tutExit: '튜토리얼 종료',
    tutStep1: '1단계 (트럼프와 선공): 동(태현)이 ♥6을 공개해 하트가 트럼프입니다. ♥A나 ♠K로 선공해 보세요.',
    tutStep2: '2단계 (트럼프 뽑기와 간): 상대 하트를 정리하고, 다이아몬드가 비었을 때 낮은 하트로 간해 보세요.',
    tutStep3: '3단계 (북 카운팅): 각 자리 앞 지그재그 카드 묶음을 보세요. 팀 합계 6트릭을 넘기는 매 트릭마다 1점을 얻습니다.',
    tutStepComplete: '튜토리얼 완료. 이제 정통 휘스트 한 러버에 도전해 보세요.',
  },
};

export function t(lang, key, params = {}) {
  const dict = STRINGS[lang] || STRINGS.en;
  let str = dict[key] ?? STRINGS.en[key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    let val = v;
    if (k === 'suit' || k === 'trump') {
      if (typeof v === 'number') {
        val = `${SUIT_SYMBOLS[v]} ${SUIT_NAMES[lang]?.[v] ?? SUIT_NAMES.en[v]}`;
      }
    } else if (k === 'card' && typeof v === 'number') {
      val = formatCardText(v);
    }
    str = str.replaceAll(`{${k}}`, String(val));
  }
  return str;
}
