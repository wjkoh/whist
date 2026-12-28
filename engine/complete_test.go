package engine

import (
	"encoding/json"
	"math/rand/v2"
	"testing"
)

func TestCardHelpersAndSortHand(t *testing.T) {
	if Card(-1).Suit() != -1 || Card(DeckSize).Suit() != -1 {
		t.Fatal("out-of-range cards must return suit -1")
	}
	if Card(-1).Rank() != -1 || Card(DeckSize).Rank() != -1 {
		t.Fatal("out-of-range cards must return rank -1")
	}
	if Card(-1).String() != "?" || Card(DeckSize).String() != "?" {
		t.Fatal("out-of-range cards must stringify to ?")
	}
	if Suit(99).Symbol() != "?" {
		t.Fatal("unknown suit must return ? symbol")
	}
	if !MakeCard(SuitSpades, RankJ).IsHonor() || MakeCard(SuitSpades, Rank10).IsHonor() {
		t.Fatal("honors must be J, Q, K, A only")
	}
	if MakeCard(SuitSpades, RankA).String() != "♠A" {
		t.Fatalf("unexpected Card.String(): %s", MakeCard(SuitSpades, RankA).String())
	}

	// Verify SortHand places trump suit first in descending rank order for all 4 trump suits.
	sample := []Card{
		MakeCard(SuitClubs, Rank2),
		MakeCard(SuitHearts, Rank9),
		MakeCard(SuitSpades, RankA),
		MakeCard(SuitDiamonds, RankK),
		MakeCard(SuitHearts, RankA),
	}
	for _, trump := range AllSuits {
		sorted := SortHand(sample, trump)
		if sorted[0].Suit() != trump {
			t.Fatalf("expected trump %v first in SortHand, got %v", trump, sorted)
		}
	}
}

func TestNewRoundGuardsAndCloneIsolation(t *testing.T) {
	// nil rng + negative dealer + invalid customDeck should not panic and must produce valid 52-card deal.
	badDeck := make([]Card, DeckSize)
	for i := range badDeck {
		badDeck[i] = Card(0) // duplicates -> rejected
	}
	st := NewRound(-3, 0, MatchScore{GameGoal: 0}, nil, badDeck)
	if st.Dealer != 1 || st.RoundNumber != 1 || st.Match.GameGoal != DefaultGameGoal {
		t.Fatalf("unexpected normalized NewRound: dealer=%d round=%d goal=%d", st.Dealer, st.RoundNumber, st.Match.GameGoal)
	}

	// Clone deep-copy isolation
	cl := st.Clone()
	cl.Hands[0][0] = MakeCard(SuitClubs, Rank2)
	if st.Hands[0][0] == MakeCard(SuitClubs, Rank2) && len(st.Hands[0]) > 0 {
		// Only assert if different from original
		if cl.Hands[0][0] == st.Hands[0][0] {
			cl.Hands[0][0] = MakeCard(SuitClubs, Rank3)
		}
	}
	if st.Hands[0][0] == cl.Hands[0][0] {
		t.Fatal("mutating cloned hand mutated original state")
	}

	// JSON round-trip including Card(0) (2♠)
	b, err := json.Marshal(st)
	if err != nil {
		t.Fatalf("marshal error: %v", err)
	}
	var rt State
	if err := json.Unmarshal(b, &rt); err != nil {
		t.Fatalf("unmarshal error: %v", err)
	}
	if rt.TurnUpCard != st.TurnUpCard || rt.Dealer != st.Dealer {
		t.Fatalf("JSON round-trip mismatch: %+v vs %+v", rt, st)
	}
}

func TestApplyPlayErrorsTurnUpPickupAndRuffEvents(t *testing.T) {
	rng := rand.New(rand.NewPCG(11, 22))
	st := NewRound(3, 1, MatchScore{GameGoal: 5}, rng, nil)

	// Invalid player bounds in AnalyzeHandLegality
	if leg := AnalyzeHandLegality(st, -1); len(leg.LegalCards) != 0 {
		t.Fatal("negative player must return empty legal cards")
	}
	if leg := AnalyzeHandLegality(st, 99); len(leg.LegalCards) != 0 {
		t.Fatal("out-of-bounds player must return empty legal cards")
	}

	// Wrong turn error
	if _, err := ApplyPlay(st, 1, st.Hands[1][0]); err == nil {
		t.Fatal("expected error when playing out of turn")
	}

	// TurnUpVisible stays true for plays 1..3 of Trick 1, flips false on play 4 (Dealer plays).
	cur := st
	for step := 0; step < 3; step++ {
		p := cur.CurrentPlayer
		leg := AnalyzeHandLegality(cur, p)
		var err error
		cur, err = ApplyPlay(cur, p, leg.LegalCards[0])
		if err != nil {
			t.Fatalf("play %d error: %v", step, err)
		}
		if !cur.TurnUpVisible {
			t.Fatalf("TurnUpVisible flipped early on play %d (dealer=%d, player=%d)", step+1, cur.Dealer, p)
		}
	}
	// 4th play: Dealer plays -> TurnUpVisible becomes false.
	p := cur.CurrentPlayer
	leg := AnalyzeHandLegality(cur, p)
	var err error
	cur, err = ApplyPlay(cur, p, leg.LegalCards[0])
	if err != nil {
		t.Fatalf("dealer play error: %v", err)
	}
	if cur.TurnUpVisible {
		t.Fatal("TurnUpVisible must become false once Dealer plays to Trick 1")
	}

	// Under-ruff must NOT set WasRuff = true, while over-ruff MUST set WasRuff = true.
	ruffSt := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 2,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitSpades, RankA)},
			{Player: 1, Card: MakeCard(SuitHearts, Rank9)}, // ruff
		},
	}
	ruffSt.Hands[2] = []Card{MakeCard(SuitHearts, Rank4), MakeCard(SuitHearts, RankQ), MakeCard(SuitClubs, Rank2)}
	ruffSt.Hands[3] = []Card{MakeCard(SuitSpades, Rank2), MakeCard(SuitClubs, Rank3), MakeCard(SuitDiamonds, Rank4)}

	afterUnder, err := ApplyPlay(ruffSt, 2, MakeCard(SuitHearts, Rank4))
	if err != nil {
		t.Fatalf("under-ruff apply error: %v", err)
	}
	if afterUnder.LastEvent.WasRuff {
		t.Fatal("under-ruff (4♥ behind 9♥) must NOT set WasRuff=true")
	}
	afterOver, err := ApplyPlay(ruffSt, 2, MakeCard(SuitHearts, RankQ))
	if err != nil {
		t.Fatalf("over-ruff apply error: %v", err)
	}
	if !afterOver.LastEvent.WasRuff {
		t.Fatal("over-ruff (Q♥ over 9♥) MUST set WasRuff=true")
	}

	// Trump-led trick must NOT set WasRuff = true.
	trumpLeadSt := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 1,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitHearts,
		CurrentTrick:  []TrickPlay{{Player: 0, Card: MakeCard(SuitHearts, Rank5)}},
	}
	trumpLeadSt.Hands[1] = []Card{MakeCard(SuitHearts, RankK), MakeCard(SuitClubs, Rank2)}
	afterTrumpFollow, err := ApplyPlay(trumpLeadSt, 1, MakeCard(SuitHearts, RankK))
	if err != nil {
		t.Fatalf("trump follow error: %v", err)
	}
	if afterTrumpFollow.LastEvent.WasRuff {
		t.Fatal("following a trump lead must NOT set WasRuff=true")
	}
}

func TestScoringEdgeCasesHonorsAndGameGoals(t *testing.T) {
	// 1. Tricks before Honors: Team 0 at 4/5 wins 7 tricks (+1 -> Game), Team 1 holds 4 honors -> 0 honors scored.
	st := &State{
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{4, 0}},
		TricksWonByTeam: [2]int{7, 6},
		InitialHonors:   [2]int{0, 4},
	}
	res := scoreRound(st)
	if res.GameWonBy != 0 || res.HonorPoints != [2]int{0, 0} {
		t.Fatalf("tricks must count before honors: %+v", res)
	}

	// 2. Losing team wins Game via Honors (Team 0 wins 7 tricks 0->1; Team 1 starts 2/5 with 4 honors -> wins Game!).
	st2 := &State{
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{0, 2}},
		TricksWonByTeam: [2]int{7, 6},
		InitialHonors:   [2]int{0, 4},
	}
	res2 := scoreRound(st2)
	if res2.WinningTeam != 0 || res2.GameWonBy != 1 || res2.HonorPoints[1] != 3 {
		t.Fatalf("team 1 should win game via honors from 2/5: %+v", res2)
	}

	// 3. Split honors (2-2) award 0 honor points.
	st3 := &State{
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{0, 0}},
		TricksWonByTeam: [2]int{7, 6},
		InitialHonors:   [2]int{2, 2},
	}
	if res3 := scoreRound(st3); res3.HonorPoints != [2]int{0, 0} {
		t.Fatalf("split honors must award 0, got %+v", res3.HonorPoints)
	}

	// 4. Alternative GameGoal=10: honors blocked at 9/10, allowed at 8/10.
	st10Blocked := &State{
		Match:           MatchScore{GameGoal: 10, HonorsEnabled: true, Points: [2]int{9, 0}},
		TricksWonByTeam: [2]int{6, 7},
		InitialHonors:   [2]int{4, 0},
	}
	if r := scoreRound(st10Blocked); r.HonorPoints[0] != 0 {
		t.Fatalf("honors must be blocked at 9/10: %+v", r)
	}

	// 5. Full sweep 13-0 scores +7 and wins a 7-point game in one hand.
	stSweep := &State{
		Match:           MatchScore{GameGoal: 7, HonorsEnabled: false, Points: [2]int{0, 0}},
		TricksWonByTeam: [2]int{13, 0},
	}
	if r := scoreRound(stSweep); r.TrickPoints[0] != 7 || r.GameWonBy != 0 {
		t.Fatalf("13-0 sweep must score +7 and win 7-pt game: %+v", r)
	}

	// 6. Mid-match GameGoal reduction (Team 0 had 6 pts under goal=10, goal lowered to 5, Team 1 wins 7-6 -> Team 0 not stranded).
	stReduced := &State{
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: false, Points: [2]int{6, 0}},
		TricksWonByTeam: [2]int{6, 7},
	}
	if r := scoreRound(stReduced); r.GameWonBy != 0 {
		t.Fatalf("lowering GameGoal below existing points must award Game instead of stranding: %+v", r)
	}
}

func TestBeliefInvariantsAndZeroCheating(t *testing.T) {
	rng := rand.New(rand.NewPCG(555, 666))
	st := NewRound(3, 1, MatchScore{GameGoal: 5}, rng, nil)

	// Play 2 tricks so public history exists
	for i := 0; i < 8; i++ {
		p := st.CurrentPlayer
		leg := AnalyzeHandLegality(st, p)
		var err error
		st, err = ApplyPlay(st, p, leg.LegalCards[0])
		if err != nil {
			t.Fatalf("setup play error: %v", err)
		}
	}

	// Zero-cheating test: rotate hidden hands among seats 1, 2, 3 while keeping Seat 0 and public history identical.
	stSwapped := st.Clone()
	stSwapped.Hands[1], stSwapped.Hands[2], stSwapped.Hands[3] = stSwapped.Hands[2], stSwapped.Hands[3], stSwapped.Hands[1]

	b1 := BuildBelief(st, 0)
	b2 := BuildBelief(stSwapped, 0)
	if b1.KnownDealerC != b2.KnownDealerC || b1.PartnerLead != b2.PartnerLead || b1.Voids != b2.Voids || b1.RemainingSuit != b2.RemainingSuit {
		t.Fatal("BuildBelief leaked hidden hand information!")
	}
	if len(b1.UnseenCards) != len(b2.UnseenCards) {
		t.Fatal("UnseenCards differed across swapped hidden hands")
	}

	if st.CurrentPlayer == 0 {
		d1 := ChoosePlayCard(st, 0, DifficultyClub, rand.New(rand.NewPCG(99, 100)))
		d2 := ChoosePlayCard(stSwapped, 0, DifficultyClub, rand.New(rand.NewPCG(99, 100)))
		if d1.Card != d2.Card {
			t.Fatalf("AI cheated! Chose %s vs %s when only hidden opponent cards were swapped", d1.Card, d2.Card)
		}
	}

	// Verify sampleDeterminizedWorld conserves all 52 cards and respects KnownDealerC & Voids.
	stVoid := NewRound(3, 1, MatchScore{GameGoal: 5}, rand.New(rand.NewPCG(12, 34)), nil)
	b := BuildBelief(stVoid, 0)
	if b.KnownDealerC != stVoid.TurnUpCard {
		t.Fatalf("expected non-dealer to know TurnUpCard %s, got %s", stVoid.TurnUpCard, b.KnownDealerC)
	}
	world := sampleDeterminizedWorld(stVoid, 0, &b, rand.New(rand.NewPCG(7, 8)))
	if !ContainsCard(world.Hands[stVoid.Dealer], stVoid.TurnUpCard) {
		t.Fatal("determinized world must pin TurnUpCard to Dealer")
	}
	var seen [DeckSize]bool
	for p := 0; p < NumPlayers; p++ {
		for _, c := range world.Hands[p] {
			if seen[c] {
				t.Fatalf("duplicate card %s in determinized world", c)
			}
			seen[c] = true
		}
	}
}

func TestWhistAIHeuristicRegressions(t *testing.T) {
	rng := rand.New(rand.NewPCG(42, 43))

	// 1. 3rd-hand high on trump leads: partner leads low trump ♥4, 2nd plays ♥2 -> 3rd seat MUST play ♥K, not duck ♥5!
	st1 := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 2,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitHearts,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitHearts, Rank4)},
			{Player: 1, Card: MakeCard(SuitHearts, Rank2)},
		},
	}
	st1.Hands[2] = []Card{MakeCard(SuitHearts, RankK), MakeCard(SuitHearts, Rank5), MakeCard(SuitClubs, Rank3)}
	b1 := BuildBelief(st1, 2)
	if got := SelectTacticalCard(st1, 2, &b1, rng, 0); got != MakeCard(SuitHearts, RankK) {
		t.Fatalf("3rd seat on trump lead must play high (K♥), got %s", got)
	}

	// 2. 3rd-hand touching equals: holding K-Q-J plays J (bottom of top sequence); holding A-7-6 plays A (not 6!).
	st2 := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 2,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitSpades, Rank4)},
			{Player: 1, Card: MakeCard(SuitSpades, Rank5)},
		},
	}
	st2.Hands[2] = []Card{MakeCard(SuitSpades, RankK), MakeCard(SuitSpades, RankQ), MakeCard(SuitSpades, RankJ)}
	b2 := BuildBelief(st2, 2)
	if got := SelectTacticalCard(st2, 2, &b2, rng, 0); got != MakeCard(SuitSpades, RankJ) {
		t.Fatalf("3rd seat holding K-Q-J must play bottom equal J♠, got %s", got)
	}

	st2b := st2.Clone()
	st2b.Hands[2] = []Card{MakeCard(SuitSpades, RankA), MakeCard(SuitSpades, Rank7), MakeCard(SuitSpades, Rank6)}
	b2b := BuildBelief(st2b, 2)
	if got := SelectTacticalCard(st2b, 2, &b2b, rng, 0); got != MakeCard(SuitSpades, RankA) {
		t.Fatalf("3rd seat holding A-7-6 must play A♠ (not 6♠), got %s", got)
	}

	// 3. 2nd-hand cover an honor with an honor (Q led, 2nd holds K and 2 -> cover with K).
	st3 := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 1,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   2,
		TrickLeadSuit: SuitSpades,
		CurrentTrick:  []TrickPlay{{Player: 0, Card: MakeCard(SuitSpades, RankQ)}},
	}
	st3.Hands[1] = []Card{MakeCard(SuitSpades, RankK), MakeCard(SuitSpades, Rank2), MakeCard(SuitClubs, Rank5)}
	b3 := BuildBelief(st3, 1)
	if got := SelectTacticalCard(st3, 1, &b3, rng, 0); got != MakeCard(SuitSpades, RankK) {
		t.Fatalf("2nd seat should cover Q♠ honor with K♠, got %s", got)
	}

	// 4. 3rd-seat void must NOT ruff partner's King lead.
	st4 := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 2,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitSpades, RankK)},
			{Player: 1, Card: MakeCard(SuitSpades, Rank3)},
		},
	}
	st4.Hands[2] = []Card{MakeCard(SuitHearts, Rank4), MakeCard(SuitClubs, Rank2)}
	b4 := BuildBelief(st4, 2)
	if got := SelectTacticalCard(st4, 2, &b4, rng, 0); got != MakeCard(SuitClubs, Rank2) {
		t.Fatalf("3rd seat void must not ruff partner's K♠, expected 2♣ discard, got %s", got)
	}

	// 5. Coach explanation regressions:
	// (a) Losing follow-suit in 4th seat must emit coach_follow_low (NOT coach_discard).
	stCoachFollow := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 3,
		Dealer:        2,
		TrumpSuit:     SuitHearts,
		TrickNumber:   4,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitSpades, RankA)},
			{Player: 1, Card: MakeCard(SuitSpades, Rank5)},
			{Player: 2, Card: MakeCard(SuitSpades, Rank7)},
		},
	}
	stCoachFollow.Hands[3] = []Card{MakeCard(SuitSpades, Rank2), MakeCard(SuitSpades, Rank9)}
	bCF := BuildBelief(stCoachFollow, 3)
	decCF := annotatePlayDecision(stCoachFollow, 3, MakeCard(SuitSpades, Rank2), &bCF, 50)
	if decCF.ReasonKey != "coach_follow_low" {
		t.Fatalf("losing follow-suit play must emit coach_follow_low, got %q", decCF.ReasonKey)
	}

	// (b) Leading a singleton/doubleton trump must NOT emit coach_lead_trump_draw.
	stCoachTrump := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 0,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   5,
		CurrentTrick:  []TrickPlay{},
	}
	stCoachTrump.Hands[0] = []Card{MakeCard(SuitHearts, Rank3), MakeCard(SuitClubs, Rank5), MakeCard(SuitDiamonds, Rank4)}
	bCT := BuildBelief(stCoachTrump, 0)
	decCT := annotatePlayDecision(stCoachTrump, 0, MakeCard(SuitHearts, Rank3), &bCT, 50)
	if decCT.ReasonKey == "coach_lead_trump_draw" {
		t.Fatalf("leading singleton trump must not emit coach_lead_trump_draw")
	}
}

func TestPartnerSignalsAndDucking(t *testing.T) {
	rng := rand.New(rand.NewPCG(404, 505))

	// 1. High-low Peter detection & answering partner's trump call on lead.
	st := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 0,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   4,
		CompletedTricks: []CompletedTrick{
			{
				TrickNumber: 1,
				Leader:      1,
				LeadSuit:    SuitSpades,
				Winner:      1,
				Plays: []TrickPlay{
					{Player: 1, Card: MakeCard(SuitSpades, RankA)},
					{Player: 2, Card: MakeCard(SuitSpades, Rank6)}, // Partner drops 6♠ first
					{Player: 3, Card: MakeCard(SuitSpades, Rank4)},
					{Player: 0, Card: MakeCard(SuitSpades, Rank2)},
				},
			},
			{
				TrickNumber: 2,
				Leader:      1,
				LeadSuit:    SuitSpades,
				Winner:      1,
				Plays: []TrickPlay{
					{Player: 1, Card: MakeCard(SuitSpades, RankK)},
					{Player: 2, Card: MakeCard(SuitSpades, Rank3)}, // Partner completes high-low Peter (6 -> 3)
					{Player: 3, Card: MakeCard(SuitSpades, Rank5)},
					{Player: 0, Card: MakeCard(SuitSpades, Rank7)},
				},
			},
		},
	}
	st.Hands[0] = []Card{
		MakeCard(SuitHearts, Rank9),
		MakeCard(SuitHearts, Rank4),
		MakeCard(SuitClubs, RankK),
		MakeCard(SuitClubs, Rank5),
		MakeCard(SuitDiamonds, Rank8),
	}
	b := BuildBelief(st, 0)
	if !b.TrumpCall[2] {
		t.Fatalf("expected BuildBelief to detect partner's high-low Peter trump call")
	}
	// Seat 0 holds 2 trumps (♥9, ♥4) and should answer partner's trump call with highest of 2 trumps (♥9).
	got := SelectTacticalCard(st, 0, &b, rng, 0)
	if got != MakeCard(SuitHearts, Rank9) {
		t.Fatalf("expected Seat 0 to answer partner's trump call with ♥9, got %s", got)
	}
	dec := annotatePlayDecision(st, 0, got, &b, 58)
	if dec.ReasonKey != "coach_lead_answer_trump_call" {
		t.Fatalf("expected coach_lead_answer_trump_call, got %q", dec.ReasonKey)
	}

	// 2. Discard signal detection (weak 2..6 vs strong 7..10) & Coach annotation.
	stDisc := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 0,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		CompletedTricks: []CompletedTrick{
			{
				TrickNumber: 1,
				Leader:      1,
				LeadSuit:    SuitSpades,
				Winner:      1,
				Plays: []TrickPlay{
					{Player: 1, Card: MakeCard(SuitSpades, RankA)},
					{Player: 2, Card: MakeCard(SuitDiamonds, Rank8)}, // Partner signals Diamonds strength
					{Player: 3, Card: MakeCard(SuitSpades, Rank4)},
					{Player: 0, Card: MakeCard(SuitSpades, Rank2)},
				},
			},
			{
				TrickNumber: 2,
				Leader:      1,
				LeadSuit:    SuitSpades,
				Winner:      1,
				Plays: []TrickPlay{
					{Player: 1, Card: MakeCard(SuitSpades, RankK)},
					{Player: 2, Card: MakeCard(SuitClubs, Rank3)}, // Partner signals Clubs weakness
					{Player: 3, Card: MakeCard(SuitSpades, Rank5)},
					{Player: 0, Card: MakeCard(SuitSpades, Rank6)},
				},
			},
		},
	}
	stDisc.Hands[0] = []Card{
		MakeCard(SuitDiamonds, Rank7),
		MakeCard(SuitDiamonds, Rank4),
		MakeCard(SuitClubs, Rank7),
		MakeCard(SuitClubs, Rank4),
	}
	bD := BuildBelief(stDisc, 0)
	if !bD.StrongDiscard[2][SuitDiamonds] || !bD.WeakDiscard[2][SuitClubs] {
		t.Fatalf("expected strong Diamond discard and weak Club discard signals")
	}
	decD := annotatePlayDecision(stDisc, 0, MakeCard(SuitDiamonds, Rank4), &bD, 55)
	if decD.ReasonKey != "coach_lead_partner_signal" {
		t.Fatalf("expected coach_lead_partner_signal, got %q", decD.ReasonKey)
	}

	// 3. Strategic ducking annotation in 3rd seat when holding a winning Ace but playing low.
	stDuck := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 2,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   3,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 0, Card: MakeCard(SuitSpades, Rank5)},
			{Player: 1, Card: MakeCard(SuitSpades, RankQ)},
		},
	}
	stDuck.Hands[2] = []Card{MakeCard(SuitSpades, RankA), MakeCard(SuitSpades, Rank3), MakeCard(SuitSpades, Rank2)}
	bDuck := BuildBelief(stDuck, 2)
	decDuck := annotatePlayDecision(stDuck, 2, MakeCard(SuitSpades, Rank2), &bDuck, 52)
	if decDuck.ReasonKey != "coach_duck_control" {
		t.Fatalf("expected coach_duck_control when ducking A♠ in 3rd seat, got %q", decDuck.ReasonKey)
	}

	// 4. Tiebreak & Coach explanation when partner leads a master Queen and South holds A-K-9.
	stPartnerQ := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 0,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   6,
		TrickLeadSuit: SuitSpades,
		CurrentTrick: []TrickPlay{
			{Player: 2, Card: MakeCard(SuitSpades, RankQ)}, // Partner Mina led ♠Q
			{Player: 3, Card: MakeCard(SuitSpades, Rank2)}, // Taehyun followed ♠2
		},
	}
	stPartnerQ.Hands[0] = []Card{
		MakeCard(SuitSpades, RankA),
		MakeCard(SuitSpades, RankK),
		MakeCard(SuitSpades, Rank9),
	}
	tbLow := playTiebreak(stPartnerQ, 0, MakeCard(SuitSpades, Rank9))
	tbOvertake := playTiebreak(stPartnerQ, 0, MakeCard(SuitSpades, RankK))
	if tbLow <= tbOvertake {
		t.Fatalf("playTiebreak must prefer playing low ♠9 (%.2f) over overtaking partner's ♠Q with ♠K (%.2f)", tbLow, tbOvertake)
	}
	bPQ := BuildBelief(stPartnerQ, 0)
	decOvertake := annotatePlayDecision(stPartnerQ, 0, MakeCard(SuitSpades, RankK), &bPQ, 100)
	if decOvertake.ReasonKey != "coach_overtake_partner" {
		t.Fatalf("expected coach_overtake_partner when overtaking partner's card, got %q", decOvertake.ReasonKey)
	}
}
