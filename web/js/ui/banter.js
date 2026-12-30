// Whist — Context-Aware Bot Avatar Easter Egg Banter (EN / KO)
// Strictly uses publicly observable table state only (never reads private bot hands).

import { SUIT_SYMBOLS, cardSuit, formatCardText } from './cards-svg.js?v=20261229i';
import { SUIT_NAMES } from '../i18n.js?v=20261229i';

// Seats: 1 = Junho (West, Opponent), 2 = Mina (North, Partner), 3 = Taehyun (East, Opponent)
const POKE_LINES = {
  en: {
    1: [
      'Hey! Eyes on the cards, not me!',
      'Trying to read my poker face? Good luck!',
      'Keep poking and I am ruffing your Ace!',
    ],
    2: [
      'Hehe, yes partner? Ready when you are!',
      'No secret signals at the table, partner!',
      'Save those taps for taking tricks, partner!',
    ],
    3: [
      'Distraction tactics? Nice try.',
      'Careful. You will make me lose my card count.',
      'Five pokes? That costs you a trump card.',
    ],
  },
  ko: {
    1: [
      '어이! 제 얼굴 말고 카드를 보라고요!',
      '포커페이스 읽으려는 거죠? 어림없어요!',
      '계속 찌르면 에이스 바로 자릅니다?',
    ],
    2: [
      '네, 파트너! 언제든 준비됐어요!',
      '테이블에서 비밀 신호는 반칙이에요!',
      '파트너, 탭은 트릭 딸 때 아껴두세요!',
    ],
    3: [
      '시선 분산 작전인가요? 안 통합니다.',
      '조심하세요. 카드 카운팅 놓칠 뻔했네요.',
      '자꾸 찌르시면 트럼프 한 장 받겠습니다.',
    ],
  },
};

function interpolate(str, params = {}) {
  return str.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

function pickUnique(pool, lastText) {
  if (!pool || pool.length === 0) return '';
  if (pool.length === 1) return pool[0];
  const filtered = pool.filter((line) => line !== lastText);
  const src = filtered.length > 0 ? filtered : pool;
  return src[Math.floor(Math.random() * src.length)];
}

/**
 * Pick a context-aware Easter egg line for a Whist bot seat (1, 2, or 3).
 * Uses strictly public state: currentTrick, trumpSuit, dealer, turnUpCard (only when turnUpVisible),
 * tricksWonByTeam, tricksWonBySeat, match scores, currentPlayer, and effective AI level.
 */
export function pickWhistBanter(seat, ctx, lang = 'en') {
  const L = lang === 'ko' ? 'ko' : 'en';
  const s = ctx?.state;
  if (!s || seat < 1 || seat > 3) return '';

  const pokeCount = ctx.pokeCount || 1;
  const lastText = ctx.lastText || '';

  // Rapid-poke Easter egg escalation (3rd, 4th, 5th+ tap within window)
  if (pokeCount >= 3) {
    const pokePool = POKE_LINES[L][seat];
    const idx = Math.min(pokeCount - 3, pokePool.length - 1);
    return pokePool[idx];
  }

  const trump = s.trumpSuit;
  const trumpLabel = `${SUIT_SYMBOLS[trump]} ${SUIT_NAMES[L][trump]}`;
  const usTricks = s.tricksWonByTeam?.[0] ?? 0;
  const themTricks = s.tricksWonByTeam?.[1] ?? 0;
  const completed = (s.completedTricks || []).length;
  const seatTricks = s.tricksWonBySeat?.[seat] ?? 0;
  const m = s.match || { points: [0, 0], games: [0, 0], gameGoal: 5 };
  const goal = m.gameGoal || 5;
  const usNeed = Math.max(1, goal - (m.points?.[0] ?? 0));
  const themNeed = Math.max(1, goal - (m.points?.[1] ?? 0));
  const aiLevel = ctx.aiLevel ?? 50;
  const curTrick = s.currentTrick || [];
  const winSeat = ctx.currentTrickWinner ?? -1;

  const botPlay = curTrick.find((pl) => pl.player === seat);
  const botRuffed =
    !!botPlay &&
    curTrick.length > 0 &&
    s.trickLeadSuit !== trump &&
    cardSuit(botPlay.card) === trump;

  const isKo = L === 'ko';
  const urgent = [];
  const context = [];
  const ambient = [];

  // 1. Immediate active trick drama
  if (botRuffed) {
    if (seat === 2) {
      urgent.push(
        isKo ? '트럼프 제압 성공! 아껴둔 보람이 있네요.' : 'Ruffed it! Saved that trump just in time.'
      );
    } else if (seat === 1) {
      urgent.push(
        isKo ? '트럼프 제압! 이건 예상 못 했죠?' : 'Snipped with trump! Didn\'t see that coming?'
      );
    } else {
      urgent.push(
        isKo ? '딱 맞는 타이밍에 트럼프가 나왔네요.' : 'Right trump, right moment.'
      );
    }
  } else if (curTrick.length > 0 && winSeat === seat) {
    if (seat === 2) {
      urgent.push(
        isKo ? '이 트릭은 제가 잡았어요! 큰 카드 아끼세요.' : 'I\'ve got this trick! Save your high cards.'
      );
    } else if (seat === 1) {
      urgent.push(
        isKo ? '이건 제 트릭! 이길 수 있으면 내보시죠.' : 'Mine! Beat that if you can.'
      );
    } else {
      urgent.push(
        isKo ? '지금까진 제 카드가 제일 강하네요.' : 'Holding the trick so far.'
      );
    }
  } else if (curTrick.length > 0 && winSeat === 0) {
    if (seat === 2) {
      context.push(
        isKo ? '파트너 나이스! 깔끔하게 잡으셨어요.' : 'Nice play, partner! That should hold.'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '오, 세게 나오네요? 다음 트릭 보자고요.' : 'Strong card! Wait till the next trick.'
      );
    } else {
      context.push(
        isKo ? '날카로운 수네요. 인정합니다.' : 'Sharp play. Respect.'
      );
    }
  }

  // 2. Trick 1 face-up Turn-Up card (publicly visible!)
  if (s.turnUpVisible && s.dealer === seat && s.turnUpCard >= 0) {
    const cardTxt = formatCardText(s.turnUpCard);
    if (seat === 2) {
      urgent.push(
        interpolate(
          isKo ? '{card} 공개했어요. {suit} 잘 써봐요!' : 'Turned up {card}. Let\'s put {suit} to work!',
          { card: cardTxt, suit: trumpLabel }
        )
      );
    } else if (seat === 1) {
      urgent.push(
        interpolate(
          isKo ? '{card} 저한테 있어요. 까먹지 마세요!' : 'Yeah, I hold {card}. Don\'t forget it!',
          { card: cardTxt }
        )
      );
    } else {
      urgent.push(
        interpolate(
          isKo ? '{card} 공개됐으니 잘 계산해 보세요.' : 'My {card} is face up. Plan around it.',
          { card: cardTxt }
        )
      );
    }
  }

  // 3. Match Point stakes
  if ((m.games?.[0] ?? 0) >= 1 && usNeed <= 2) {
    if (seat === 2) {
      context.push(
        interpolate(
          isKo ? '매치 포인트! {need}점만 더 따면 우승이에요!' : 'Match point! Just {need} more to win it all!',
          { need: usNeed }
        )
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '아직 안 끝났어요! 여기서 뒤집습니다!' : 'Not over yet! Time for a comeback!'
      );
    } else {
      context.push(
        isKo ? '한 번 실수하면 매치 끝이네요. 집중하죠.' : 'One slip and the match is yours. Staying sharp.'
      );
    }
  } else if ((m.games?.[1] ?? 0) >= 1 && themNeed <= 2) {
    if (seat === 2) {
      context.push(
        isKo ? '침착해요 파트너! 아직 역전할 수 있어요.' : 'Stay calm, partner! We can still turn this Set.'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '우리 매치 포인트! 트로피 챙겨갑니다!' : 'Match point for us! Ready to hand over the cup?'
      );
    } else {
      context.push(
        isKo ? '마무리 단계네요. 실수 없이 끝내죠.' : 'Closing in on the match. No mistakes now.'
      );
    }
  }

  // 4. Round trick race momentum
  if (usTricks >= 7) {
    if (seat === 2) {
      context.push(
        isKo ? '7트릭 돌파! 지금부터는 다 점수예요!' : 'Past six! Every trick now is pure points!'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '잠깐, 너무 달리시네요! 우리도 좀 챙깁시다!' : 'Whoa, slow down! Leave us a trick or two!'
      );
    } else {
      context.push(
        isKo ? '실점을 최대한 줄여야겠군요.' : 'Damage control mode. Holding the line.'
      );
    }
  } else if (themTricks >= 7) {
    if (seat === 2) {
      context.push(
        isKo ? '이번 판은 만만치 않네요. 점수라도 줄여봐요!' : 'Tough round. Let\'s limit the damage!'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '7트릭 넘겼어요! 점수 쓸어 담는 중입니다!' : 'Over the book! Points are rolling in!'
      );
    } else {
      context.push(
        isKo ? '안정권이네요. 1점만 더 챙겨보죠.' : 'Steady lead. Let\'s squeeze one more point.'
      );
    }
  } else if (usTricks >= 5 && themTricks >= 5) {
    if (seat === 2) {
      context.push(
        isKo ? '막상막하예요! 한 트릭이 승부처예요!' : 'Neck and neck! Every single trick counts!'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '초박빙! 휘스트는 바로 이 맛이죠!' : 'Down to the wire! This is real Whist!'
      );
    } else {
      context.push(
        isKo ? '종이 한 장 차이네요. 남은 트럼프가 관건이죠.' : 'Razor thin. Watch the remaining trumps.'
      );
    }
  }

  // 5. Late-round zero tricks self-aware quip
  if (completed >= 6 && seatTricks === 0) {
    if (seat === 2) {
      context.push(
        isKo ? '오늘 파트너가 완전히 캐리하시네요!' : 'You\'re carrying our team today, partner!'
      );
    } else if (seat === 1) {
      context.push(
        isKo ? '아직 0트릭... 큰 거 한 방 아껴두는 중이에요!' : 'Zero tricks so far... saving my grand finale!'
      );
    } else {
      context.push(
        isKo ? '조용한 판이네요. 종반을 노려야죠.' : 'Quiet round for me. Waiting for the endgame.'
      );
    }
  }

  // 6. AI tier & turn ambient lines
  if (s.currentPlayer === 0) {
    if (seat === 2) {
      ambient.push(
        isKo ? '파트너 차례예요! 믿고 따를게요.' : 'Your turn, partner! I\'m right behind you.'
      );
    } else if (seat === 1) {
      ambient.push(
        isKo ? '당신 차례예요! 어떤 카드가 나올지 기대되는데요?' : 'Your move! Show me what you\'ve got.'
      );
    } else {
      ambient.push(
        isKo ? '천천히 생각하세요. 전 카드 세고 있을게요.' : 'Take your time. I\'m counting cards.'
      );
    }
  }

  if (aiLevel >= 70) {
    if (seat === 2) {
      ambient.push(
        isKo ? '고수 테이블이네요. 호흡 잘 맞춰봐요!' : 'Tough table today. Let\'s stay in sync!'
      );
    } else if (seat === 1) {
      ambient.push(
        isKo ? '본실력 나옵니다. 방심하지 마세요!' : 'Gloves are off now. Don\'t blink!'
      );
    } else {
      ambient.push(
        isKo ? '모든 트릭이 계산 안에 있습니다.' : 'Every card played tells a story.'
      );
    }
  } else if (aiLevel <= 35) {
    if (seat === 2) {
      ambient.push(
        isKo ? '편하게 즐겨요, 파트너! 좋은 흐름이에요.' : 'Nice relaxed pace, partner!'
      );
    } else if (seat === 1) {
      ambient.push(
        isKo ? '워밍업 게임이죠? 그래도 봐주진 않을래요!' : 'Friendly warm-up! Still playing to win.'
      );
    } else {
      ambient.push(
        isKo ? '차분하게 한 판 즐겨보죠.' : 'A calm parlor game. Enjoy the round.'
      );
    }
  }

  // Universal trump-suit flavor
  if (seat === 2) {
    ambient.push(
      interpolate(
        isKo ? '{suit} 트럼프! 타이밍 잘 노려봐요.' : '{suit} is trump. Let\'s time our leads!',
        { suit: trumpLabel }
      )
    );
  } else if (seat === 1) {
    ambient.push(
      interpolate(
        isKo ? '{suit} 트럼프 판이네요? 재밌어지겠어요!' : '{suit} trumps? Now it gets interesting!',
        { suit: trumpLabel }
      )
    );
  } else {
    ambient.push(
      interpolate(
        isKo ? '{suit}가 몇 장 빠졌는지 세어보셨나요?' : 'Keeping track of how many {suit} are out?',
        { suit: trumpLabel }
      )
    );
  }

  const chosenPool = urgent.length > 0 ? urgent : context.length > 0 ? [...context, ambient[0]].filter(Boolean) : ambient;
  return pickUnique(chosenPool, lastText);
}

export const WHIST_POKE_LINES = POKE_LINES;
