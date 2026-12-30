package engine

import (
	"math/rand/v2"
	"testing"
)

func TestFullSelfPlayInvariants(t *testing.T) {
	dealRNG := rand.New(rand.NewPCG(20261227, 424242))
	aiRNG := rand.New(rand.NewPCG(20261230, 888888))
	const numPairs = 40 // 80 hands played as duplicate mirrored deals to cancel deal luck

	clubTricks := 0
	casualTricks := 0
	clubWins := 0
	totalHands := numPairs * 2

	for pair := 0; pair < numPairs; pair++ {
		base := NewRound(pair%NumPlayers, pair+1, MatchScore{GameGoal: 5}, dealRNG, nil)
		for swap := 0; swap < 2; swap++ {
			st := base.Clone()
			clubTeam := swap // swap 0: Team 0 is Club; swap 1: Team 1 is Club
			for st.Phase == PhasePlaying {
				p := st.CurrentPlayer
				diff := DifficultyCasual
				if TeamOf(p) == clubTeam {
					diff = DifficultyClub
				}
				dec := ChoosePlayCard(st, p, diff, aiRNG)
				var err error
				st, err = ApplyPlay(st, p, dec.Card)
				if err != nil {
					t.Fatalf("pair %d swap %d trick %d play error: %v", pair, swap, st.TrickNumber, err)
				}
			}
			if st.Result == nil {
				t.Fatalf("pair %d swap %d ended without result", pair, swap)
			}
			if st.Result.TeamTricks[0]+st.Result.TeamTricks[1] != TotalTricks {
				t.Fatalf("pair %d swap %d trick conservation violated: %v", pair, swap, st.Result.TeamTricks)
			}
			if st.TurnUpVisible {
				t.Fatalf("pair %d swap %d turn-up card must not remain visible after Trick 1", pair, swap)
			}
			clubTricks += st.Result.TeamTricks[clubTeam]
			casualTricks += st.Result.TeamTricks[1-clubTeam]
			if st.Result.WinningTeam == clubTeam {
				clubWins++
			}
		}
	}
	t.Logf("Duplicate self-play %d hands (%d mirrored pairs) complete: Club won %d/%d hands (%.1f%%), tricks %d vs %d",
		totalHands, numPairs, clubWins, totalHands, float64(clubWins)*100/float64(totalHands), clubTricks, casualTricks)
	if clubTricks <= casualTricks {
		t.Fatalf("expected Club team to win more tricks than Casual on duplicate deals, got %d vs %d", clubTricks, casualTricks)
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

func TestPartnerNoTrollingInPIMC(t *testing.T) {
	rng := rand.New(rand.NewPCG(20261230, 99991))
	fourthSeatRuffs := 0
	fourthSeatOvertakes := 0
	thirdSeatMasterRuffs := 0
	thirdSeatMasterOvertakes := 0

	for g := 0; g < 60; g++ {
		st := NewRound(g%4, g+1, MatchScore{GameGoal: 5}, rng, nil)
		for st.Phase == PhasePlaying {
			p := st.CurrentPlayer
			seatPos := len(st.CurrentTrick)
			dec := ChoosePlayCardWithLevel(st, p, DifficultyAdaptive, 55, rng)
			c := dec.Card

			if seatPos >= 2 {
				winIdx := ResolveTrickWinnerIndex(st.CurrentTrick, st.TrumpSuit, st.TrickLeadSuit)
				curWinner := st.CurrentTrick[winIdx].Player
				curWinCard := st.CurrentTrick[winIdx].Card
				if curWinner == PartnerOf(p) {
					leg := AnalyzeHandLegality(st, p)
					canFollow := leg.LegalCards[0].Suit() == st.TrickLeadSuit
					hasPlainDiscard := false
					hasLowerCard := false
					for _, lc := range leg.LegalCards {
						if lc.Suit() != st.TrumpSuit {
							hasPlainDiscard = true
						}
						if canFollow && lc.Rank() < curWinCard.Rank() {
							hasLowerCard = true
						}
					}
					hyp := append(append([]TrickPlay{}, st.CurrentTrick...), TrickPlay{Player: p, Card: c})
					overtook := ResolveTrickWinnerIndex(hyp, st.TrumpSuit, st.TrickLeadSuit) == len(hyp)-1

					if seatPos == 3 {
						if !canFollow && c.Suit() == st.TrumpSuit && hasPlainDiscard {
							fourthSeatRuffs++
						}
						if canFollow && overtook && hasLowerCard {
							fourthSeatOvertakes++
						}
					} else if seatPos == 2 {
						belief := BuildBelief(st, p)
						higherOut := 0
						for r := curWinCard.Rank() + 1; r <= RankA; r++ {
							hc := MakeCard(curWinCard.Suit(), r)
							if !belief.Played[hc] && !ContainsCard(st.Hands[p], hc) {
								higherOut++
							}
						}
						partnerSolid := (st.TrickLeadSuit != st.TrumpSuit && curWinCard.Suit() == st.TrumpSuit) ||
							higherOut == 0 || curWinCard.Rank() >= RankK
						if partnerSolid {
							if !canFollow && c.Suit() == st.TrumpSuit && hasPlainDiscard {
								thirdSeatMasterRuffs++
							}
							if canFollow && overtook && hasLowerCard {
								thirdSeatMasterOvertakes++
							}
						}
					}
				}
			}

			var err error
			st, err = ApplyPlay(st, p, c)
			if err != nil {
				t.Fatalf("game %d apply play err: %v", g, err)
			}
		}
	}

	if fourthSeatRuffs > 0 || fourthSeatOvertakes > 0 || thirdSeatMasterRuffs > 0 || thirdSeatMasterOvertakes > 0 {
		t.Fatalf(
			"partner AI trolled across 60 hands at LV.55: 4thSeatRuffs=%d 4thSeatOvertakes=%d 3rdSeatMasterRuffs=%d 3rdSeatMasterOvertakes=%d",
			fourthSeatRuffs, fourthSeatOvertakes, thirdSeatMasterRuffs, thirdSeatMasterOvertakes,
		)
	}
}
