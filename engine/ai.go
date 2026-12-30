package engine

import (
	"math"
	"math/rand/v2"
	"sort"
)

type Difficulty string

const (
	DifficultyCasual   Difficulty = "casual"
	DifficultyClub     Difficulty = "club"
	DifficultyMaster   Difficulty = "master"
	DifficultyAdaptive Difficulty = "adaptive"
)

// ResolveEffectiveLevel maps a Difficulty preset (or adaptive 0..100 rating) into [0, 100].
func ResolveEffectiveLevel(diff Difficulty, aiLevel int) int {
	switch diff {
	case DifficultyCasual:
		return 15
	case DifficultyClub:
		return 55
	case DifficultyMaster:
		return 85
	case DifficultyAdaptive:
		if aiLevel < 0 {
			return 50
		}
		if aiLevel > 100 {
			return 100
		}
		return aiLevel
	default:
		if aiLevel >= 0 {
			if aiLevel > 100 {
				return 100
			}
			return aiLevel
		}
		return 55
	}
}

// BotProfile defines seat identity for the 4-player Whist table.
// Seat 0 = You (South), Seat 1 = Junho (West), Seat 2 = Mina (North / Partner), Seat 3 = Taehyun (East).
type BotProfile struct {
	ID     int    `json:"id"`
	NameEn string `json:"nameEn"`
	NameKo string `json:"nameKo"`
	SeatEn string `json:"seatEn"`
	SeatKo string `json:"seatKo"`
}

var BotProfiles = [NumPlayers]BotProfile{
	{ID: 0, NameEn: "You", NameKo: "나", SeatEn: "South", SeatKo: "남"},
	{ID: 1, NameEn: "Junho", NameKo: "준호", SeatEn: "West", SeatKo: "서"},
	{ID: 2, NameEn: "Mina", NameKo: "미나", SeatEn: "North", SeatKo: "북"},
	{ID: 3, NameEn: "Taehyun", NameKo: "태현", SeatEn: "East", SeatKo: "동"},
}

// PlayDecision wraps a chosen card with Coach explanation metadata and win-rate estimate.
type PlayDecision struct {
	Card         Card           `json:"card"`
	ReasonKey    string         `json:"reasonKey"`
	ReasonParams map[string]any `json:"reasonParams,omitempty"`
	WinRatePct   int            `json:"winRatePct"`
}

// SelectTacticalCard applies classic English Whist partnership heuristics:
// 4th-best longest suit lead, top of touching honors, draw trumps with length,
// 2nd-hand low, 3rd-hand high, 4th-hand cheapest win, and ruffing voids without over-ruffing partner.
func SelectTacticalCard(state *State, player int, belief *BeliefState, rng *rand.Rand, noise float64) Card {
	if rng == nil {
		rng = NewCryptoRNG()
	}
	leg := AnalyzeHandLegality(state, player)
	moves := leg.LegalCards
	if len(moves) == 0 {
		return NoCard
	}
	if len(moves) == 1 {
		return moves[0]
	}

	trump := state.TrumpSuit
	hand := state.Hands[player]
	partner := PartnerOf(player)
	seatPos := len(state.CurrentTrick) // 0=lead, 1=2nd, 2=3rd, 3=4th

	var suitCards [4][]Card
	for _, c := range hand {
		suitCards[c.Suit()] = append(suitCards[c.Suit()], c)
	}
	for s := 0; s < 4; s++ {
		sort.Slice(suitCards[s], func(i, j int) bool { return suitCards[s][i].Rank() > suitCards[s][j].Rank() })
	}

	higherOut := func(c Card) int {
		s := c.Suit()
		cnt := 0
		for r := c.Rank() + 1; r <= RankA; r++ {
			hc := MakeCard(s, r)
			if !belief.Played[hc] && !ContainsCard(hand, hc) {
				cnt++
			}
		}
		return cnt
	}

	isMaster := func(c Card) bool {
		return higherOut(c) == 0
	}

	unseenTrumps := belief.RemainingSuit[trump]
	ownTrumps := len(suitCards[trump])

	bestCard := moves[0]
	bestScore := -1e9

	if seatPos == 0 {
		// LEADING A TRICK
		for _, c := range moves {
			s := c.Suit()
			r := c.Rank()
			sc := 0.0
			scLen := len(suitCards[s])

			if s == trump {
				if belief.TrumpCall[partner] && unseenTrumps > 0 {
					// Answer partner's high-low trump call (The Peter): lead highest of 2-3 trumps, or low/master of 4+.
					if ownTrumps <= 3 && suitCards[s][0] == c {
						sc += 28
					} else if isMaster(c) {
						sc += 27
					} else {
						sc += 23 - float64(r)*0.2
					}
				} else if ownTrumps >= 5 && unseenTrumps > 0 {
					// Draw enemy trumps aggressively when holding 5+ trumps
					if isMaster(c) {
						sc += 26
					} else {
						sc += 18 - float64(r)*0.3
					}
				} else if ownTrumps >= 4 && unseenTrumps > 0 && isMaster(c) {
					sc += 16
				} else if unseenTrumps == 0 {
					sc -= 12
				} else {
					sc -= 8
				}
			} else {
				enemyVoid := false
				partnerVoid := belief.Voids[partner][s]
				for p := 0; p < NumPlayers; p++ {
					if TeamOf(p) != TeamOf(player) && belief.Voids[p][s] {
						enemyVoid = true
					}
				}

				// Cash sure masters when opponents aren't known void with trumps out.
				// Avoid leading an unsupported Ace from a long A-Q tenace without K (classic Cavendish).
				hasTenaceAce := r == RankA && scLen >= 4 &&
					!ContainsCard(hand, MakeCard(s, RankK)) && !belief.Played[MakeCard(s, RankK)] &&
					ContainsCard(hand, MakeCard(s, RankQ))
				if isMaster(c) && !(enemyVoid && unseenTrumps > 0) && !hasTenaceAce {
					if suitCards[s][0] == c {
						sc += 24
					} else {
						sc += 21
					}
				} else if scLen >= 2 && suitCards[s][0] == c && suitCards[s][1].Rank() == r-1 && r >= RankJ {
					// Top of touching honors (K from K-Q, Q from Q-J, J from J-10)
					sc += 17 + float64(r)*0.3
				} else if s == belief.PartnerLead && !(enemyVoid && unseenTrumps > 0) {
					// Return partner's suit!
					sc += 15 + float64(r)*0.2
				} else if partnerVoid && unseenTrumps > 0 && !enemyVoid && !c.IsHonor() {
					// Give partner a ruff
					sc += 16 - float64(r)*0.3
				} else if scLen >= 4 {
					// Classic Whist 4th-best from longest plain suit
					fourthBest := suitCards[s][3]
					if c == fourthBest {
						sc += 14 + float64(scLen)*1.2
					} else if !c.IsHonor() {
						sc += 8 - float64(r)*0.2
					} else {
						// Avoid breaking tenaces (A-Q, K-J)
						sc += 2 - float64(r)*0.4
					}
				} else {
					// Short plain suit: lead low trash rather than unprotected King/Queen
					if r == RankK || r == RankQ {
						sc -= 6
					} else {
						sc += 6 - float64(r)*0.35
					}
				}
				if enemyVoid && unseenTrumps > 0 {
					sc -= 14
				}
				if belief.StrongDiscard[partner][s] && !(enemyVoid && unseenTrumps > 0) {
					sc += 12
				} else if belief.WeakDiscard[partner][s] && !isMaster(c) {
					sc -= 6
				}
			}

			if noise > 0 {
				sc += (rng.Float64() - 0.5) * noise
			}
			if sc > bestScore {
				bestScore = sc
				bestCard = c
			}
		}
		return bestCard
	}

	// FOLLOWING (2nd, 3rd, or 4th seat)
	leadSuit := state.TrickLeadSuit
	curWinIdx := ResolveTrickWinnerIndex(state.CurrentTrick, trump, leadSuit)
	curWinner := state.CurrentTrick[curWinIdx].Player
	curWinCard := state.CurrentTrick[curWinIdx].Card
	partnerWinning := curWinner == partner
	canFollow := moves[0].Suit() == leadSuit

	hyp := make([]TrickPlay, len(state.CurrentTrick)+1)
	copy(hyp, state.CurrentTrick)

	// Precompute 3rd-seat top winning touching-equals card (classic Whist: play lowest of top sequence,
	// e.g. J from K-Q-J, A from A-7-6).
	thirdBestEqual := NoCard
	if canFollow && seatPos == 2 {
		topWin := NoCard
		for _, c := range moves {
			hyp[len(hyp)-1] = TrickPlay{Player: player, Card: c}
			if ResolveTrickWinnerIndex(hyp, trump, leadSuit) == len(hyp)-1 {
				if topWin == NoCard || c.Rank() > topWin.Rank() {
					topWin = c
				}
			}
		}
		if topWin != NoCard {
			cur := topWin
			for cur.Rank() > Rank2 {
				below := MakeCard(cur.Suit(), cur.Rank()-1)
				if !ContainsCard(hand, below) {
					break
				}
				hyp[len(hyp)-1] = TrickPlay{Player: player, Card: below}
				if ResolveTrickWinnerIndex(hyp, trump, leadSuit) != len(hyp)-1 {
					break
				}
				cur = below
			}
			thirdBestEqual = cur
		}
	}

	// Classic Whist high-low trump echo ("The Peter"): when following low in a plain suit with 5+ trumps
	// and at least two low spot cards, drop the second-lowest first so the next follow completes a high-low call.
	peterCard := NoCard
	if canFollow && leadSuit != trump && ownTrumps >= 5 && unseenTrumps > 0 &&
		!belief.TrumpCall[player] && !belief.PeterStarted[player][leadSuit] {
		var lowSpots []Card
		for _, mc := range moves {
			if mc.Rank() <= Rank8 {
				lowSpots = append(lowSpots, mc)
			}
		}
		if len(lowSpots) >= 2 {
			sort.Slice(lowSpots, func(i, j int) bool { return lowSpots[i].Rank() < lowSpots[j].Rank() })
			peterCard = lowSpots[1]
		}
	}

	for _, c := range moves {
		hyp[len(hyp)-1] = TrickPlay{Player: player, Card: c}
		weTake := ResolveTrickWinnerIndex(hyp, trump, leadSuit) == len(hyp)-1
		r := c.Rank()
		sc := 0.0

		if canFollow {
			if seatPos == 3 {
				// 4th hand: win as cheaply as possible if opponent is winning; duck low if partner already won!
				if partnerWinning {
					sc += 22 - float64(r)*1.4
				} else if weTake {
					sc += 34 - float64(r)*1.2
				} else {
					sc += 8 - float64(r)*1.5
				}
			} else if seatPos == 2 {
				// 3rd hand: high if partner isn't securely winning; duck low if partner played a master or ruffed!
				partnerSolid := partnerWinning && ((leadSuit != trump && curWinCard.Suit() == trump) || isMaster(curWinCard) || curWinCard.Rank() >= RankK)
				if partnerSolid {
					sc += 22 - float64(r)*1.4
				} else if weTake {
					if c == thirdBestEqual {
						sc += 38
					} else {
						sc += 26 + float64(r)*0.4
					}
				} else {
					sc += 8 - float64(r)*1.4
				}
			} else {
				// 2nd hand: low by default; cover an honor with an honor (classic Cavendish convention)
				leadCard := state.CurrentTrick[0].Card
				if leadCard.IsHonor() && weTake && r > leadCard.Rank() && r <= leadCard.Rank()+2 {
					sc += 20 - float64(r)*0.2
				} else if !weTake {
					sc += 16 - float64(r)*1.3
				} else {
					sc += 14 - float64(r)*1.0
				}
			}
			// Prefer starting a high-low Peter signal when following low with 5+ trumps
			if peterCard != NoCard && c == peterCard && !weTake {
				sc += 4.5
			}
		} else {
			// VOID IN LED SUIT: ruff with low trump or discard worthless card from weak plain suit
			if c.Suit() == trump {
				partnerSolid := partnerWinning && (seatPos == 3 || (leadSuit != trump && curWinCard.Suit() == trump) || isMaster(curWinCard) || curWinCard.Rank() >= RankK)
				if partnerSolid {
					// Never waste a trump over partner's winning card!
					sc -= 26 + float64(r)*1.2
				} else if weTake {
					// Ruff as cheaply as possible
					sc += 28 - float64(r)*1.1
				} else {
					// Never under-ruff uselessly
					sc -= 32 + float64(r)*1.0
				}
			} else {
				// Discard lowest card from weakest non-master suit
				sc += 12 - float64(r)*1.5
				if isMaster(c) {
					sc -= 18
				}
				if len(suitCards[c.Suit()]) == 1 && !c.IsHonor() {
					// Creating a clean void for future ruffing!
					sc += 4.5
				}
			}
		}

		if noise > 0 {
			sc += (rng.Float64() - 0.5) * noise
		}
		if sc > bestScore {
			bestScore = sc
			bestCard = c
		}
	}

	return bestCard
}

// ---------------------------------------------------------------------------
// BELIEF-CONSISTENT DETERMINIZED PIMC SEARCH (ZERO CHEATING)
// ---------------------------------------------------------------------------

type worldSlot struct {
	player int
	need   int
	cards  []Card
}

func sampleDeterminizedWorld(state *State, viewer int, belief *BeliefState, rng *rand.Rand) *State {
	sim := state.Clone()
	baseSlots := make([]worldSlot, 0, NumPlayers-1)
	for p := 0; p < NumPlayers; p++ {
		if p == viewer {
			continue
		}
		baseSlots = append(baseSlots, worldSlot{
			player: p,
			need:   len(state.Hands[p]),
		})
	}

	// Pin publicly known Dealer TurnUpCard if still unplayed and not in viewer's hand!
	pinnedIdx := -1
	if belief.KnownDealerC >= 0 {
		for i := range baseSlots {
			if baseSlots[i].player == state.Dealer && baseSlots[i].need > 0 {
				pinnedIdx = i
				break
			}
		}
	}

	pool := make([]Card, len(belief.UnseenCards))
	copy(pool, belief.UnseenCards)

	// Retry up to 16 attempts if greedy assignment hits a void fallback.
	const maxAttempts = 16
	var bestSlots []worldSlot
	eligible := make([]int, 0, len(baseSlots))

	for attempt := 0; attempt < maxAttempts; attempt++ {
		for i := len(pool) - 1; i > 0; i-- {
			j := rng.IntN(i + 1)
			pool[i], pool[j] = pool[j], pool[i]
		}

		// Place most-constrained suits first so inferred voids satisfy cleanly.
		sort.SliceStable(pool, func(i, j int) bool {
			vi, vj := 0, 0
			si, sj := pool[i].Suit(), pool[j].Suit()
			for p := 0; p < NumPlayers; p++ {
				if belief.Voids[p][si] {
					vi++
				}
				if belief.Voids[p][sj] {
					vj++
				}
			}
			return vi > vj
		})

		slots := make([]worldSlot, len(baseSlots))
		for i, bs := range baseSlots {
			slots[i] = worldSlot{
				player: bs.player,
				need:   bs.need,
				cards:  make([]Card, 0, bs.need),
			}
		}
		if pinnedIdx >= 0 {
			slots[pinnedIdx].cards = append(slots[pinnedIdx].cards, belief.KnownDealerC)
			slots[pinnedIdx].need--
		}

		usedFallback := false
		for _, card := range pool {
			eligible = eligible[:0]
			s := card.Suit()
			for i := range slots {
				if slots[i].need > 0 && !belief.Voids[slots[i].player][s] {
					eligible = append(eligible, i)
				}
			}
			if len(eligible) == 0 {
				usedFallback = true
				for i := range slots {
					if slots[i].need > 0 {
						eligible = append(eligible, i)
					}
				}
			}
			totalNeed := 0
			for _, idx := range eligible {
				totalNeed += slots[idx].need
			}
			if totalNeed == 0 {
				break
			}
			pick := rng.IntN(totalNeed)
			chosen := eligible[len(eligible)-1]
			for _, idx := range eligible {
				pick -= slots[idx].need
				if pick < 0 {
					chosen = idx
					break
				}
			}
			slots[chosen].cards = append(slots[chosen].cards, card)
			slots[chosen].need--
		}

		bestSlots = slots
		if !usedFallback {
			break
		}
	}

	for _, sl := range bestSlots {
		sim.Hands[sl.player] = sl.cards
	}
	return sim
}

func computeFirstPlainLeads(state *State) [NumPlayers]Suit {
	leads := [NumPlayers]Suit{-1, -1, -1, -1}
	for _, tr := range state.CompletedTricks {
		if len(tr.Plays) > 0 && tr.LeadSuit != state.TrumpSuit && leads[tr.Leader] < 0 {
			leads[tr.Leader] = tr.LeadSuit
		}
	}
	if len(state.CurrentTrick) > 0 {
		lead := state.CurrentTrick[0]
		if state.TrickLeadSuit != state.TrumpSuit && leads[lead.Player] < 0 {
			leads[lead.Player] = state.TrickLeadSuit
		}
	}
	return leads
}

func rolloutWorldToEnd(sim *State, baseBelief *BeliefState, baseFirstLeads [NumPlayers]Suit, rng *rand.Rand) [2]int {
	var played [DeckSize]bool
	for c := 0; c < DeckSize; c++ {
		played[c] = true
	}
	var rem [4]int
	for p := 0; p < NumPlayers; p++ {
		for _, c := range sim.Hands[p] {
			played[c] = false
			rem[c.Suit()]++
		}
	}

	firstPlainLead := baseFirstLeads
	var light BeliefState
	light.Trump = sim.TrumpSuit
	light.Dealer = sim.Dealer
	light.KnownDealerC = NoCard
	light.Played = played
	light.Voids = baseBelief.Voids
	light.TrumpCall = baseBelief.TrumpCall
	light.WeakDiscard = baseBelief.WeakDiscard
	light.StrongDiscard = baseBelief.StrongDiscard
	light.PeterStarted = baseBelief.PeterStarted

	for sim.Phase == PhasePlaying {
		p := sim.CurrentPlayer
		partner := PartnerOf(p)
		light.Viewer = p
		light.Partner = partner
		light.PartnerLead = firstPlainLead[partner]
		light.RemainingSuit = rem
		for _, hc := range sim.Hands[p] {
			light.RemainingSuit[hc.Suit()]--
		}
		c := SelectTacticalCard(sim, p, &light, rng, 0)
		if len(sim.CurrentTrick) == 0 {
			if c.Suit() != sim.TrumpSuit && firstPlainLead[p] < 0 {
				firstPlainLead[p] = c.Suit()
			}
		} else if c.Suit() != sim.TrickLeadSuit {
			light.Voids[p][sim.TrickLeadSuit] = true
		}
		light.Played[c] = true
		rem[c.Suit()]--
		applyPlayInPlace(sim, p, c, false)
	}
	return sim.TricksWonByTeam
}

// pruneEquivalentMoves collapses adjacent cards of the same suit with no intervening unseen cards.
// Keeps the lowest card of each equivalent run (e.g. 2 over 3 when ducking/discarding),
// except when leading touching honors (J+ on seatPos == 0) where classic Whist leads the top honor.
func pruneEquivalentMoves(state *State, moves []Card, played *[DeckSize]bool) []Card {
	if len(moves) <= 1 {
		return moves
	}
	isLead := len(state.CurrentTrick) == 0
	sorted := make([]Card, len(moves))
	copy(sorted, moves)
	sort.Slice(sorted, func(i, j int) bool {
		if sorted[i].Suit() != sorted[j].Suit() {
			return sorted[i].Suit() < sorted[j].Suit()
		}
		return sorted[i].Rank() < sorted[j].Rank()
	})

	kept := make([]Card, 0, len(sorted))
	i := 0
	for i < len(sorted) {
		j := i + 1
		for j < len(sorted) && sorted[j].Suit() == sorted[i].Suit() {
			prev := sorted[j-1]
			cur := sorted[j]
			unplayedBetween := false
			for r := prev.Rank() + 1; r < cur.Rank(); r++ {
				if !played[MakeCard(cur.Suit(), r)] {
					unplayedBetween = true
					break
				}
			}
			if unplayedBetween {
				break
			}
			j++
		}
		// Run sorted[i..j-1] is strategically equivalent.
		// Lead top of touching honors (e.g. K from K-Q-J); otherwise keep the lowest card (e.g. 2 from 3-2).
		if isLead && j-i >= 2 && sorted[j-1].Rank() >= RankJ {
			kept = append(kept, sorted[j-1])
		} else {
			kept = append(kept, sorted[i])
		}
		i = j
	}
	return kept
}

// prunePartnerTrollMoves filters out pointless partner-overtakes and partner-ruffs
// before Monte Carlo rollouts so rollout variance never makes a bot trump or overtake
// its own partner's guaranteed (4th-seat) or solid master (3rd-seat) winning trick.
func prunePartnerTrollMoves(state *State, player int, moves []Card, belief *BeliefState) []Card {
	seatPos := len(state.CurrentTrick)
	if len(moves) <= 1 || (seatPos != 2 && seatPos != 3) {
		return moves
	}
	trump := state.TrumpSuit
	leadSuit := state.TrickLeadSuit
	curWinIdx := ResolveTrickWinnerIndex(state.CurrentTrick, trump, leadSuit)
	if state.CurrentTrick[curWinIdx].Player != PartnerOf(player) {
		return moves
	}
	curWinCard := state.CurrentTrick[curWinIdx].Card
	canFollow := moves[0].Suit() == leadSuit

	partnerSolid := seatPos == 3
	if !partnerSolid {
		higherOut := 0
		for r := curWinCard.Rank() + 1; r <= RankA; r++ {
			hc := MakeCard(curWinCard.Suit(), r)
			if !belief.Played[hc] && !ContainsCard(state.Hands[player], hc) {
				higherOut++
			}
		}
		partnerSolid = (leadSuit != trump && curWinCard.Suit() == trump) ||
			higherOut == 0 || curWinCard.Rank() >= RankK
	}
	if !partnerSolid {
		return moves
	}

	filtered := make([]Card, 0, len(moves))
	if !canFollow {
		for _, c := range moves {
			if c.Suit() != trump {
				filtered = append(filtered, c)
			}
		}
	} else {
		hyp := make([]TrickPlay, len(state.CurrentTrick)+1)
		copy(hyp, state.CurrentTrick)
		for _, c := range moves {
			hyp[len(hyp)-1] = TrickPlay{Player: player, Card: c}
			if ResolveTrickWinnerIndex(hyp, trump, leadSuit) != len(hyp)-1 {
				filtered = append(filtered, c)
			}
		}
	}
	if len(filtered) == 0 {
		return moves
	}
	return filtered
}

// playTiebreak provides a tiny deterministic preference (strictly below a single-world
// trick delta so it never overrides a real Monte Carlo trick gain): shed the lowest card
// when losing a trick, win cheaply, and save trumps when discarding.
func playTiebreak(state *State, player int, c Card) float64 {
	const scale = 0.01
	trump := state.TrumpSuit
	if len(state.CurrentTrick) == 0 {
		// On lead, gently prefer preserving mid-high non-honors over burning them on a tie
		return -float64(c.Rank()) * 0.02 * scale
	}
	hyp := make([]TrickPlay, len(state.CurrentTrick)+1)
	copy(hyp, state.CurrentTrick)
	hyp[len(hyp)-1] = TrickPlay{Player: player, Card: c}
	weTake := ResolveTrickWinnerIndex(hyp, trump, state.TrickLeadSuit) == len(hyp)-1
	curWinIdx := ResolveTrickWinnerIndex(state.CurrentTrick, trump, state.TrickLeadSuit)
	partnerWinning := state.CurrentTrick[curWinIdx].Player == PartnerOf(player)

	if partnerWinning {
		if weTake {
			// On a tie, avoid unnecessarily overtaking partner's already-winning card
			sc := -2.0 - float64(c.Rank())*0.15
			if c.Suit() == trump && state.TrickLeadSuit != trump {
				sc -= 2.5
			}
			return sc * scale
		}
		// Partner is winning: play the lowest card and keep trumps
		sc := -float64(c.Rank()) * 0.12
		if c.Suit() == trump && state.TrickLeadSuit != trump {
			sc -= 2.5
		}
		return sc * scale
	}
	if weTake {
		// Win with the cheapest winning card (e.g. J over Q, low trump over high trump)
		sc := -float64(c.Rank()) * 0.12
		if c.Suit() == trump && state.TrickLeadSuit != trump {
			sc -= 0.4
		}
		return sc * scale
	}
	// Losing or discarding: always play the lowest possible card and preserve trumps
	sc := -float64(c.Rank()) * 0.28
	if c.Suit() == trump {
		sc -= 2.5
	}
	return sc * scale
}

// ChoosePlayCard selects the optimal card for player using Casual/Club/Master presets.
func ChoosePlayCard(state *State, player int, diff Difficulty, rng *rand.Rand) PlayDecision {
	return ChoosePlayCardWithLevel(state, player, diff, -1, rng)
}

// ChoosePlayCardWithLevel selects a card scaled smoothly by effective AI level (0..100).
// Levels 0..24 use tactical heuristics with declining noise; levels 25..100 scale determinized
// Monte Carlo rollout depth from Parlor (12 worlds) through Grandmaster (115 worlds).
func ChoosePlayCardWithLevel(state *State, player int, diff Difficulty, aiLevel int, rng *rand.Rand) PlayDecision {
	if rng == nil {
		rng = NewCryptoRNG()
	}
	leg := AnalyzeHandLegality(state, player)
	if len(leg.LegalCards) == 0 {
		return PlayDecision{Card: NoCard, ReasonKey: "coach_general", WinRatePct: -1}
	}
	if len(leg.LegalCards) == 1 {
		return PlayDecision{
			Card:         leg.LegalCards[0],
			ReasonKey:    "coach_forced",
			ReasonParams: map[string]any{"card": int(leg.LegalCards[0])},
			WinRatePct:   -1,
		}
	}

	belief := BuildBelief(state, player)
	level := ResolveEffectiveLevel(diff, aiLevel)

	if level < 25 {
		// Smooth Rookie tactical noise: 14.0 at LV.0 down to 4.5 at LV.24
		noise := 14.0 - (float64(level)/24.0)*9.5
		c := SelectTacticalCard(state, player, &belief, rng, noise)
		return annotatePlayDecision(state, player, c, &belief, -1)
	}

	candidates := pruneEquivalentMoves(state, leg.LegalCards, &belief.Played)
	candidates = prunePartnerTrollMoves(state, player, candidates, &belief)
	if len(candidates) == 1 {
		return annotatePlayDecision(state, player, candidates[0], &belief, -1)
	}

	// Smooth rollout scaling from 12 worlds (LV.25) to 115 worlds (LV.100)
	t := float64(level-25) / 75.0
	baseWorlds := 12 + int(math.Round(t*t*55.0+t*48.0))
	worlds := baseWorlds
	if state.TrickNumber >= 8 {
		worlds = int(float64(baseWorlds) * 1.25)
	} else if state.TrickNumber <= 4 {
		worlds = int(float64(baseWorlds) * 0.85)
	}
	if worlds < 10 {
		worlds = 10
	}

	sampled := make([]*State, worlds)
	for w := 0; w < worlds; w++ {
		sampled[w] = sampleDeterminizedWorld(state, player, &belief, rng)
	}

	myTeam := TeamOf(player)
	bestCard := candidates[0]
	bestVal := -1e9
	bestWinRate := 50

	mcJitter := 0.0
	if level < 45 {
		mcJitter = float64(45-level) * 0.45
	}

	baseFirstLeads := computeFirstPlainLeads(state)

	for _, cand := range candidates {
		candBelief := belief
		candLeads := baseFirstLeads
		if len(state.CurrentTrick) == 0 {
			if cand.Suit() != state.TrumpSuit && candLeads[player] < 0 {
				candLeads[player] = cand.Suit()
			}
		} else if cand.Suit() != state.TrickLeadSuit {
			candBelief.Voids[player][state.TrickLeadSuit] = true
			if cand.Suit() != state.TrumpSuit {
				if cand.Rank() <= Rank6 {
					candBelief.WeakDiscard[player][cand.Suit()] = true
				} else if cand.Rank() <= Rank10 {
					candBelief.StrongDiscard[player][cand.Suit()] = true
				}
			}
		}

		totalUtil := 0.0
		wins := 0
		for w := 0; w < worlds; w++ {
			sim := sampled[w].Clone()
			applyPlayInPlace(sim, player, cand, false)
			var tricks [2]int
			if sim.Phase == PhasePlaying {
				tricks = rolloutWorldToEnd(sim, &candBelief, candLeads, rng)
			} else {
				tricks = sim.TricksWonByTeam
			}
			myTricks := tricks[myTeam]
			if myTricks >= 7 {
				wins++
				totalUtil += 30.0 + float64(myTricks-BookSize)*10.0
			} else {
				totalUtil += -30.0 - float64(BookSize-myTricks+1)*10.0
			}
		}
		avgUtil := totalUtil/float64(worlds) + playTiebreak(state, player, cand)
		if mcJitter > 0 {
			avgUtil += (rng.Float64() - 0.5) * mcJitter
		}
		if avgUtil > bestVal {
			bestVal = avgUtil
			bestCard = cand
			bestWinRate = int(math.Round(float64(wins) * 100.0 / float64(worlds)))
		}
	}

	return annotatePlayDecision(state, player, bestCard, &belief, bestWinRate)
}

func annotatePlayDecision(state *State, player int, c Card, belief *BeliefState, winRate int) PlayDecision {
	trump := state.TrumpSuit
	seatPos := len(state.CurrentTrick)
	partner := PartnerOf(player)
	hand := state.Hands[player]
	params := map[string]any{"card": int(c), "suit": int(c.Suit())}
	key := "coach_general"

	suitLen := 0
	ownTrumps := 0
	suitHigh := NoCard
	suitLow := NoCard
	for _, hc := range hand {
		if hc.Suit() == c.Suit() {
			suitLen++
			if suitHigh == NoCard || hc.Rank() > suitHigh.Rank() {
				suitHigh = hc
			}
			if suitLow == NoCard || hc.Rank() < suitLow.Rank() {
				suitLow = hc
			}
		}
		if hc.Suit() == trump {
			ownTrumps++
		}
	}

	if seatPos == 0 {
		if c.Suit() == trump && belief.TrumpCall[partner] && belief.RemainingSuit[trump] > 0 {
			key = "coach_lead_answer_trump_call"
		} else if c.Suit() == trump && ownTrumps >= 4 && belief.RemainingSuit[trump] > 0 {
			key = "coach_lead_trump_draw"
		} else {
			higher := 0
			for r := c.Rank() + 1; r <= RankA; r++ {
				hc := MakeCard(c.Suit(), r)
				if !belief.Played[hc] && !ContainsCard(hand, hc) {
					higher++
				}
			}
			isTopOfTouching := c.IsHonor() && c.Rank() > Rank2 &&
				ContainsCard(hand, MakeCard(c.Suit(), c.Rank()-1)) &&
				(c.Rank() == RankA || !ContainsCard(hand, MakeCard(c.Suit(), c.Rank()+1)))
			if higher == 0 {
				key = "coach_lead_master"
			} else if c.Suit() == belief.PartnerLead {
				key = "coach_lead_return_partner"
			} else if belief.StrongDiscard[partner][c.Suit()] {
				key = "coach_lead_partner_signal"
			} else if isTopOfTouching {
				key = "coach_lead_top_honor"
			} else if suitLen >= 4 {
				key = "coach_lead_long_suit"
			} else if suitLen <= 2 && ownTrumps > 0 && c.Suit() != trump {
				key = "coach_lead_short_suit"
			} else {
				key = "coach_general"
			}
		}
	} else {
		hyp := make([]TrickPlay, len(state.CurrentTrick)+1)
		copy(hyp, state.CurrentTrick)
		hyp[len(hyp)-1] = TrickPlay{Player: player, Card: c}
		weTake := ResolveTrickWinnerIndex(hyp, trump, state.TrickLeadSuit) == len(hyp)-1
		curWinIdx := ResolveTrickWinnerIndex(state.CurrentTrick, trump, state.TrickLeadSuit)
		partnerWinning := state.CurrentTrick[curWinIdx].Player == partner

		if weTake {
			if c.Suit() == trump && state.TrickLeadSuit != trump {
				key = "coach_ruff"
			} else if partnerWinning {
				key = "coach_overtake_partner"
			} else if seatPos == 3 {
				key = "coach_fourth_win_cheap"
			} else if seatPos == 2 && (c.IsHonor() || c == suitHigh) {
				key = "coach_third_high"
			} else {
				key = "coach_win_trick"
			}
		} else if partnerWinning {
			key = "coach_partner_winning"
		} else if c.Suit() == state.TrickLeadSuit {
			// Detect strategic ducking: deliberately playing low despite holding a higher legal winner
			couldWin := false
			for _, hc := range hand {
				if hc.Suit() == state.TrickLeadSuit && hc != c {
					hyp[len(hyp)-1] = TrickPlay{Player: player, Card: hc}
					if ResolveTrickWinnerIndex(hyp, trump, state.TrickLeadSuit) == len(hyp)-1 {
						couldWin = true
						break
					}
				}
			}
			if couldWin && seatPos == 2 {
				key = "coach_duck_control"
			} else if seatPos == 1 && (c.Rank() <= Rank8 || c == suitLow) {
				key = "coach_second_low"
			} else {
				key = "coach_follow_low"
			}
		} else {
			key = "coach_discard"
		}
	}

	return PlayDecision{
		Card:         c,
		ReasonKey:    key,
		ReasonParams: params,
		WinRatePct:   winRate,
	}
}
