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

	processTrick := func(plays []TrickPlay, leadSuit Suit) {
		for idx, pl := range plays {
			b.Played[pl.Card] = true
			if idx == 0 {
				if pl.Player == b.Partner && b.PartnerLead < 0 && leadSuit != state.TrumpSuit {
					b.PartnerLead = leadSuit
				}
				continue
			}
			if leadSuit >= SuitSpades && leadSuit <= SuitClubs && pl.Card.Suit() != leadSuit {
				b.Voids[pl.Player][leadSuit] = true
			}
		}
	}

	for _, tr := range state.CompletedTricks {
		processTrick(tr.Plays, tr.LeadSuit)
	}
	if len(state.CurrentTrick) > 0 {
		processTrick(state.CurrentTrick, state.TrickLeadSuit)
	}

	var known [DeckSize]bool
	for c := 0; c < DeckSize; c++ {
		if b.Played[c] {
			known[c] = true
		}
	}
	for _, c := range state.Hands[viewer] {
		known[c] = true
	}

	// Dealer's TurnUpCard is legally known to belong to Dealer until played.
	if viewer != state.Dealer && state.TurnUpCard >= 0 && !b.Played[state.TurnUpCard] {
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
