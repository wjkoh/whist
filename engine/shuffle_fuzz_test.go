package engine

import (
	"encoding/binary"
	"math"
	"math/rand/v2"
	"testing"
)

// FuzzShuffleDeckAndNewRound fuzzes 256-bit ChaCha8 seeds and deal parameters to verify
// every shuffled deck and dealt round satisfies exact 52-card bijection and turn-up invariants.
func FuzzShuffleDeckAndNewRound(f *testing.F) {
	f.Add([]byte("0123456789abcdef0123456789abcdef"), 0, 1)
	f.Add([]byte("whist-fuzz-seed-chacha8-256-bits"), 3, 7)
	f.Add([]byte{}, -5, 0)

	f.Fuzz(func(t *testing.T, rawSeed []byte, dealer int, roundNum int) {
		var seed [32]byte
		copy(seed[:], rawSeed)
		rng := rand.New(rand.NewChaCha8(seed))

		deck := ShuffleDeck(rng)
		if len(deck) != DeckSize {
			t.Fatalf("ShuffleDeck length = %d, want %d", len(deck), DeckSize)
		}
		var seen [DeckSize]bool
		for _, c := range deck {
			if c < 0 || int(c) >= DeckSize || seen[c] {
				t.Fatalf("invalid or duplicate card %d in ShuffleDeck", c)
			}
			seen[c] = true
		}

		st := NewRound(dealer, roundNum, MatchScore{GameGoal: 5}, rng, nil)
		if st.Dealer < 0 || st.Dealer >= NumPlayers {
			t.Fatalf("invalid normalized dealer %d", st.Dealer)
		}
		if st.TrumpSuit != st.TurnUpCard.Suit() {
			t.Fatalf("TrumpSuit %v != TurnUpCard.Suit() %v", st.TrumpSuit, st.TurnUpCard.Suit())
		}
		if !ContainsCard(st.Hands[st.Dealer], st.TurnUpCard) {
			t.Fatalf("dealer %d hand missing TurnUpCard %s", st.Dealer, st.TurnUpCard)
		}
		var dealt [DeckSize]bool
		for p := 0; p < NumPlayers; p++ {
			if len(st.Hands[p]) != HandSize {
				t.Fatalf("seat %d has %d cards, want %d", p, len(st.Hands[p]), HandSize)
			}
			for _, c := range st.Hands[p] {
				if c < 0 || int(c) >= DeckSize || dealt[c] {
					t.Fatalf("invalid or duplicate dealt card %d", c)
				}
				dealt[c] = true
			}
		}
	})
}

// TestShuffleStatisticalRandomness runs 10,000 deals through NewCryptoRNG() and checks:
//  1. Zero duplicate deals (all 10,000 52-card permutations are distinct)
//  2. Independent NewCryptoRNG() instances never start at the same state
//  3. Chi-square uniformity across trump suits, card-to-seat assignments, and first-card positions
func TestShuffleStatisticalRandomness(t *testing.T) {
	// Verify 16 fresh NewCryptoRNG() instances (simulating 16 new users) produce 16 unique first deals
	freshDecks := make(map[[DeckSize]byte]struct{}, 16)
	for i := 0; i < 16; i++ {
		d := ShuffleDeck(NewCryptoRNG())
		var key [DeckSize]byte
		for j, c := range d {
			key[j] = byte(c)
		}
		if _, dup := freshDecks[key]; dup {
			t.Fatalf("fresh user #%d received a duplicate opening deal", i)
		}
		freshDecks[key] = struct{}{}
	}

	const N = 10000
	rng := NewCryptoRNG()
	seenDeals := make(map[[DeckSize]byte]struct{}, N)
	var trumpCounts [4]int
	var firstCardCounts [DeckSize]int
	var seatCounts [DeckSize][NumPlayers]int

	for n := 0; n < N; n++ {
		deck := ShuffleDeck(rng)
		var key [DeckSize]byte
		for i, c := range deck {
			key[i] = byte(c)
			seatCounts[c][i/HandSize]++
		}
		if _, dup := seenDeals[key]; dup {
			t.Fatalf("duplicate 52-card permutation observed within %d deals", N)
		}
		seenDeals[key] = struct{}{}
		firstCardCounts[deck[0]]++
		trumpCounts[deck[DeckSize-1].Suit()]++
	}

	// 1. Trump suit chi-square (df=3, expected=2500 each; p < 1e-6 threshold is 30.66)
	chiTrump := 0.0
	for s := 0; s < 4; s++ {
		diff := float64(trumpCounts[s]) - float64(N)/4.0
		chiTrump += (diff * diff) / (float64(N) / 4.0)
	}
	if chiTrump > 30.66 {
		t.Fatalf("trump suit distribution biased: counts=%v chi2=%.2f (>30.66)", trumpCounts, chiTrump)
	}

	// 2. First card position chi-square (df=51, expected=10000/52; p < 1e-6 threshold ~112)
	expFirst := float64(N) / float64(DeckSize)
	chiFirst := 0.0
	for c := 0; c < DeckSize; c++ {
		diff := float64(firstCardCounts[c]) - expFirst
		chiFirst += (diff * diff) / expFirst
	}
	if chiFirst > 115.0 {
		t.Fatalf("deck[0] distribution biased: chi2=%.2f (>115)", chiFirst)
	}

	// 3. Per-card seat chi-square (each card df=3, expected=2500 per seat; max across 52 cards < 38)
	maxSeatChi := 0.0
	for c := 0; c < DeckSize; c++ {
		chi := 0.0
		for p := 0; p < NumPlayers; p++ {
			diff := float64(seatCounts[c][p]) - float64(N)/4.0
			chi += (diff * diff) / (float64(N) / 4.0)
		}
		if chi > maxSeatChi {
			maxSeatChi = chi
		}
		if math.IsNaN(chi) || chi > 38.0 {
			t.Fatalf("card %d seat distribution biased: counts=%v chi2=%.2f", c, seatCounts[c], chi)
		}
	}

	// Also verify NewCryptoRNG pulls distinct 256-bit seeds (sanity check binary/entropy path)
	var b1, b2 [8]byte
	binary.LittleEndian.PutUint64(b1[:], NewCryptoRNG().Uint64())
	binary.LittleEndian.PutUint64(b2[:], NewCryptoRNG().Uint64())
	if b1 == b2 {
		t.Fatal("two NewCryptoRNG() instances generated identical first uint64")
	}
}
