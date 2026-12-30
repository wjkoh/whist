// Package engine implements rules, belief tracking, PIMC AI bots, and coach hints
// for 4-player Classic Partnership Whist.
package engine

import (
	"encoding/binary"
	"fmt"
	"math/rand/v2"
	"sort"
)

// Suit represents one of the four standard playing-card suits.
type Suit int

const (
	SuitSpades   Suit = 0
	SuitDiamonds Suit = 1
	SuitHearts   Suit = 2
	SuitClubs    Suit = 3
)

// AllSuits lists the four standard playing-card suits.
var AllSuits = [4]Suit{SuitSpades, SuitDiamonds, SuitHearts, SuitClubs}

// Rank represents card rank from 2 (0) through Ace (12).
type Rank int

const (
	Rank2  Rank = 0
	Rank3  Rank = 1
	Rank4  Rank = 2
	Rank5  Rank = 3
	Rank6  Rank = 4
	Rank7  Rank = 5
	Rank8  Rank = 6
	Rank9  Rank = 7
	Rank10 Rank = 8
	RankJ  Rank = 9
	RankQ  Rank = 10
	RankK  Rank = 11
	RankA  Rank = 12
)

// Card is an integer 0..51 where card = suit*13 + rank.
type Card int

const (
	DeckSize      = 52
	NoCard   Card = -1
)

var suitSymbols = [4]string{"♠", "♦", "♥", "♣"}
var rankLabels = [13]string{"2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"}

// MakeCard constructs a card from suit (0..3) and rank (0..12).
func MakeCard(s Suit, r Rank) Card {
	return Card(int(s)*13 + int(r))
}

// Suit returns the suit of c, or -1 if invalid.
func (c Card) Suit() Suit {
	if c < 0 || int(c) >= DeckSize {
		return -1
	}
	return Suit(int(c) / 13)
}

// Rank returns the rank of c, or -1 if invalid.
func (c Card) Rank() Rank {
	if c < 0 || int(c) >= DeckSize {
		return -1
	}
	return Rank(int(c) % 13)
}

// IsHonor reports whether c is A, K, Q, or J.
func (c Card) IsHonor() bool {
	return c.Rank() >= RankJ
}

// String formats a card compactly (e.g., "♠A", "♥10").
func (c Card) String() string {
	if c < 0 || int(c) >= DeckSize {
		return "?"
	}
	return fmt.Sprintf("%s%s", suitSymbols[c.Suit()], rankLabels[c.Rank()])
}

// Symbol returns the Unicode suit symbol.
func (s Suit) Symbol() string {
	if s < 0 || int(s) >= len(suitSymbols) {
		return "?"
	}
	return suitSymbols[s]
}

// NewDeck returns an unshuffled 52-card deck.
func NewDeck() []Card {
	deck := make([]Card, DeckSize)
	for i := 0; i < DeckSize; i++ {
		deck[i] = Card(i)
	}
	return deck
}

// NewCryptoRNG returns a 256-bit ChaCha8 *rand.Rand seeded from Go's runtime CSPRNG
// (crypto.getRandomValues in WebAssembly via math/rand/v2's global ChaCha8 source) so
// 52-card shuffles span the full 52! (~2^225.6) space unpredictably with zero WASM bloat.
func NewCryptoRNG() *rand.Rand {
	var seed [32]byte
	for i := 0; i < 32; i += 8 {
		binary.LittleEndian.PutUint64(seed[i:i+8], rand.Uint64())
	}
	return rand.New(rand.NewChaCha8(seed))
}

// ShuffleDeck returns a freshly shuffled 52-card deck using unbiased Fisher-Yates.
func ShuffleDeck(rng *rand.Rand) []Card {
	if rng == nil {
		rng = NewCryptoRNG()
	}
	deck := NewDeck()
	for i := len(deck) - 1; i > 0; i-- {
		j := rng.IntN(i + 1)
		deck[i], deck[j] = deck[j], deck[i]
	}
	return deck
}

// ContainsCard reports whether cards contains target.
func ContainsCard(cards []Card, target Card) bool {
	for _, c := range cards {
		if c == target {
			return true
		}
	}
	return false
}

// SortHand sorts cards ergonomically: Trump suit far left, then remaining suits
// alternating black and red, descending high to low within each suit.
func SortHand(cards []Card, trump Suit) []Card {
	out := make([]Card, len(cards))
	copy(out, cards)

	// Choose alternating black/red order starting with trump
	var order [4]Suit
	switch trump {
	case SuitSpades:
		order = [4]Suit{SuitSpades, SuitHearts, SuitClubs, SuitDiamonds}
	case SuitHearts:
		order = [4]Suit{SuitHearts, SuitSpades, SuitDiamonds, SuitClubs}
	case SuitClubs:
		order = [4]Suit{SuitClubs, SuitDiamonds, SuitSpades, SuitHearts}
	case SuitDiamonds:
		order = [4]Suit{SuitDiamonds, SuitClubs, SuitHearts, SuitSpades}
	default:
		order = [4]Suit{SuitSpades, SuitHearts, SuitClubs, SuitDiamonds}
	}

	var suitPri [4]int
	for i, s := range order {
		suitPri[s] = i
	}

	suitPriority := func(c Card) int {
		s := c.Suit()
		if s < 0 || int(s) >= len(suitPri) {
			return len(suitPri)
		}
		return suitPri[s]
	}

	sort.Slice(out, func(i, j int) bool {
		a, b := out[i], out[j]
		pa, pb := suitPriority(a), suitPriority(b)
		if pa != pb {
			return pa < pb
		}
		return a.Rank() > b.Rank()
	})
	return out
}
