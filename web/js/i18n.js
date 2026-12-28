// Whist — English (default) & Korean (한국어) Localization Dictionary
import { SUIT_SYMBOLS, formatCardText } from './ui/cards-svg.js?v=20261228b';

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
    titleBrand: 'Home',
    titleLang: 'Switch language',
    titleBgm: 'Toggle music',
    titleSound: 'Toggle sound',
    titleSettings: 'Settings',
    guideModalTitle: 'Whist Visual Guide',

    btnGuide: 'Guide',
    btnTracker: 'Cards',
    btnCoach: 'AI Coach',
    btnQuickPlay: 'Play a Match',
    btnClose: 'Close',

    // Welcome modal
    welcomeEyebrow: 'CLASSIC 4-PLAYER PARTNERSHIP WHIST',
    welcomeTitle: 'Whist',
    welcomeLead:
      'Partner with Mina across the table, read the turned-up trump, and race to 5 points against Go WebAssembly AI.',
    welcomeCard1Title: '2-Min Tutorial',
    welcomeCard1Desc: 'Learn trump control, ruffing, and book scoring in one hand.',
    welcomeCard2Title: 'Play Now',
    welcomeCard2Desc: 'Play classic 2 vs. 2 Whist with live rule hints and an AI Coach.',
    welcomeCard3Title: 'Visual Guide',
    welcomeCard3Desc: 'Card ranks, book and rubber scoring, tactics, and EN/KO glossary.',
    welcomeDifficulty: 'Bot Strength',

    diffAdaptive: 'Adaptive',
    diffCasual: 'Casual',
    diffClub: 'Club',
    diffMaster: 'Master',

    // Adaptive AI Tiers & Visual Scaling
    tierBronze: 'Bronze',
    tierSilver: 'Silver',
    tierGold: 'Gold',
    tierPlatinum: 'Platinum',
    tierDiamond: 'Diamond',
    tierMaster: 'Master',
    aiModeAdaptive: 'ADAPTIVE AI',
    aiModeLocked: 'FIXED AI',
    aiLevelTag: '{tier} LV.{lvl}',
    aiAdaptTitle: 'AI Strength Adjusted',
    aiAdaptUp: 'You won the hand. Bots will play sharper next deal.',
    aiAdaptDown: 'Opponents won the hand. Bots will ease off next deal.',
    aiAdaptMax: 'Bots are at peak Master strength (LV.100).',
    aiAdaptMin: 'Bots are at entry Bronze strength (LV.0).',
    aiAdaptTierUp: 'TIER UP: {tier}',
    aiAdaptTierDown: 'TIER DOWN: {tier}',
    aiAdaptFixedNote: 'Fixed {tier} mode. Switch to Adaptive in Settings to scale bots.',

    // HUD & Scoreboard
    roundLabel: 'Hand {n}',
    trickLabel: 'Trick {n}/13',
    sbHandLabel: 'This Hand',
    sbHandBook: 'Book 6',
    sbMatchLabel: 'Match',
    teamUsShort: 'Us',
    teamThemShort: 'Them',
    rolePartner: 'Partner',
    roleDealer: 'Dealer',
    tricksWonTooltip: '{n} tricks won',
    tricksWonTooltipOne: '1 trick won',
    matchRoadCompact: '{goal} pts = Game · 2G = Rubber',
    matchRoadGoalUs: 'Need {need} pt{s} for Game · 2 Games = Rubber',
    matchRoadRubberPoint: 'Match Point! {need} more pt{s} wins Rubber',
    matchRoadRule: '{goal} pts = 1 Game · First to 2 Games wins Rubber',
    matchPtsRatio: '{cur}/{goal} pts',
    matchGamesRatio: '{g}/2 G',

    // Banners & Hints
    bannerTurnUp: '{dealer} turned up {card} · {suit} is trump',
    bannerResumed: 'Resumed Hand {round} · Trick {trick}',
    bannerReset: 'Match reset · Hand 1 dealt',
    bannerTrickWon: '{name} won Trick {n}',
    bannerEngineError: 'Engine error: {msg}',
    bannerPlayError: 'Unable to play card',
    impactRuff: 'RUFF!',
    impactOverBook: '+{pts} PT!',

    hintYourLead: 'Your lead · {suit} is trump',
    hintFollowSuit: '{suit} led · Follow suit',
    hintFollowVoid: 'Void in {suit} · Ruff with {trump} or discard',
    hintFollowVoidNoTrump: 'Void in {suit} · Discard any card',
    hintBotThinking: '{name} thinking…',

    reason_must_follow_suit: 'Follow the led suit.',

    // Round Summary Modal
    resultUsWon: 'Your Team Wins the Hand!',
    resultThemWon: 'Opponents Win the Hand',
    resultTricksCount: '{n} tricks',
    resultTricksOverBook: '{tr} − 6 book = +{pts} pts',
    resultTricksHonorsOnly: 'Honors +{pts} pts',
    resultTricksUnderBook: '6 book needed (+0 pts)',
    resultGameBannerUs: 'GAME WON (+1 Game)',
    resultGameBannerThem: 'OPPONENTS WON THE GAME',
    resultRubberBannerUs: 'RUBBER WON (2 Games)',
    resultRubberBannerThem: 'OPPONENTS WON THE RUBBER',
    resultHonorsLine: 'Honors ({trump}): Us {usH}/4 (+{usHPts}) · Them {themH}/4 (+{themHPts})',
    resultColPlayer: 'Player',
    resultColTeam: 'Team',
    resultColTricks: 'Tricks',
    btnNextRound: 'Next Hand',

    // Settings Modal
    settingsTitle: 'Settings',
    settingDifficulty: 'Bot Strength',
    settingLanguage: 'Language',
    settingSpeed: 'Bot Pace',
    settingGoal: 'Game Target',
    settingHonors: 'Classic Honors (+2 / +4)',
    settingFourColor: '4-Color Deck',
    settingBadges: 'Trump Badges',
    settingCoach: 'AI Coach',
    settingHintStrip: 'Rule Hints',
    settingTwoTap: 'Two-Tap Confirm',
    stageTapToPlay: 'Tap to Play',
    hintStaged: 'Tap the staged card to play, or pick another.',
    coachOn: 'ON',
    coachOff: 'OFF',
    settingCrt: 'CRT Scanlines',
    settingBgm: 'Music',
    btnNextTrack: 'Next Track',
    settingSound: 'Sound Effects',
    musicCredit: 'Music: Satie, Chopin, Debussy, Brahms & Bach (Public Domain)',
    speedRelaxed: 'Relaxed',
    speedNormal: 'Normal',
    speedBrisk: 'Brisk',
    btnReplayTutorial: 'Tutorial',
    btnResetScores: 'Reset Match',
    footerAuthor: 'Built by Woojong Koh',
    footerOpenSource: 'GitHub',

    // Card Memory Tracker
    trackerTitle: 'Card Tracker',
    trackerSub: 'Faded = played · Green = your hand · Gold = trump honor or turn-up',
    trackerRemainingTrumps: '{suit} Left: {n}',
    trackerTurnUp: 'Turn-Up: {card}',

    // AI Coach Messages
    coachTitle: 'AI Coach',
    coachWinChance: 'Win {pct}%',
    coach_forced: 'Play {card}: Only legal card.',
    coach_lead_answer_trump_call: 'Lead {card}: Answer partner’s high-low trump signal.',
    coach_lead_trump_draw: 'Lead {card}: Draw enemy trumps.',
    coach_lead_master: 'Lead {card}: Cash the highest remaining card.',
    coach_lead_return_partner: 'Lead {card}: Return partner’s suit.',
    coach_lead_partner_signal: 'Lead {card}: Partner signaled strength in {suit}.',
    coach_lead_top_honor: 'Lead {card}: Top of touching honors.',
    coach_lead_long_suit: 'Lead {card}: Build your longest suit.',
    coach_lead_short_suit: 'Lead {card}: Open a short suit to set up ruffs.',
    coach_ruff: 'Ruff with {card}: Void in led suit.',
    coach_overtake_partner: 'Play {card}: Overtake partner to take the lead.',
    coach_fourth_win_cheap: 'Play {card}: Win cheaply in 4th seat.',
    coach_third_high: 'Play {card}: Play high in 3rd seat to force out top cards.',
    coach_win_trick: 'Play {card}: Take the trick.',
    coach_partner_winning: 'Play {card}: Partner is winning; play low.',
    coach_duck_control: 'Duck with {card}: Hold back your top winner to keep suit control.',
    coach_second_low: 'Play {card}: Play low in 2nd seat to save high cards.',
    coach_follow_low: 'Play {card}: Follow low; opponents control this trick.',
    coach_discard: 'Discard {card}: Drop a low off-suit card.',
    coach_general: 'Play {card}: Best expected tricks.',

    // Interactive Tutorial Steps
    tutBadge: 'TUTORIAL',
    tutExit: 'Exit Tutorial',
    tutStep1: 'Step 1 (Trump & Lead): East turned up ♥6, making Hearts trump. You hold 5 Hearts (A, K, Q) and ♠K, Q, J. Lead ♥A or ♠K.',
    tutStep2: 'Step 2 (Draw Trumps & Ruff): Clear enemy Hearts, shed your singleton ♦7, then ruff Diamond leads with low Hearts.',
    tutStep3: 'Step 3 (Count the Book): Watch the zig-zag trick stacks in front of each seat. Every trick past 6 scores +1 point.',
    tutStepComplete: 'Tutorial complete. Ready for a full rubber of Classic Whist?',
  },

  ko: {
    titleBrand: '홈으로',
    titleLang: '언어 전환',
    titleBgm: '배경음악 켜기/끄기',
    titleSound: '효과음 켜기/끄기',
    titleSettings: '설정',
    guideModalTitle: '휘스트 가이드',

    btnGuide: '가이드',
    btnTracker: '카드 기록',
    btnCoach: 'AI 코치',
    btnQuickPlay: '바로 시작',
    btnClose: '닫기',

    // Welcome modal
    welcomeEyebrow: '정통 4인 파트너십 휘스트',
    welcomeTitle: '휘스트',
    welcomeLead:
      '파트너 미나와 한 팀으로 공개 트럼프를 읽고, 6트릭(북)을 넘어 5점 선승에 도전하세요.',
    welcomeCard1Title: '2분 튜토리얼',
    welcomeCard1Desc: '트럼프 운영, 트럼프 제압, 북 점수까지 한 판으로 익힙니다.',
    welcomeCard2Title: '바로 시작',
    welcomeCard2Desc: '정통 2 대 2 휘스트를 실시간 규칙 안내와 AI 코치로 즐깁니다.',
    welcomeCard3Title: '규칙 가이드',
    welcomeCard3Desc: '카드 서열, 북과 러버 점수, 기본 전략, 영한 용어 사전.',
    welcomeDifficulty: 'AI 난이도',

    diffAdaptive: '자동 적응',
    diffCasual: '입문',
    diffClub: '클럽',
    diffMaster: '고수',

    // Adaptive AI Tiers & Visual Scaling
    tierBronze: '브론즈',
    tierSilver: '실버',
    tierGold: '골드',
    tierPlatinum: '플래티넘',
    tierDiamond: '다이아몬드',
    tierMaster: '마스터',
    aiModeAdaptive: '자동 적응 AI',
    aiModeLocked: '고정 AI',
    aiLevelTag: '{tier} LV.{lvl}',
    aiAdaptTitle: 'AI 난이도 조정',
    aiAdaptUp: '이번 판을 이겼습니다. 다음 판부터 AI가 조금 더 강해집니다.',
    aiAdaptDown: '상대 팀이 이겼습니다. 다음 판은 AI가 조금 쉬워집니다.',
    aiAdaptMax: 'AI가 이미 최고 마스터 단계(LV.100)입니다.',
    aiAdaptMin: 'AI가 이미 최저 브론즈 단계(LV.0)입니다.',
    aiAdaptTierUp: '티어 상승: {tier}',
    aiAdaptTierDown: '티어 하락: {tier}',
    aiAdaptFixedNote: '고정 {tier} 모드입니다. 설정에서 자동 적응을 켜면 결과에 따라 난이도가 조절됩니다.',

    // HUD & Scoreboard
    roundLabel: '{n}판',
    trickLabel: '{n}/13 트릭',
    sbHandLabel: '이번 판',
    sbHandBook: '북 6',
    sbMatchLabel: '매치',
    teamUsShort: '우리 팀',
    teamThemShort: '상대 팀',
    rolePartner: '파트너',
    roleDealer: '딜러',
    tricksWonTooltip: '{n}트릭 획득',
    tricksWonTooltipOne: '1트릭 획득',
    matchRoadCompact: '{goal}점 = 1게임 · 2게임 = 러버',
    matchRoadGoalUs: '게임까지 {need}점 · 2게임 선승 = 러버',
    matchRoadRubberPoint: '매치 포인트! {need}점 더 얻으면 러버 우승',
    matchRoadRule: '{goal}점 = 1게임 · 먼저 2게임 따면 러버 우승',
    matchPtsRatio: '{cur}/{goal}점',
    matchGamesRatio: '{g}/2게임',

    // Banners & Hints
    bannerTurnUp: '{dealer} 공개 카드 {card} · 트럼프 {suit}',
    bannerResumed: '{round}판 · {trick}트릭 이어서 진행',
    bannerReset: '매치 초기화 · 새 1판 시작',
    bannerTrickWon: '{name}, {n}트릭 획득',
    bannerEngineError: '엔진 오류: {msg}',
    bannerPlayError: '카드를 낼 수 없습니다',
    impactRuff: '트럼프 제압!',
    impactOverBook: '득점 +{pts}!',

    hintYourLead: '내 선공 · 트럼프 {suit}',
    hintFollowSuit: '{suit} 선공 · 같은 무늬 내기',
    hintFollowVoid: '{suit} 없음 · {trump}로 제압 또는 버리기',
    hintFollowVoidNoTrump: '{suit} 없음 · 아무 카드나 버리기',
    hintBotThinking: '{name} 생각 중…',

    reason_must_follow_suit: '선공 무늬를 따라 내야 합니다.',

    // Round Summary Modal
    resultUsWon: '우리 팀 승리!',
    resultThemWon: '상대 팀 승리',
    resultTricksCount: '{n}트릭',
    resultTricksOverBook: '{tr} − 6(북) = +{pts}점',
    resultTricksHonorsOnly: '아너 +{pts}점',
    resultTricksUnderBook: '6트릭 미만 (+0점)',
    resultGameBannerUs: '게임 승리 (+1게임)',
    resultGameBannerThem: '상대 팀 게임 승리',
    resultRubberBannerUs: '러버 승리 (2게임)',
    resultRubberBannerThem: '상대 팀 러버 승리',
    resultHonorsLine: '아너 ({trump}): 우리 {usH}장 (+{usHPts}) · 상대 {themH}장 (+{themHPts})',
    resultColPlayer: '플레이어',
    resultColTeam: '팀',
    resultColTricks: '트릭',
    btnNextRound: '다음 판',

    // Settings Modal
    settingsTitle: '설정',
    settingDifficulty: 'AI 난이도',
    settingLanguage: '언어',
    settingSpeed: '봇 속도',
    settingGoal: '목표 점수',
    settingHonors: '정통 아너 (+2 / +4)',
    settingFourColor: '4색 카드 덱',
    settingBadges: '트럼프 배지',
    settingCoach: 'AI 코치',
    settingHintStrip: '규칙 안내',
    settingTwoTap: '두 번 탭해서 내기',
    stageTapToPlay: '탭해서 내기',
    hintStaged: '꺼낸 카드를 다시 탭해 내거나 다른 카드를 고르세요.',
    coachOn: 'ON',
    coachOff: 'OFF',
    settingCrt: 'CRT 주사선',
    settingBgm: '배경음악',
    btnNextTrack: '다음 곡',
    settingSound: '효과음',
    musicCredit: '배경음악: 사티 · 쇼팽 · 드뷔시 · 브람스 · 바흐 (퍼블릭 도메인)',
    speedRelaxed: '느리게',
    speedNormal: '보통',
    speedBrisk: '빠르게',
    btnReplayTutorial: '튜토리얼',
    btnResetScores: '매치 초기화',
    footerAuthor: '제작: Woojong Koh',
    footerOpenSource: 'GitHub',

    // Card Memory Tracker
    trackerTitle: '카드 기록',
    trackerSub: '흐림 = 나온 카드 · 초록 = 내 손패 · 금색 = 트럼프 아너 또는 공개 카드',
    trackerRemainingTrumps: '남은 {suit}: {n}장',
    trackerTurnUp: '공개 카드: {card}',

    // AI Coach Messages
    coachTitle: 'AI 코치',
    coachWinChance: '승률 {pct}%',
    coach_forced: '{card} 내기: 낼 수 있는 유일한 카드입니다.',
    coach_lead_answer_trump_call: '{card} 선공: 파트너의 하이-로우 트럼프 신호에 응답합니다.',
    coach_lead_trump_draw: '{card} 선공: 상대 트럼프를 먼저 뺍니다.',
    coach_lead_master: '{card} 선공: 남은 최고 카드로 확실히 땁니다.',
    coach_lead_return_partner: '{card} 선공: 파트너 무늬로 돌려줍니다.',
    coach_lead_partner_signal: '{card} 선공: 파트너가 강세를 알린 {suit} 무늬로 엽니다.',
    coach_lead_top_honor: '{card} 선공: 연속된 높은 카드 중 최상위 카드로 압박합니다.',
    coach_lead_long_suit: '{card} 선공: 가장 긴 무늬로 공략합니다.',
    coach_lead_short_suit: '{card} 선공: 짧은 무늬를 비워 트럼프 제압 기회를 만듭니다.',
    coach_ruff: '{card} 러프: 선공 무늬가 없어 트럼프로 땁니다.',
    coach_overtake_partner: '{card} 내기: 파트너 카드를 넘겨받아 선공권을 잡습니다.',
    coach_fourth_win_cheap: '{card} 내기: 마지막 순서라 이길 수 있는 가장 낮은 카드로 땁니다.',
    coach_third_high: '{card} 내기: 세 번째 순서는 높은 카드로 압박합니다.',
    coach_win_trick: '{card} 내기: 이 트릭을 가져옵니다.',
    coach_partner_winning: '{card} 내기: 파트너가 이기는 중이라 낮은 카드를 냅니다.',
    coach_duck_control: '{card} 덕킹: 최상위 카드를 아껴 무늬 주도권을 유지합니다.',
    coach_second_low: '{card} 내기: 두 번째 순서에서는 낮게 내어 높은 카드를 아낍니다.',
    coach_follow_low: '{card} 내기: 이길 수 없어 낮은 카드를 냅니다.',
    coach_discard: '{card} 버리기: 쓸모없는 낮은 카드를 버립니다.',
    coach_general: '{card} 추천: 기대 트릭이 가장 높습니다.',

    // Interactive Tutorial Steps
    tutBadge: '튜토리얼',
    tutExit: '튜토리얼 종료',
    tutStep1: '1단계 (트럼프와 선공): 동(태현)이 ♥6을 공개해 하트가 트럼프입니다. ♥A나 ♠K로 선공해 보세요.',
    tutStep2: '2단계 (트럼프 뽑기와 제압): 상대 하트를 먼저 빼고, 다이아몬드가 비었을 때 낮은 하트로 제압해 보세요.',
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
