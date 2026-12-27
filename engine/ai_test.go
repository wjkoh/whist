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
