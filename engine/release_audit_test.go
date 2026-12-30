package engine

import (
	"math"
	"math/rand/v2"
	"testing"
)

func TestSortHandAndRNGGuards(t *testing.T) {
	// Invalid cards in SortHand must not panic.
	sorted := SortHand([]Card{NoCard, MakeCard(SuitHearts, RankA), Card(99), MakeCard(SuitSpades, Rank2)}, SuitHearts)
	if len(sorted) != 4 {
		t.Fatalf("expected 4 cards, got %d", len(sorted))
	}
	if sorted[0] != MakeCard(SuitHearts, RankA) {
		t.Fatalf("expected trump Ace first, got %v", sorted[0])
	}

	// Invalid suit Symbol must return "?".
	if got := Suit(-1).Symbol(); got != "?" {
		t.Fatalf("Suit(-1).Symbol() = %q, want ?", got)
	}
	if got := Suit(9).Symbol(); got != "?" {
		t.Fatalf("Suit(9).Symbol() = %q, want ?", got)
	}

	// Nil RNG guards in exported functions must not panic.
	deck := ShuffleDeck(nil)
	if len(deck) != DeckSize {
		t.Fatalf("ShuffleDeck(nil) returned %d cards", len(deck))
	}

	st := NewTutorialRound()
	belief := BuildBelief(st, 0)
	if c := SelectTacticalCard(st, 0, &belief, nil, 0); c == NoCard {
		t.Fatal("SelectTacticalCard with nil rng returned NoCard")
	}
	if dec := ChoosePlayCardWithLevel(st, 0, DifficultyCasual, -1, nil); dec.Card == NoCard {
		t.Fatal("ChoosePlayCardWithLevel with nil rng returned NoCard")
	}
	if dec := ComputeDecision(st, 0, DifficultyCasual, nil); dec.Card == NoCard {
		t.Fatal("ComputeDecision with nil rng returned NoCard")
	}
}

func TestResolveEffectiveLevelAllBranches(t *testing.T) {
	cases := []struct {
		diff Difficulty
		lvl  int
		want int
	}{
		{DifficultyCasual, -1, 15},
		{DifficultyClub, -1, 55},
		{DifficultyMaster, -1, 85},
		{DifficultyAdaptive, -1, 50},
		{DifficultyAdaptive, 0, 0},
		{DifficultyAdaptive, 73, 73},
		{DifficultyAdaptive, 150, 100},
		{Difficulty("unknown"), -1, 55},
		{Difficulty("unknown"), 42, 42},
		{Difficulty("unknown"), 120, 100},
	}
	for _, tc := range cases {
		if got := ResolveEffectiveLevel(tc.diff, tc.lvl); got != tc.want {
			t.Fatalf("ResolveEffectiveLevel(%q, %d) = %d, want %d", tc.diff, tc.lvl, got, tc.want)
		}
	}
}

func TestBuildBeliefBoundsAndZeroTurnUp(t *testing.T) {
	// Zero-value TurnUpCard (Card(0) == ♠2) held by viewer must NOT be double-counted as KnownDealerC.
	st := &State{
		Dealer:        3,
		CurrentPlayer: 0,
		TrumpSuit:     SuitSpades,
		TurnUpCard:    Card(0), // ♠2
		Phase:         PhasePlaying,
	}
	st.Hands[0] = []Card{Card(0), MakeCard(SuitHearts, RankA)}
	st.Hands[1] = []Card{MakeCard(SuitDiamonds, Rank2), MakeCard(SuitDiamonds, Rank3)}
	st.Hands[2] = []Card{MakeCard(SuitClubs, Rank2), MakeCard(SuitClubs, Rank3)}
	st.Hands[3] = []Card{MakeCard(SuitHearts, Rank2), MakeCard(SuitHearts, Rank3)}

	b := BuildBelief(st, 0)
	if b.KnownDealerC != NoCard {
		t.Fatalf("expected KnownDealerC == NoCard when viewer holds TurnUpCard, got %v", b.KnownDealerC)
	}
	for _, c := range b.UnseenCards {
		if c == Card(0) {
			t.Fatal("viewer's own ♠2 appeared in UnseenCards")
		}
	}

	// Out-of-range TurnUpCard, viewer, and trick plays must not panic.
	stBad := st.Clone()
	stBad.TurnUpCard = Card(999)
	stBad.CurrentTrick = []TrickPlay{{Player: -1, Card: Card(0)}, {Player: 0, Card: Card(999)}}
	_ = BuildBelief(stBad, -1)
	_ = BuildBelief(stBad, 9)
}

func TestSampleDeterminizedWorldVoidSatisfactionAndMismatch(t *testing.T) {
	rng := rand.New(rand.NewPCG(77, 88))
	st := NewRound(3, 1, MatchScore{GameGoal: 5}, rng, nil)
	b := BuildBelief(st, 0)

	// Mark Seat 1 void in Spades and Seat 2 void in Hearts.
	b.Voids[1][SuitSpades] = true
	b.Voids[2][SuitHearts] = true

	for iter := 0; iter < 20; iter++ {
		sim := sampleDeterminizedWorld(st, 0, &b, rng)
		for _, c := range sim.Hands[1] {
			if c.Suit() == SuitSpades {
				t.Fatalf("iter %d: dealt Spade %v to Seat 1 despite known Spade void", iter, c)
			}
		}
		for _, c := range sim.Hands[2] {
			if c.Suit() == SuitHearts {
				t.Fatalf("iter %d: dealt Heart %v to Seat 2 despite known Heart void", iter, c)
			}
		}
	}

	// Malformed state where UnseenCards > sum(slots.need) must not panic with rng.IntN(0).
	stShort := st.Clone()
	stShort.Hands[1] = stShort.Hands[1][:2]
	stShort.Hands[2] = stShort.Hands[2][:2]
	stShort.Hands[3] = stShort.Hands[3][:2]
	sim := sampleDeterminizedWorld(stShort, 0, &b, rng)
	if len(sim.Hands[1]) != 2 || len(sim.Hands[2]) != 2 || len(sim.Hands[3]) != 2 {
		t.Fatalf("unexpected hand sizes on short-slot determinization: %d %d %d",
			len(sim.Hands[1]), len(sim.Hands[2]), len(sim.Hands[3]))
	}
}

func TestPlayTiebreakStrictlyBelowSingleWorldTrickDelta(t *testing.T) {
	// At maximum rollout depth (115 worlds), one extra trick in one world adds 10.0/115 ≈ 0.087.
	// playTiebreak must remain strictly smaller in magnitude so it never overrides a real PIMC trick gain.
	const maxSingleWorldDelta = 10.0 / 115.0
	st := NewTutorialRound()
	// Create a mid-trick state where partner is winning and player considers overtaking with trump Ace.
	st.TrickLeadSuit = SuitClubs
	st.CurrentTrick = []TrickPlay{
		{Player: 1, Card: MakeCard(SuitClubs, Rank5)},
		{Player: 2, Card: MakeCard(SuitClubs, RankK)},
		{Player: 3, Card: MakeCard(SuitClubs, Rank2)},
	}
	for c := Card(0); c < DeckSize; c++ {
		tb := math.Abs(playTiebreak(st, 0, c))
		if tb >= maxSingleWorldDelta {
			t.Fatalf("playTiebreak for %v = %.4f >= single-world trick delta %.4f", c, tb, maxSingleWorldDelta)
		}
	}
}

func TestRolloutPreservesFourthSeatTrickVoids(t *testing.T) {
	// On 4th seat when player ruffs (showing void in lead suit), ChoosePlayCardWithLevel must
	// evaluate cleanly without losing void signals after trick completion.
	st := &State{
		Dealer:        3,
		CurrentPlayer: 0,
		TrumpSuit:     SuitHearts,
		TurnUpCard:    NoCard,
		Phase:         PhasePlaying,
		TrickNumber:   11,
		TrickLeadSuit: SuitDiamonds,
		CurrentTrick: []TrickPlay{
			{Player: 1, Card: MakeCard(SuitDiamonds, RankA)},
			{Player: 2, Card: MakeCard(SuitDiamonds, Rank5)},
			{Player: 3, Card: MakeCard(SuitDiamonds, Rank9)},
		},
	}
	st.Hands[0] = []Card{MakeCard(SuitHearts, RankA), MakeCard(SuitClubs, Rank2), MakeCard(SuitClubs, Rank3)}
	st.Hands[1] = []Card{MakeCard(SuitDiamonds, RankK), MakeCard(SuitClubs, RankA)}
	st.Hands[2] = []Card{MakeCard(SuitDiamonds, RankQ), MakeCard(SuitSpades, RankA)}
	st.Hands[3] = []Card{MakeCard(SuitDiamonds, RankJ), MakeCard(SuitSpades, RankK)}

	rng := rand.New(rand.NewPCG(99, 100))
	dec := ChoosePlayCardWithLevel(st, 0, DifficultyClub, -1, rng)
	if dec.Card != MakeCard(SuitHearts, RankA) {
		t.Fatalf("expected 4th-seat ruff with ♥A, got %v", dec.Card)
	}
}

func TestZeroInformationLeakAcrossAllSeats(t *testing.T) {
	// Verify decisions for seats 0, 1, 2, 3 depend ONLY on public state + viewer's own hand,
	// even after Trick 1 when TurnUpVisible is false while TurnUpCard remains in Dealer's hand.
	rng := rand.New(rand.NewPCG(1234, 5678))
	st := NewRound(3, 1, MatchScore{GameGoal: 5}, rng, nil)
	// Play one full trick so TurnUpVisible becomes false.
	for i := 0; i < 4; i++ {
		p := st.CurrentPlayer
		leg := AnalyzeHandLegality(st, p)
		// Avoid playing Dealer's TurnUpCard so it stays in hand while TurnUpVisible == false.
		pick := leg.LegalCards[0]
		if p == st.Dealer && pick == st.TurnUpCard && len(leg.LegalCards) > 1 {
			pick = leg.LegalCards[1]
		}
		var err error
		st, err = ApplyPlay(st, p, pick)
		if err != nil {
			t.Fatalf("trick 1 play %d failed: %v", i, err)
		}
	}

	viewer := st.CurrentPlayer
	// Permute hidden cards among the 3 non-viewer seats (keeping hand sizes identical and Dealer's TurnUpCard on Dealer).
	stAlt := st.Clone()
	var others []int
	for p := 0; p < NumPlayers; p++ {
		if p != viewer {
			others = append(others, p)
		}
	}
	// Swap first non-TurnUp card between two non-viewer seats.
	pA, pB := others[0], others[1]
	idxA, idxB := -1, -1
	for i, c := range stAlt.Hands[pA] {
		if c != stAlt.TurnUpCard {
			idxA = i
			break
		}
	}
	for i, c := range stAlt.Hands[pB] {
		if c != stAlt.TurnUpCard {
			idxB = i
			break
		}
	}
	if idxA >= 0 && idxB >= 0 {
		stAlt.Hands[pA][idxA], stAlt.Hands[pB][idxB] = stAlt.Hands[pB][idxB], stAlt.Hands[pA][idxA]
	}

	dec1 := ComputeDecision(st, viewer, DifficultyClub, rand.New(rand.NewPCG(555, 666)))
	dec2 := ComputeDecision(stAlt, viewer, DifficultyClub, rand.New(rand.NewPCG(555, 666)))
	if dec1.Card != dec2.Card || dec1.WinRatePct != dec2.WinRatePct {
		t.Fatalf("seat %d decision leaked hidden cards: %+v vs %+v", viewer, dec1, dec2)
	}
}

func TestCryptoRNGAndShuffleUniformity(t *testing.T) {
	r1 := NewCryptoRNG()
	r2 := NewCryptoRNG()
	d1 := ShuffleDeck(r1)
	d2 := ShuffleDeck(r2)

	same := true
	for i := 0; i < DeckSize; i++ {
		if d1[i] != d2[i] {
			same = false
			break
		}
	}
	if same {
		t.Fatal("two independent NewCryptoRNG() shuffles produced identical 52-card decks")
	}

	// Verify exact permutation integrity and rough seat distribution across 400 deals
	const deals = 400
	var seatCounts [DeckSize][NumPlayers]int
	rng := NewCryptoRNG()
	for n := 0; n < deals; n++ {
		deck := ShuffleDeck(rng)
		if len(deck) != DeckSize {
			t.Fatalf("deal %d returned %d cards", n, len(deck))
		}
		var seen [DeckSize]bool
		for i, c := range deck {
			if c < 0 || int(c) >= DeckSize || seen[c] {
				t.Fatalf("deal %d invalid/duplicate card %d", n, c)
			}
			seen[c] = true
			seatCounts[c][i/HandSize]++
		}
	}
	// Expected count per (card, seat) = 100, std dev = sqrt(400 * 0.25 * 0.75) = 8.66; 6-sigma band [48, 152]
	for c := 0; c < DeckSize; c++ {
		for p := 0; p < NumPlayers; p++ {
			cnt := seatCounts[c][p]
			if cnt < 48 || cnt > 152 {
				t.Fatalf("card %d seat %d count %d outside 6-sigma uniformity band [48, 152]", c, p, cnt)
			}
		}
	}
}
