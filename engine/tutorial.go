package engine

// NewTutorialRound builds a deterministic 52-card deal designed to teach Classic Partnership Whist
// in ~2 minutes:
//   - Dealer = East (Seat 3) whose 13th card (Turn-Up) is 6♥ => Hearts is Trump!
//   - Seat 0 (South / You) leads Trick 1 immediately!
//   - You hold strong Hearts (A♥, K♥, Q♥, 9♥, 4♥), a solid Spade sequence (K♠, Q♠, J♠, 5♠),
//     A♣, 8♣, 3♣, and a singleton 7♦ (quick Diamond void for a textbook ruff!).
//   - Partner Mina (Seat 2 / North) holds J♥, 10♥, A♠, K♣, Q♣, giving a crisp, rewarding 9-10 trick partnership!
func NewTutorialRound() *State {
	south := []Card{
		MakeCard(SuitHearts, RankA),
		MakeCard(SuitHearts, RankK),
		MakeCard(SuitHearts, RankQ),
		MakeCard(SuitHearts, Rank9),
		MakeCard(SuitHearts, Rank4),
		MakeCard(SuitSpades, RankK),
		MakeCard(SuitSpades, RankQ),
		MakeCard(SuitSpades, RankJ),
		MakeCard(SuitSpades, Rank5),
		MakeCard(SuitClubs, RankA),
		MakeCard(SuitClubs, Rank8),
		MakeCard(SuitClubs, Rank3),
		MakeCard(SuitDiamonds, Rank7),
	}

	north := []Card{
		MakeCard(SuitHearts, RankJ),
		MakeCard(SuitHearts, Rank10),
		MakeCard(SuitHearts, Rank3),
		MakeCard(SuitSpades, RankA),
		MakeCard(SuitSpades, Rank8),
		MakeCard(SuitSpades, Rank4),
		MakeCard(SuitClubs, RankK),
		MakeCard(SuitClubs, RankQ),
		MakeCard(SuitClubs, Rank6),
		MakeCard(SuitDiamonds, RankA),
		MakeCard(SuitDiamonds, Rank9),
		MakeCard(SuitDiamonds, Rank5),
		MakeCard(SuitDiamonds, Rank2),
	}

	turnUp := MakeCard(SuitHearts, Rank6) // East's 13th card -> sets Hearts as Trump!

	used := [DeckSize]bool{}
	for _, c := range south {
		used[c] = true
	}
	for _, c := range north {
		used[c] = true
	}
	used[turnUp] = true

	var rest []Card
	for c := 0; c < DeckSize; c++ {
		if !used[c] {
			rest = append(rest, Card(c))
		}
	}

	// Split remaining 25 cards cleanly: 13 to West, 12 to East + turnUp as East's 13th card
	var west, east []Card
	for i, c := range rest {
		if len(west) < HandSize && (i%2 == 0 || len(east) >= HandSize-1) {
			west = append(west, c)
		} else {
			east = append(east, c)
		}
	}
	east = append(east, turnUp)

	deck := make([]Card, 0, DeckSize)
	deck = append(deck, south...)
	deck = append(deck, west...)
	deck = append(deck, north...)
	deck = append(deck, east...)

	// Dealer = 3 (East) => South (You) leads Trick 1 immediately!
	return NewRound(3, 1, MatchScore{GameGoal: DefaultGameGoal, HonorsEnabled: false}, nil, deck)
}
