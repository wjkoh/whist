package engine

import (
	"math/rand/v2"
	"testing"
)

func TestFullSelfPlayInvariants(t *testing.T) {
	rng := rand.New(rand.NewPCG(20261227, 424242))
	const numHands = 80

	team0Wins := 0
	for h := 0; h < numHands; h++ {
		st := NewRound(h%NumPlayers, h+1, MatchScore{GameGoal: 5}, rng, nil)
		for st.Phase == PhasePlaying {
			p := st.CurrentPlayer
			diff := DifficultyCasual
			if p == 0 || p == 2 {
				diff = DifficultyClub
			}
			dec := ChoosePlayCard(st, p, diff, rng)
			var err error
			st, err = ApplyPlay(st, p, dec.Card)
			if err != nil {
				t.Fatalf("hand %d trick %d play error: %v", h, st.TrickNumber, err)
			}
		}
		if st.Result == nil {
			t.Fatalf("hand %d ended without result", h)
		}
		if st.Result.TeamTricks[0]+st.Result.TeamTricks[1] != TotalTricks {
			t.Fatalf("hand %d trick conservation violated: %v", h, st.Result.TeamTricks)
		}
		if st.TurnUpVisible {
			t.Fatalf("hand %d turn-up card must not remain visible after Trick 1", h)
		}
		if st.Result.WinningTeam == 0 {
			team0Wins++
		}
	}
	t.Logf("Self-play %d hands complete: Club (Team 0) beat Casual (Team 1) in %d/%d hands (%.1f%%)",
		numHands, team0Wins, numHands, float64(team0Wins)*100/float64(numHands))
	if team0Wins < numHands/2 {
		t.Fatalf("expected Club team to outperform Casual team, won only %d/%d", team0Wins, numHands)
	}
}

func TestAdaptiveLevelScaling(t *testing.T) {
	if got := ResolveEffectiveLevel(DifficultyAdaptive, 120); got != 100 {
		t.Fatalf("expected clamp to 100, got %d", got)
	}
	if got := ResolveEffectiveLevel(DifficultyAdaptive, -5); got != 50 {
		t.Fatalf("expected default 50 for negative adaptive level, got %d", got)
	}
	rng := rand.New(rand.NewPCG(777, 888))
	st := NewRound(0, 1, MatchScore{GameGoal: 5}, rng, nil)
	for _, lvl := range []int{5, 35, 65, 95} {
		dec := ComputeDecisionWithLevel(st, st.CurrentPlayer, DifficultyAdaptive, lvl, rng)
		if dec.Card == NoCard {
			t.Fatalf("adaptive level %d returned NoCard", lvl)
		}
		if _, err := ApplyPlay(st, st.CurrentPlayer, dec.Card); err != nil {
			t.Fatalf("adaptive level %d produced illegal card: %v", lvl, err)
		}
	}
}

func TestDuckPrefersLowestCard(t *testing.T) {
	// Seat 1 led Spade Ace; Seat 2 holds Spade 3 and Spade 2 (plus Hearts).
	// When losing the trick, AI / Coach must recommend Spade 2 rather than Spade 3.
	rng := rand.New(rand.NewPCG(99, 101))
	st := NewRound(0, 1, MatchScore{GameGoal: 5}, rng, nil)
	st.TrumpSuit = SuitHearts
	st.TurnUpVisible = false
	st.CurrentPlayer = 0
	st.TrickLeadSuit = SuitSpades
	st.CurrentTrick = []TrickPlay{
		{Player: 1, Card: MakeCard(SuitSpades, RankA)},
		{Player: 2, Card: MakeCard(SuitSpades, RankK)},
		{Player: 3, Card: MakeCard(SuitSpades, RankQ)},
	}
	st.Hands[0] = []Card{
		MakeCard(SuitSpades, Rank3),
		MakeCard(SuitSpades, Rank2),
		MakeCard(SuitHearts, RankA),
		MakeCard(SuitClubs, Rank5),
	}
	st.Hands[1] = []Card{MakeCard(SuitDiamonds, RankA), MakeCard(SuitDiamonds, RankK), MakeCard(SuitDiamonds, RankQ)}
	st.Hands[2] = []Card{MakeCard(SuitClubs, RankA), MakeCard(SuitClubs, RankK), MakeCard(SuitClubs, RankQ)}
	st.Hands[3] = []Card{MakeCard(SuitHearts, RankK), MakeCard(SuitHearts, RankQ), MakeCard(SuitHearts, RankJ)}

	dec := ComputeDecisionWithLevel(st, 0, DifficultyMaster, 85, rng)
	want := MakeCard(SuitSpades, Rank2)
	if dec.Card != want {
		t.Fatalf("expected AI Coach to duck with lowest card %v, got %v", want, dec.Card)
	}
}
