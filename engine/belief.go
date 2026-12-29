package engine

// BeliefState captures strictly legal public knowledge plus viewer's own hand.
// In Classic Whist, the Dealer's turned-up trump card is legally known to all players
// until the Dealer plays it. Bots never inspect hidden hands.
type BeliefState struct {
	Viewer        int
	Partner       int
	Dealer        int
	Trump         Suit
	Played        [DeckSize]bool
	Voids         [NumPlayers][4]bool
	KnownDealerC  Card // TurnUpCard if still unplayed and not in viewer's hand, else NoCard
	UnseenCards   []Card
	PartnerLead   Suit // First suit led by partner if any, else -1
	RemainingSuit [4]int

	// Classic English Whist partnership signals inferred strictly from public trick history:
	// - TrumpCall ("The Peter"): following low high-then-low in a non-trump suit asks partner to lead trumps.
	// - WeakDiscard / StrongDiscard: off-suit non-trump discards hint weakness (2..6) or strength (7..10).
	// - PeterStarted: whether player already played a first non-winning spot card in a plain suit.
	TrumpCall     [NumPlayers]bool
	WeakDiscard   [NumPlayers][4]bool
	StrongDiscard [NumPlayers][4]bool
	PeterStarted  [NumPlayers][4]bool
}

// BuildBelief constructs a strictly legal imperfect-information belief model for viewer.
func BuildBelief(state *State, viewer int) BeliefState {
	b := BeliefState{
		Viewer:       viewer,
		Partner:      PartnerOf(viewer),
		Dealer:       state.Dealer,
		Trump:        state.TrumpSuit,
		KnownDealerC: NoCard,
		PartnerLead:  -1,
	}

	var firstLowFollow [NumPlayers][4]Rank
	for p := 0; p < NumPlayers; p++ {
		for s := 0; s < 4; s++ {
			firstLowFollow[p][s] = -1
		}
	}

	processTrick := func(plays []TrickPlay, leadSuit Suit, trickComplete bool, winner int) {
		for idx, pl := range plays {
			if pl.Card < 0 || int(pl.Card) >= DeckSize || pl.Player < 0 || pl.Player >= NumPlayers {
				continue
			}
			b.Played[pl.Card] = true
			if idx == 0 {
				if pl.Player == b.Partner && b.PartnerLead < 0 && leadSuit != state.TrumpSuit {
					b.PartnerLead = leadSuit
				}
				continue
			}
			if leadSuit >= SuitSpades && leadSuit <= SuitClubs && pl.Card.Suit() != leadSuit {
				b.Voids[pl.Player][leadSuit] = true
				// Off-suit non-trump discard signals (sloughing)
				if pl.Card.Suit() != state.TrumpSuit {
					ds := pl.Card.Suit()
					if pl.Card.Rank() <= Rank6 {
						b.WeakDiscard[pl.Player][ds] = true
					} else if pl.Card.Rank() <= Rank10 {
						b.StrongDiscard[pl.Player][ds] = true
					}
				}
				continue
			}
			// Classic high-low trump call ("The Peter"): two non-winning plain-suit follows, high then low.
			if leadSuit >= SuitSpades && leadSuit <= SuitClubs && leadSuit != state.TrumpSuit && !pl.Card.IsHonor() {
				wonThis := trickComplete && winner == pl.Player
				if !wonThis {
					prev := firstLowFollow[pl.Player][leadSuit]
					if prev < 0 {
						firstLowFollow[pl.Player][leadSuit] = pl.Card.Rank()
						b.PeterStarted[pl.Player][leadSuit] = true
					} else if pl.Card.Rank() < prev {
						b.TrumpCall[pl.Player] = true
					}
				}
			}
		}
	}

	for _, tr := range state.CompletedTricks {
		processTrick(tr.Plays, tr.LeadSuit, true, tr.Winner)
	}
	if len(state.CurrentTrick) > 0 {
		processTrick(state.CurrentTrick, state.TrickLeadSuit, false, -1)
	}

	var known [DeckSize]bool
	for c := 0; c < DeckSize; c++ {
		if b.Played[c] {
			known[c] = true
		}
	}
	if viewer >= 0 && viewer < NumPlayers {
		for _, c := range state.Hands[viewer] {
			if c >= 0 && int(c) < DeckSize {
				known[c] = true
			}
		}
	}

	// Dealer's TurnUpCard is legally known to belong to Dealer until played.
	if viewer != state.Dealer && state.TurnUpCard >= 0 && int(state.TurnUpCard) < DeckSize && !known[state.TurnUpCard] {
		b.KnownDealerC = state.TurnUpCard
		known[state.TurnUpCard] = true
	}

	b.UnseenCards = make([]Card, 0, DeckSize)
	for c := 0; c < DeckSize; c++ {
		if !known[c] {
			card := Card(c)
			b.UnseenCards = append(b.UnseenCards, card)
			b.RemainingSuit[card.Suit()]++
		}
	}
	if b.KnownDealerC >= 0 {
		b.RemainingSuit[b.KnownDealerC.Suit()]++
	}

	return b
}
