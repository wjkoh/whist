package engine

import (
	"errors"
	"fmt"
	"math/rand/v2"
)

const (
	NumPlayers      = 4
	HandSize        = 13
	TotalTricks     = 13
	BookSize        = 6
	DefaultGameGoal = 5
)

type Phase string

const (
	PhasePlaying  Phase = "playing"
	PhaseRoundEnd Phase = "round_end"
)

// TeamOf returns the partnership index: 0 = South/North (Us), 1 = West/East (Them).
func TeamOf(seat int) int {
	return seat % 2
}

// PartnerOf returns the partner seat across the table.
func PartnerOf(seat int) int {
	return (seat + 2) % NumPlayers
}

// TrickPlay records one card played to a trick.
type TrickPlay struct {
	Player int  `json:"player"`
	Card   Card `json:"card"`
}

// CompletedTrick records one finished 4-card trick.
type CompletedTrick struct {
	TrickNumber int         `json:"trickNumber"`
	Leader      int         `json:"leader"`
	Plays       []TrickPlay `json:"plays"`
	Winner      int         `json:"winner"`
	LeadSuit    Suit        `json:"leadSuit"`
	WasRuff     bool        `json:"wasRuff"`
}

// GameEvent describes the most recent play for UI animations and audio.
type GameEvent struct {
	Type           string `json:"type"`
	Player         int    `json:"player"`
	Card           Card   `json:"card"`
	WasRuff        bool   `json:"wasRuff,omitempty"`
	TrickCompleted bool   `json:"trickCompleted,omitempty"`
	TrickWinner    int    `json:"trickWinner"`
	GameWonBy      int    `json:"gameWonBy"`   // -1 if none, 0 or 1 if a team reached GameGoal
	RubberWonBy    int    `json:"rubberWonBy"` // -1 if none, 0 or 1 if a team reached 2 games
}

// RoundResult stores the exact trick, honor, game, and rubber scoring at Trick 13.
type RoundResult struct {
	WinningTeam   int    `json:"winningTeam"`
	TeamTricks    [2]int `json:"teamTricks"`
	SeatTricks    [4]int `json:"seatTricks"`
	TrickPoints   [2]int `json:"trickPoints"`
	HonorPoints   [2]int `json:"honorPoints"`
	TotalDelta    [2]int `json:"totalDelta"`
	HonorsCount   [2]int `json:"honorsCount"`
	HonorsEnabled bool   `json:"honorsEnabled"`
	GameWonBy     int    `json:"gameWonBy"`
	RubberWonBy   int    `json:"rubberWonBy"`
}

// MatchScore tracks ongoing Game points (toward GameGoal) and Games won (toward 2-game Rubber).
type MatchScore struct {
	GameGoal      int    `json:"gameGoal"`
	HonorsEnabled bool   `json:"honorsEnabled"`
	Points        [2]int `json:"points"`
	Games         [2]int `json:"games"`
	Rubbers       [2]int `json:"rubbers"`
}

// State holds the complete state of one Classic Partnership Whist hand.
type State struct {
	RoundNumber   int        `json:"roundNumber"`
	Dealer        int        `json:"dealer"`
	Match         MatchScore `json:"match"`
	Phase         Phase      `json:"phase"`
	Hands         [4][]Card  `json:"hands"`
	InitialHonors [2]int     `json:"initialHonors"`
	TrumpSuit     Suit       `json:"trumpSuit"`
	TurnUpCard    Card       `json:"turnUpCard"`
	TurnUpVisible bool       `json:"turnUpVisible"`

	TrickNumber     int              `json:"trickNumber"`
	TrickLeader     int              `json:"trickLeader"`
	CurrentPlayer   int              `json:"currentPlayer"`
	CurrentTrick    []TrickPlay      `json:"currentTrick"`
	TrickLeadSuit   Suit             `json:"trickLeadSuit"`
	CompletedTricks []CompletedTrick `json:"completedTricks"`
	TricksWonBySeat [4]int           `json:"tricksWonBySeat"`
	TricksWonByTeam [2]int           `json:"tricksWonByTeam"`

	LastEvent *GameEvent   `json:"lastEvent"`
	Result    *RoundResult `json:"result"`
}

// LegalAnalysis reports which cards in a player's hand are legal and why others are blocked.
type LegalAnalysis struct {
	LegalCards []Card          `json:"legalCards"`
	Reasons    map[Card]string `json:"reasons"`
}

// NewRound deals a new 4-player Classic Whist hand.
// The Dealer's 13th card is turned face-up to set TrumpSuit and remains publicly visible
// until the Dealer plays their card on Trick 1.
func NewRound(dealer, roundNumber int, match MatchScore, rng *rand.Rand, customDeck []Card) *State {
	if match.GameGoal <= 0 {
		match.GameGoal = DefaultGameGoal
	}
	if roundNumber <= 0 {
		roundNumber = 1
	}
	if rng == nil {
		rng = rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
	}
	d := ((dealer % NumPlayers) + NumPlayers) % NumPlayers

	var deck []Card
	validCustom := len(customDeck) == DeckSize
	if validCustom {
		var seen [DeckSize]bool
		for _, c := range customDeck {
			if c < 0 || int(c) >= DeckSize || seen[c] {
				validCustom = false
				break
			}
			seen[c] = true
		}
	}
	if validCustom {
		deck = make([]Card, DeckSize)
		copy(deck, customDeck)
	} else {
		deck = ShuffleDeck(rng)
	}

	// Deal 13 cards per seat; Dealer's 13th card is the turn-up card setting trump.
	var hands [4][]Card
	for p := 0; p < NumPlayers; p++ {
		h := make([]Card, HandSize)
		copy(h, deck[p*HandSize:(p+1)*HandSize])
		hands[p] = h
	}

	turnUp := hands[d][HandSize-1]
	trump := turnUp.Suit()

	var honors [2]int
	for p := 0; p < NumPlayers; p++ {
		for _, c := range hands[p] {
			if c.Suit() == trump && c.IsHonor() {
				honors[TeamOf(p)]++
			}
		}
		hands[p] = SortHand(hands[p], trump)
	}

	leader := (d + 1) % NumPlayers
	return &State{
		RoundNumber:     roundNumber,
		Dealer:          d,
		Match:           match,
		Phase:           PhasePlaying,
		Hands:           hands,
		InitialHonors:   honors,
		TrumpSuit:       trump,
		TurnUpCard:      turnUp,
		TurnUpVisible:   true,
		TrickNumber:     1,
		TrickLeader:     leader,
		CurrentPlayer:   leader,
		CurrentTrick:    []TrickPlay{},
		TrickLeadSuit:   -1,
		CompletedTricks: []CompletedTrick{},
	}
}

// Clone returns a deep copy of State for immutable transitions and PIMC rollouts.
func (s *State) Clone() *State {
	c := *s
	for p := 0; p < NumPlayers; p++ {
		c.Hands[p] = make([]Card, len(s.Hands[p]))
		copy(c.Hands[p], s.Hands[p])
	}
	c.CurrentTrick = make([]TrickPlay, len(s.CurrentTrick))
	copy(c.CurrentTrick, s.CurrentTrick)

	c.CompletedTricks = make([]CompletedTrick, len(s.CompletedTricks))
	for i, t := range s.CompletedTricks {
		tc := t
		tc.Plays = make([]TrickPlay, len(t.Plays))
		copy(tc.Plays, t.Plays)
		c.CompletedTricks[i] = tc
	}
	if s.LastEvent != nil {
		e := *s.LastEvent
		c.LastEvent = &e
	}
	if s.Result != nil {
		r := *s.Result
		c.Result = &r
	}
	return &c
}

// AnalyzeHandLegality returns all legal cards in player's hand plus reason codes for blocked cards.
func AnalyzeHandLegality(state *State, player int) LegalAnalysis {
	res := LegalAnalysis{
		LegalCards: []Card{},
		Reasons:    map[Card]string{},
	}
	if state.Phase != PhasePlaying || player < 0 || player >= NumPlayers || state.CurrentPlayer != player {
		return res
	}
	hand := state.Hands[player]
	if len(state.CurrentTrick) == 0 {
		res.LegalCards = append(res.LegalCards, hand...)
		return res
	}

	reqSuit := state.TrickLeadSuit
	hasFollow := false
	for _, c := range hand {
		if c.Suit() == reqSuit {
			hasFollow = true
			break
		}
	}
	if hasFollow {
		for _, c := range hand {
			if c.Suit() == reqSuit {
				res.LegalCards = append(res.LegalCards, c)
			} else {
				res.Reasons[c] = "must_follow_suit"
			}
		}
		return res
	}

	res.LegalCards = append(res.LegalCards, hand...)
	return res
}

// ResolveTrickWinnerIndex returns the index (0..len(plays)-1) of the winning play.
func ResolveTrickWinnerIndex(plays []TrickPlay, trump Suit, leadSuit Suit) int {
	if len(plays) == 0 {
		return -1
	}
	bestIdx := -1
	bestRank := Rank(-1)

	// 1. Highest Trump wins if any trump was played.
	for i, pl := range plays {
		if pl.Card.Suit() == trump && pl.Card.Rank() > bestRank {
			bestRank = pl.Card.Rank()
			bestIdx = i
		}
	}
	if bestIdx >= 0 {
		return bestIdx
	}

	// 2. Otherwise highest card of leadSuit wins.
	for i, pl := range plays {
		if pl.Card.Suit() == leadSuit && pl.Card.Rank() > bestRank {
			bestRank = pl.Card.Rank()
			bestIdx = i
		}
	}
	if bestIdx >= 0 {
		return bestIdx
	}
	return 0
}

// ApplyPlay executes a card play and resolves completed tricks and round end.
func ApplyPlay(state *State, player int, card Card) (*State, error) {
	if state.Phase != PhasePlaying {
		return nil, errors.New("not in playing phase")
	}
	if state.CurrentPlayer != player {
		return nil, fmt.Errorf("not player %d's turn", player)
	}
	leg := AnalyzeHandLegality(state, player)
	if !ContainsCard(leg.LegalCards, card) {
		return nil, fmt.Errorf("illegal card %s for player %d", card, player)
	}

	next := state.Clone()
	applyPlayInPlace(next, player, card, true)
	return next, nil
}

// applyPlayInPlace mutates state directly for ultra-fast PIMC rollout loops.
func applyPlayInPlace(s *State, player int, card Card, recordDetails bool) {
	isLeader := len(s.CurrentTrick) == 0

	// Remove card from hand
	hand := s.Hands[player]
	for i, c := range hand {
		if c == card {
			hand = append(hand[:i], hand[i+1:]...)
			break
		}
	}
	s.Hands[player] = hand

	// Classic Whist law: Dealer picks up the face-up turn-up card when playing to Trick 1.
	if s.TurnUpVisible && player == s.Dealer {
		s.TurnUpVisible = false
	}

	if isLeader {
		s.TrickLeader = player
		s.TrickLeadSuit = card.Suit()
	}

	wasRuff := false
	if !isLeader && card.Suit() == s.TrumpSuit && s.TrickLeadSuit != s.TrumpSuit {
		highestPriorTrump := Rank(-1)
		for _, pl := range s.CurrentTrick {
			if pl.Card.Suit() == s.TrumpSuit && pl.Card.Rank() > highestPriorTrump {
				highestPriorTrump = pl.Card.Rank()
			}
		}
		wasRuff = card.Rank() > highestPriorTrump
	}
	s.CurrentTrick = append(s.CurrentTrick, TrickPlay{Player: player, Card: card})

	if recordDetails {
		evType := "play"
		if wasRuff {
			evType = "ruff"
		}
		s.LastEvent = &GameEvent{
			Type:        evType,
			Player:      player,
			Card:        card,
			WasRuff:     wasRuff,
			TrickWinner: -1,
			GameWonBy:   -1,
			RubberWonBy: -1,
		}
	}

	if len(s.CurrentTrick) < NumPlayers {
		s.CurrentPlayer = (player + 1) % NumPlayers
		return
	}

	// Trick complete
	winIdx := ResolveTrickWinnerIndex(s.CurrentTrick, s.TrumpSuit, s.TrickLeadSuit)
	winner := s.CurrentTrick[winIdx].Player
	winTeam := TeamOf(winner)
	s.TricksWonBySeat[winner]++
	s.TricksWonByTeam[winTeam]++

	trickRuffed := s.CurrentTrick[winIdx].Card.Suit() == s.TrumpSuit && s.TrickLeadSuit != s.TrumpSuit

	if recordDetails {
		playsCopy := make([]TrickPlay, len(s.CurrentTrick))
		copy(playsCopy, s.CurrentTrick)
		s.CompletedTricks = append(s.CompletedTricks, CompletedTrick{
			TrickNumber: s.TrickNumber,
			Leader:      s.TrickLeader,
			Plays:       playsCopy,
			Winner:      winner,
			LeadSuit:    s.TrickLeadSuit,
			WasRuff:     trickRuffed,
		})
		s.LastEvent.TrickCompleted = true
		s.LastEvent.TrickWinner = winner
	}

	if s.TrickNumber >= TotalTricks {
		s.Phase = PhaseRoundEnd
		s.CurrentPlayer = -1
		res := scoreRound(s)
		s.Result = &res
		if recordDetails {
			s.LastEvent.GameWonBy = res.GameWonBy
			s.LastEvent.RubberWonBy = res.RubberWonBy
		}
		return
	}

	s.TrickNumber++
	s.TrickLeader = winner
	s.CurrentPlayer = winner
	s.CurrentTrick = s.CurrentTrick[:0]
	s.TrickLeadSuit = -1
}

func scoreRound(s *State) RoundResult {
	winTeam := 0
	if s.TricksWonByTeam[1] > s.TricksWonByTeam[0] {
		winTeam = 1
	}

	var trickPts [2]int
	trickPts[winTeam] = s.TricksWonByTeam[winTeam] - BookSize

	var honorPts [2]int
	if s.Match.HonorsEnabled {
		for tm := 0; tm < 2; tm++ {
			if s.InitialHonors[tm] == 4 {
				honorPts[tm] = 4
			} else if s.InitialHonors[tm] == 3 {
				honorPts[tm] = 2
			}
		}
	}

	// Classic English Whist rule: Tricks count before Honors, and Honors alone cannot score the game-winning point
	// when a partnership starts the hand at (GameGoal - 1).
	goal := s.Match.GameGoal
	if goal <= 0 {
		goal = DefaultGameGoal
	}
	startPoints := s.Match.Points
	var awardedHonors [2]int
	var totalDelta [2]int
	gameWonBy := -1
	rubberWonBy := -1

	// Apply trick points first
	s.Match.Points[winTeam] += trickPts[winTeam]
	totalDelta[winTeam] += trickPts[winTeam]
	if s.Match.Points[winTeam] >= goal {
		gameWonBy = winTeam
	} else if other := 1 - winTeam; s.Match.Points[other] >= goal {
		// Guard against mid-match GameGoal reduction stranding the other team above goal
		gameWonBy = other
	}

	// Apply honor points only if game not already won by tricks
	if gameWonBy < 0 && s.Match.HonorsEnabled {
		for tm := 0; tm < 2; tm++ {
			if honorPts[tm] > 0 && startPoints[tm] < goal-1 {
				add := honorPts[tm]
				if s.Match.Points[tm]+add > goal {
					add = goal - s.Match.Points[tm]
				}
				s.Match.Points[tm] += add
				awardedHonors[tm] = add
				totalDelta[tm] += add
				if s.Match.Points[tm] >= goal && gameWonBy < 0 {
					gameWonBy = tm
				}
			}
		}
	}

	if gameWonBy >= 0 {
		s.Match.Games[gameWonBy]++
		s.Match.Points = [2]int{0, 0}
		if s.Match.Games[gameWonBy] >= 2 {
			rubberWonBy = gameWonBy
			s.Match.Rubbers[gameWonBy]++
			s.Match.Games = [2]int{0, 0}
		}
	}

	return RoundResult{
		WinningTeam:   winTeam,
		TeamTricks:    s.TricksWonByTeam,
		SeatTricks:    s.TricksWonBySeat,
		TrickPoints:   trickPts,
		HonorPoints:   awardedHonors,
		TotalDelta:    totalDelta,
		HonorsCount:   s.InitialHonors,
		HonorsEnabled: s.Match.HonorsEnabled,
		GameWonBy:     gameWonBy,
		RubberWonBy:   rubberWonBy,
	}
}
