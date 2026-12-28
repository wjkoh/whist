// Classic 4-Player Partnership Whist — Offline Play Guide & Printable Scorecard (US Letter, Monochrome Laser Optimized)
// Reproducible open-source print kit for https://whist.wjkoh.com

#set page(
  paper: "us-letter",
  margin: (top: 0.55in, bottom: 0.52in, left: 0.62in, right: 0.62in),
  fill: white,
  footer: context [
    #line(length: 100%, stroke: 0.4pt + black)
    #v(2pt)
    #set text(size: 7.8pt, fill: black)
    #grid(
      columns: (1fr, auto),
      [Classic Whist Offline Play Kit · whist.wjkoh.com · Open Source (github.com/wjkoh/whist)],
      [Page #counter(page).display("1 / 1", both: true)],
    )
  ],
)

#set text(
  font: ("Helvetica Neue", "Helvetica", "Apple Symbols"),
  size: 9.5pt,
  fill: black,
)
#set par(leading: 0.54em, spacing: 0.68em)

#let sec-title(t) = {
  v(6pt)
  text(size: 11pt, weight: "bold", fill: black)[#t]
  v(2pt)
}

#let callout(title, body) = block(
  width: 100%,
  inset: (left: 10pt, top: 5pt, bottom: 5pt, right: 6pt),
  stroke: (left: 2.5pt + black),
  [
    #text(size: 9.5pt, weight: "bold")[#title]
    #v(2pt)
    #body
  ],
)

// ==================== PAGE 1: OFFLINE PLAY GUIDE ====================

#grid(
  columns: (1fr, auto),
  align: (bottom, bottom),
  [
    #text(size: 17pt, weight: "bold", tracking: 0.4pt)[CLASSIC WHIST]
    #h(7pt)
    #text(size: 9.8pt, weight: "medium")[Offline Guide & Scorecard]
  ],
  [
    #text(size: 8.2pt)[Print double-sided (US Letter) · Flip on long edge]
  ],
)
#v(3pt)
#line(length: 100%, stroke: 1.2pt + black)
#v(4pt)

// What You Need + Seating Diagram side-by-side
#grid(
  columns: (1.45fr, 1fr),
  gutter: 16pt,
  [
    #text(size: 11pt, weight: "bold")[1. What You Need]
    #v(3pt)
    - *One standard 52-card deck* (remove both Jokers).
    - *Four players* divided into two fixed teams of two. Partners sit directly across the table from each other (North–South vs. East–West).
    - *Pen and Page 2* (the printable scorecard on the reverse side).
    - *About 15 to 25 minutes* for a complete Best-of-3 Match.
  ],
  [
    #align(center)[
      #box(stroke: 0.8pt + black, inset: 7pt, width: 100%)[
        #set text(size: 8.4pt)
        #align(center)[*Table Seating (Fixed 2 vs. 2)*]
        #v(4pt)
        #grid(
          columns: (1fr, 1.15fr, 1fr),
          align: center + horizon,
          row-gutter: 4pt,
          [], [*North (Us)*], [],
          [*West*\ (Them)],
          box(stroke: 0.6pt + black, inset: (x: 6pt, y: 5pt))[Turn-Up\ Trump Card],
          [*East*\ (Them)],
          [], [*South (Us)*\ _First Lead Left of Dealer_], [],
        )
      ]
    ]
  ],
)

#sec-title[2. Step-by-Step Real-World Play]

#enum(
  tight: false,
  spacing: 4.5pt,
  [*Cut for Partners and First Dealer:* Spread the shuffled deck face-down. Each player draws one card (Ace is low for cutting). The two lowest cards partner together, and the lowest card overall deals first. Dealing rotates clockwise after each round.],
  [*Deal 13 Cards and Turn Up Trump:* Deal all 52 cards one at a time clockwise (13 cards each). Turn the dealer's *final 52nd card face-up* on the table. Its suit is the *Trump suit* for this round. Leave that card face-up until the dealer plays to Trick 1, then pick it up into the dealer's hand.],
  [*Play 13 Tricks:* The player to the dealer's left leads any card to start Trick 1. Going clockwise, every player *must follow the led suit* if able. If void (no cards of that suit), play any *Trump* to ruff or discard any other card. Highest Trump wins the trick; if no Trump was played, the highest card of the led suit wins. The winner leads the next trick.],
  [*Rank Order (High to Low):* *A > K > Q > J > 10 > 9 > 8 > 7 > 6 > 5 > 4 > 3 > 2* in every suit. Notice *J beats 10*. The top four cards (A, K, Q, J) are called *Honors*.],
  [*Stack Tricks Face-Down (Zig-Zag Book):* One player per team collects each won trick face-down in a neat stack, alternating vertical and horizontal cards so both teams can count past 6 at a glance.],
  [*Score Points, Sets, and Match:* The first 6 tricks of a 13-trick round score 0 points. The winning team takes 7 or more tricks and scores *Tricks Won − 6* points (1 to 7 points per round). First team to *5 points* wins *1 Set*, and *both teams reset to 0 points* for the next Set (excess points do not carry over). First team to win *2 Sets* wins the *Match*.],
)

#v(2pt)
#callout[3. Real-World Worked Example (Two Rounds to Win Set 1)][
  *Round 1:* East deals and turns up *♥6*, making *Hearts (♥) Trump*. South leads *♠K*; West plays *♠4*, North follows with *♠A* (wins Trick 1 for Us), East plays *♠2*. On Trick 4, West leads *♦A*; South has no Diamonds (void) and ruffs with *♥3*, winning the trick with Trump. After 13 tricks, *Us win 9 tricks* and *Them win 4 tricks*. Math: `9 − 6 = +3 pts` for Us, `0 pts` for Them. Score is now *Us 3/5 · Them 0/5*.\
  *Round 2:* Deal rotates clockwise to South, who turns up *♣9* (Clubs Trump). After 13 tricks, *Us win 8 tricks* and *Them win 5 tricks*. Math: `8 − 6 = +2 pts` for Us. Total reaches *5/5 pts* → *Us win Set 1 (1–0)!* Both teams immediately reset to *0/5 pts* and deal Round 3 to begin Set 2.
]

#sec-title[4. Four Tabletop Rules of Thumb & Classic Terms]

#grid(
  columns: (1fr, 1fr),
  gutter: 14pt,
  [
    - *Second Hand Low:* Playing 2nd to a trick, play low to save Aces and Kings for later.
    - *Third Hand High:* When your partner leads, play your highest card to force out the 4th player's top card.
  ],
  [
    - *Draw Trumps with 5+:* Holding 5 or more trumps, lead trumps early so opponents cannot ruff your winners.
    - *Track the Turn-Up Card:* Everyone saw the dealer's Trump card on Trick 1; count trumps until it falls.
  ],
)
#v(2pt)
#text(size: 8.4pt)[
  *Traditional Names & Optional Rule:* Classic 18th-century Whist calls the 6-trick baseline the *Book*, a 5-point Set a *Game*, and a Best-of-3 Match a *Rubber*. *Optional Classic Honors:* before dealing, groups may agree to award +2 pts for holding 3 of the 4 trump Honors (A, K, Q, J) or +4 pts for all 4 (tricks count before honors, and honors alone cannot win the 5th point from 4).
]

// ==================== PAGE 2: PRINTABLE SCORECARD ====================
#pagebreak()

#grid(
  columns: (1fr, auto),
  align: (bottom, bottom),
  [
    #text(size: 15pt, weight: "bold", tracking: 0.4pt)[CLASSIC WHIST SCORECARD]
  ],
  [
    #text(size: 8.4pt, weight: "bold")[7+ tricks: Tricks − 6 = pts  ·  5 pts = 1 Set (reset to 0)  ·  2 Sets = Match Win]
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
      [#text(size: 10pt, weight: "bold")[MATCH #num]],
      [#text(size: 8.2pt)[Date: #box(width: 62pt, stroke: (bottom: 0.5pt + black))[]]],
    )
    #v(4pt)
    #set text(size: 8.2pt)
    #grid(
      columns: (1fr, 1fr),
      gutter: 8pt,
      [*US:* #box(width: 1fr, stroke: (bottom: 0.5pt + black))[]],
      [*THEM:* #box(width: 1fr, stroke: (bottom: 0.5pt + black))[]],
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
      [*Rnd*], [*Tr.*], [*Us Trk*], [*Us Pts*], [*Thm Trk*], [*Thm Pts*],
      [1], [], [], [], [], [],
      [2], [], [], [], [], [],
      [3], [], [], [], [], [],
      [4], [], [], [], [], [],
      [5], [], [], [], [], [],
      [6], [], [], [], [], [],
      [7], [], [], [], [], [],
    )
    #v(6pt)
    #grid(
      columns: (1fr, 1fr),
      gutter: 6pt,
      [
        *US Sets:* #h(2pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 1 #h(5pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2
      ],
      [
        *THEM Sets:* #h(2pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 1 #h(5pt) #box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2
      ],
    )
    #v(6pt)
    #grid(
      columns: (auto, 1fr, auto),
      align: horizon,
      gutter: 6pt,
      [*Match Winner:*],
      box(width: 100%, stroke: (bottom: 0.6pt + black))[],
      [#box(width: 8pt, height: 8pt, stroke: 0.8pt + black)[] 2–0 Sweep],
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
  #text(size: 8.2pt)[
    *Quick Key:* *Tr.* = Turned-up Trump suit (♠ ♥ ♦ ♣)  ·  *Trk* = Tricks won (sum of both teams = 13)  ·  *Pts* = Tricks − 6 (only 7+ scores). Circle or underline the row where a team hits 5 pts to mark Set reset to 0–0.
  ]
]
