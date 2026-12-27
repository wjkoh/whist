package engine

import (
	"math/rand/v2"
	"testing"
)

func TestDeckAndTurnUpTrump(t *testing.T) {
	rng := rand.New(rand.NewPCG(77, 99))
	st := NewRound(2, 1, MatchScore{}, rng, nil)
	if st.Dealer != 2 || st.CurrentPlayer != 3 {
		t.Fatalf("expected dealer=2 eldest=3, got dealer=%d cur=%d", st.Dealer, st.CurrentPlayer)
	}
	if !st.TurnUpVisible {
		t.Fatal("TurnUpCard must be visible at start of Trick 1")
	}
	if st.TurnUpCard.Suit() != st.TrumpSuit {
		t.Fatalf("TurnUpCard suit %v != TrumpSuit %v", st.TurnUpCard.Suit(), st.TrumpSuit)
	}
	if !ContainsCard(st.Hands[st.Dealer], st.TurnUpCard) {
		t.Fatal("Dealer must hold TurnUpCard")
	}
	seen := [DeckSize]bool{}
	for p := 0; p < NumPlayers; p++ {
		if len(st.Hands[p]) != HandSize {
			t.Fatalf("seat %d hand size %d != 13", p, len(st.Hands[p]))
		}
		for _, c := range st.Hands[p] {
			if seen[c] {
				t.Fatalf("duplicate card %s", c)
			}
			seen[c] = true
		}
	}
}

func TestFollowSuitAndTrickResolution(t *testing.T) {
	st := &State{
		Phase:         PhasePlaying,
		CurrentPlayer: 1,
		Dealer:        3,
		TrumpSuit:     SuitHearts,
		TrickNumber:   2,
		CurrentTrick:  []TrickPlay{{Player: 0, Card: MakeCard(SuitSpades, RankK)}},
		TrickLeadSuit: SuitSpades,
	}
	st.Hands[1] = []Card{
		MakeCard(SuitSpades, Rank4),
		MakeCard(SuitHearts, RankA),
		MakeCard(SuitClubs, RankA),
	}
	leg := AnalyzeHandLegality(st, 1)
	if len(leg.LegalCards) != 1 || leg.LegalCards[0] != MakeCard(SuitSpades, Rank4) {
		t.Fatalf("must follow Spades when holding 4♠, got %v", leg.LegalCards)
	}
	if leg.Reasons[MakeCard(SuitHearts, RankA)] != "must_follow_suit" {
		t.Fatalf("expected must_follow_suit reason, got %q", leg.Reasons[MakeCard(SuitHearts, RankA)])
	}

	// Trick resolution: trump ruff beats Ace of lead suit
	plays := []TrickPlay{
		{Player: 0, Card: MakeCard(SuitSpades, RankA)},
		{Player: 1, Card: MakeCard(SuitSpades, RankK)},
		{Player: 2, Card: MakeCard(SuitHearts, Rank2)},
		{Player: 3, Card: MakeCard(SuitSpades, RankQ)},
	}
	if idx := ResolveTrickWinnerIndex(plays, SuitHearts, SuitSpades); idx != 2 {
		t.Fatalf("expected trump 2♥ ruff at idx 2 to win, got %d", idx)
	}
}

func TestScoringBookHonorsGameAndRubber(t *testing.T) {
	// Team 0 wins 9 tricks -> 9 - 6 = 3 trick points; with 3 honors (+2) -> reaches 5 -> wins Game 1!
	st := &State{
		Dealer:          3,
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{0, 0}, Games: [2]int{1, 0}},
		TricksWonByTeam: [2]int{9, 4},
		TricksWonBySeat: [4]int{5, 2, 4, 2},
		InitialHonors:   [2]int{3, 1},
	}
	res := scoreRound(st)
	if res.WinningTeam != 0 || res.TrickPoints[0] != 3 || res.HonorPoints[0] != 2 {
		t.Fatalf("unexpected scoring result: %+v", res)
	}
	if res.GameWonBy != 0 || res.RubberWonBy != 0 {
		t.Fatalf("expected Team 0 to win both Game and 2-game Rubber, got %+v", res)
	}
	if st.Match.Rubbers[0] != 1 || st.Match.Games != [2]int{0, 0} || st.Match.Points != [2]int{0, 0} {
		t.Fatalf("match state should reset games & points after Rubber win: %+v", st.Match)
	}

	// Honors alone cannot win the final point when starting at GameGoal - 1 (4 pts).
	st2 := &State{
		Dealer:          3,
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{4, 0}},
		TricksWonByTeam: [2]int{6, 7},
		TricksWonBySeat: [4]int{3, 4, 3, 3},
		InitialHonors:   [2]int{4, 0},
	}
	res2 := scoreRound(st2)
	if res2.GameWonBy != -1 || res2.HonorPoints[0] != 0 || st2.Match.Points[0] != 4 || st2.Match.Points[1] != 1 {
		t.Fatalf("honors must not score when already at 4/5: res=%+v match=%+v", res2, st2.Match)
	}

	// Starting at 3/5, winning 1 trick point (to 4/5) + 3 honors (+2 capped to +1) MUST win the game.
	st3 := &State{
		Dealer:          3,
		Match:           MatchScore{GameGoal: 5, HonorsEnabled: true, Points: [2]int{3, 0}},
		TricksWonByTeam: [2]int{7, 6},
		TricksWonBySeat: [4]int{4, 3, 3, 3},
		InitialHonors:   [2]int{3, 1},
	}
	res3 := scoreRound(st3)
	if res3.GameWonBy != 0 || res3.TrickPoints[0] != 1 || res3.HonorPoints[0] != 1 || res3.TotalDelta[0] != 2 {
		t.Fatalf("honors must still score when starting below goal-1: res=%+v match=%+v", res3, st3.Match)
	}
}

func TestTutorialDealIntegrity(t *testing.T) {
	st := NewTutorialRound()
	if st.CurrentPlayer != 0 || st.TrumpSuit != SuitHearts || st.TurnUpCard != MakeCard(SuitHearts, Rank6) {
		t.Fatalf("unexpected tutorial start: cur=%d trump=%v turnUp=%s", st.CurrentPlayer, st.TrumpSuit, st.TurnUpCard)
	}
	seen := [DeckSize]bool{}
	for p := 0; p < NumPlayers; p++ {
		if len(st.Hands[p]) != HandSize {
			t.Fatalf("seat %d len %d != 13", p, len(st.Hands[p]))
		}
		for _, c := range st.Hands[p] {
			if seen[c] {
				t.Fatalf("duplicate card %s", c)
			}
			seen[c] = true
		}
	}
}
