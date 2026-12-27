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
