// 정통 4인 파트너십 휘스트 — 오프라인 플레이 가이드 & 인쇄용 점수판 (US Letter, 흑백 레이저 인쇄 최적화)
// Reproducible open-source print kit for https://whist.wjkoh.com/?lang=ko

#set page(
  paper: "us-letter",
  margin: (top: 0.55in, bottom: 0.52in, left: 0.65in, right: 0.65in),
  fill: white,
  footer: context [
    #line(length: 100%, stroke: 0.4pt + black)
    #v(2pt)
    #set text(size: 7.8pt, fill: black)
    #grid(
      columns: (1fr, auto),
      [정통 휘스트 오프라인 키트 · whist.wjkoh.com/?lang=ko · 오픈소스 (github.com/wjkoh/whist)],
      [#counter(page).display("1 / 1", both: true) 페이지],
    )
  ],
)

#set text(
  font: ("Apple SD Gothic Neo", "Helvetica Neue", "Apple Symbols"),
  size: 9.4pt,
  fill: black,
)
#set par(leading: 0.62em, spacing: 0.68em)

#let sec-title(t) = {
  v(6pt)
  text(size: 10.8pt, weight: "bold", fill: black)[#t]
  v(2pt)
}

#let callout(title, body) = block(
  width: 100%,
  inset: (left: 10pt, top: 5pt, bottom: 5pt, right: 6pt),
  stroke: (left: 2.5pt + black),
  [
    #text(size: 9.4pt, weight: "bold")[#title]
    #v(2pt)
    #body
  ],
)

// ==================== PAGE 1: 오프라인 플레이 가이드 ====================

#grid(
  columns: (1fr, auto),
  align: (bottom, bottom),
  [
    #text(size: 17pt, weight: "bold")[정통 휘스트 (WHIST)]
    #h(8pt)
    #text(size: 10pt, weight: "medium")[오프라인 가이드 및 인쇄용 점수판]
  ],
  [
    #text(size: 8pt)[US Letter 양면 인쇄 권장 · 긴 쪽 넘김]
  ],
)
#v(3pt)
#line(length: 100%, stroke: 1.2pt + black)
#v(4pt)

#grid(
  columns: (1.42fr, 1fr),
  gutter: 16pt,
  [
    #text(size: 10.8pt, weight: "bold")[1. 준비물]
    #v(3pt)
    - *트럼프 카드 1덱 52장* (조커 2장은 제외합니다).
    - *플레이어 4명:* 2명씩 고정 팀을 이루며 파트너끼리 마주 앉습니다 (남–북 대 서–동).
    - *펜과 2페이지 점수판* (뒷면에 4매치 기록 가능).
    - *소요 시간:* 2세트 선취 1매치 기준 약 15–25분.
  ],
  [
    #align(center)[
      #box(stroke: 0.8pt + black, inset: 7pt, width: 100%)[
        #set text(size: 8.2pt)
        #align(center)[*테이블 자리 배치 (고정 2 대 2)*]
        #v(4pt)
        #grid(
          columns: (1fr, 1.15fr, 1fr),
          align: center + horizon,
          row-gutter: 4pt,
          [], [*북 (우리 팀)*], [],
          [*서*\ (상대 팀)],
          box(stroke: 0.6pt + black, inset: (x: 5pt, y: 5pt))[딜러 공개\ 트럼프 카드],
          [*동*\ (상대 팀)],
          [], [*남 (우리 팀)*\ _딜러 왼쪽이 첫 선공_], [],
        )
      ]
    ]
  ],
)

#sec-title[2. 오프라인 진행 순서]

#enum(
  tight: false,
  spacing: 4.5pt,
  [*팀 정하기와 첫 딜러:* 섞은 카드를 뒤집어 펼치고 한 장씩 뽑습니다 (뽑기에서는 A가 가장 낮음). 낮은 두 장이 한 팀이 되며, 가장 낮은 카드를 뽑은 사람이 첫 딜러를 맡습니다. 매 라운드가 끝나면 딜러는 시계 방향으로 돌아갑니다.],
  [*13장 분배와 트럼프 공개:* 52장을 시계 방향으로 한 장씩 모두 나눕니다 (1인당 13장). 딜러의 *마지막 52번째 카드는 앞면으로 공개*해 테이블에 올려둡니다. 이 카드의 무늬가 이번 라운드의 *트럼프*이며, 딜러가 1트릭에 카드를 낼 때까지 공개 상태를 유지합니다.],
  [*13트릭 승부:* 딜러 왼쪽 사람이 아무 카드나 내어 1트릭을 시작합니다. 시계 방향으로 돌아가며 선공 무늬가 있으면 *반드시 같은 무늬*를 내야 합니다. 해당 무늬가 없을 때만 *트럼프로 제압(러프)*하거나 다른 카드를 버릴 수 있습니다. 트럼프 중 가장 높은 카드가 이기며, 트럼프가 없으면 선공 무늬 최고 카드가 이깁니다. 이긴 사람이 다음 트릭 선공을 잡습니다.],
  [*카드 서열 (강한 순):* 모든 무늬에서 *A > K > Q > J > 10 > 9 > 8 > 7 > 6 > 5 > 4 > 3 > 2* 순서입니다. *J가 10보다 강하며*, 상위 4장(A, K, Q, J)을 *아너(Honors)*라고 부릅니다.],
  [*트릭 묶음 쌓기:* 각 팀 대표 한 명이 따낸 트릭 4장을 뒷면으로 모아 가로·세로 지그재그로 쌓습니다. 6트릭 이후부터는 한눈에 득점을 세기 쉽도록 약간 띄워 놓습니다.],
  [*점수, 세트, 매치 승리:* 13트릭 중 처음 6트릭은 기본 몫(0점)입니다. 7트릭 이상 딴 팀이 *획득 트릭 − 6*점을 얻습니다 (라운드당 1–7점). 먼저 *5점*에 도달한 팀이 *1세트*를 획득하며, 즉시 *양 팀 점수가 0점으로 초기화*되어 다음 세트를 시작합니다 (초과 점수는 이월되지 않음). 먼저 *2세트*를 따면 *매치 승리*입니다.],
)

#v(2pt)
#callout[3. 실전 예시 시나리오 (2라운드로 1세트 승리)][
  *1라운드:* 동(상대)이 카드를 나누고 마지막 카드 *♥6*을 공개해 *하트(♥)*가 트럼프가 됩니다. 남(우리)이 *♠K* 선공 → 서 *♠4* → 북(파트너) *♠A*로 1트릭 승리. 4트릭에서 서가 *♦A*를 내자 다이아몬드가 없는 남이 *♥3*으로 제압(러프)해 트릭을 가져옵니다. 13트릭 종료 결과 *우리 9트릭 대 상대 4트릭*. 계산: *9 − 6 = +3점*. 스코어는 *우리 3/5점 · 상대 0/5점*.\
  *2라운드:* 딜러가 시계 방향으로 남에게 넘어가 *♣9*를 공개(클로버 트럼프). 13트릭 결과 *우리 8트릭 대 상대 5트릭*. 계산: *8 − 6 = +2점*. 합계 *5/5점* 도달 → *우리 팀 1세트 승리 (1–0)!* 양 팀 점수를 즉시 *0–0*으로 초기화하고 3라운드부터 2세트를 시작합니다.
]

#sec-title[4. 오프라인 실전 4대 팁 및 전통 용어]

#grid(
  columns: (1fr, 1fr),
  gutter: 14pt,
  [
    - *세컨드 핸드 로우:* 두 번째 순서에서는 낮게 내어 A, K 같은 상위 카드를 아낍니다.
    - *서드 핸드 하이:* 파트너가 선공하면 세 번째 순서에서는 높게 내어 네 번째 사람의 강한 카드를 빼냅니다.
  ],
  [
    - *트럼프 5장 이상이면 선공:* 초반에 상대 트럼프를 먼저 뽑아야 내 긴 무늬 카드가 안전하게 통합니다.
    - *공개 카드 기억:* 1트릭에 공개된 딜러의 트럼프 카드가 나올 때까지 남은 트럼프 장수를 셉니다.
  ],
)
#v(2pt)
#text(size: 8.2pt)[
  *전통 휘스트 용어 및 선택 규칙:* 18세기 정통 규칙에서는 기본 6트릭을 *북(Book)*, 5점 1세트를 *게임(Game)*, 2세트 선취 매치를 *러버(Rubber)*라고 부릅니다. *선택 규칙 아너(Honors):* 게임 시작 전 합의 시 트럼프 A·K·Q·J 중 3장을 쥔 팀에 +2점, 4장 모두 쥔 팀에 +4점을 줄 수 있습니다 (트릭 점수 먼저 계산, 4점에서는 아너만으로 5점 세트 승리 불가).
]

// ==================== PAGE 2: 인쇄용 점수판 ====================
#pagebreak()

#grid(
  columns: (1fr, auto),
  align: (bottom, bottom),
  [
    #text(size: 15.5pt, weight: "bold")[정통 휘스트 — 인쇄용 오프라인 점수판]
  ],
  [
    #text(size: 8.3pt, weight: "bold")[7트릭+: 트릭 − 6 = 점수  ·  5점 = 1세트 (0점 초기화)  ·  2세트 = 매치 승리]
  ],
)
#v(3pt)
#line(length: 100%, stroke: 1.2pt + black)
#v(7pt)

#let match-pad(num) = box(
  width: 100%,
  stroke: 1pt + black,
  inset: 8pt,
  [
    #grid(
      columns: (1fr, auto),
      align: (left, right),
      [#text(size: 10pt, weight: "bold")[매치 #num]],
      [#text(size: 8pt)[날짜: #box(width: 62pt, stroke: (bottom: 0.5pt + black))[]]],
    )
    #v(4pt)
    #set text(size: 8pt)
    #grid(
      columns: (1fr, 1fr),
      gutter: 8pt,
      [*우리 팀:* #box(width: 1fr, stroke: (bottom: 0.5pt + black))[]],
      [*상대 팀:* #box(width: 1fr, stroke: (bottom: 0.5pt + black))[]],
    )
    #v(5pt)
    #table(
      columns: (28pt, 30pt, 1fr, 1fr, 1fr, 1fr),
      align: (center, center, center, center, center, center),
      stroke: (x, y) => (
        top: if y == 0 { 1pt + black } else if y == 1 { 0.7pt + black } else { 0.35pt + black },
        bottom: if y == 7 { 1pt + black } else { 0.35pt + black },
        left: if x == 0 { none } else if x == 2 or x == 4 { 0.7pt + black } else { 0.35pt + black },
        right: none,
      ),
      inset: (x: 3pt, y: 8pt),
      [*판*], [*트럼프*], [*우리 트릭*], [*우리 점수*], [*상대 트릭*], [*상대 점수*],
      [1], [], [], [], [], [],
      [2], [], [], [], [], [],
      [3], [], [], [], [], [],
      [4], [], [], [], [], [],
      [5], [], [], [], [], [],
      [6], [], [], [], [], [],
      [7], [], [], [], [], [],
    )
    #v(5pt)
    #grid(
      columns: (1fr, 1fr),
      gutter: 8pt,
      [
        *우리 세트:* #h(3pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 1세트 #h(4pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2세트
      ],
      [
        *상대 세트:* #h(3pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 1세트 #h(4pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2세트
      ],
    )
    #v(4pt)
    #grid(
      columns: (auto, 1fr, auto),
      align: horizon,
      gutter: 6pt,
      [*매치 승자:*],
      box(width: 100%, stroke: (bottom: 0.6pt + black))[],
      [#box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2–0 완승],
    )
  ],
)

#grid(
  columns: (1fr, 1fr),
  gutter: 12pt,
  row-gutter: 12pt,
  match-pad(1),
  match-pad(2),
  match-pad(3),
  match-pad(4),
)

#v(6pt)
#align(center)[
  #text(size: 8pt)[
    *기록 요령:* *트럼프* 칸에 공개 무늬(♠ ♥ ♦ ♣) 기록  ·  양 팀 *트릭* 합은 항상 13  ·  *점수* = 트릭 − 6 (7트릭 이상만 득점). 한 팀이 5점을 채운 라운드 아래에 줄을 긋고 0–0부터 다음 세트를 기록하세요.
  ]
]
