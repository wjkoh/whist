package main

import (
	"crypto/aes"
	"crypto/cipher"
	crand "crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/wjkoh/whist/engine"
)

const (
	defaultGameID    = "default"
	maxGameIDLen     = 64
	maxSessions      = 512
	maxTrackedIPs    = 4096
	maxHTTPBodyBytes = 64 << 10
	defaultTokenTTL  = 7 * 24 * time.Hour
	sessionEvictAge  = 30 * time.Minute
)

var tokenAAD = []byte("whist-mcp:v1")

// Session stores the complete hidden game state for one Whist match.
type Session struct {
	ID         string            `json:"id"`
	State      *engine.State     `json:"state"`
	Difficulty engine.Difficulty `json:"difficulty"`
	AILevel    int               `json:"aiLevel"`
	UpdatedAt  int64             `json:"updatedAt"`
}

func (s *Session) clone() *Session {
	if s == nil {
		return nil
	}
	cp := *s
	if s.State != nil {
		cp.State = s.State.Clone()
	}
	return &cp
}

// HTTPOptions configures HTTP transport security and OpenAPI metadata.
type HTTPOptions struct {
	RateLimitPerMin int
	TrustProxy      bool
	PublicURL       string
}

// Server implements both MCP JSON-RPC 2.0 (stdio & Streamable HTTP) and REST/OpenAPI endpoints.
type Server struct {
	mu          sync.Mutex
	sessionOpMu sync.Mutex
	sessions    map[string]*Session
	aead        cipher.AEAD
	tokenTTL    time.Duration
	nowFunc     func() time.Time
}

// NewServer constructs a Whist MCP server using a 32-byte AES-256-GCM key for stateless game tokens.
func NewServer(key []byte) *Server {
	block, err := aes.NewCipher(key)
	if err != nil {
		panic(fmt.Sprintf("invalid AES key: %v", err))
	}
	aead, err := cipher.NewGCM(block)
	if err != nil {
		panic(fmt.Sprintf("invalid GCM cipher: %v", err))
	}
	return &Server{
		sessions: make(map[string]*Session),
		aead:     aead,
		tokenTTL: defaultTokenTTL,
		nowFunc:  time.Now,
	}
}

func (s *Server) now() time.Time {
	if s.nowFunc != nil {
		return s.nowFunc()
	}
	return time.Now()
}

func newRequestRNG(seed uint64) *rand.Rand {
	if seed != 0 {
		return rand.New(rand.NewPCG(seed, seed^0x9e3779b97f4a7c15))
	}
	return rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))
}

func randomGameID() string {
	var b [8]byte
	if _, err := crand.Read(b[:]); err != nil {
		return fmt.Sprintf("g-%x", rand.Uint64())
	}
	return "g-" + hex.EncodeToString(b[:])
}

func validateSessionState(st *engine.State) error {
	if st == nil {
		return errors.New("missing state")
	}
	if st.Dealer < 0 || st.Dealer >= engine.NumPlayers {
		return errors.New("invalid dealer in game_token")
	}
	if st.Phase != engine.PhasePlaying && st.Phase != engine.PhaseRoundEnd {
		return errors.New("invalid phase in game_token")
	}
	if st.Phase == engine.PhasePlaying && (st.CurrentPlayer < 0 || st.CurrentPlayer >= engine.NumPlayers) {
		return errors.New("invalid current player in game_token")
	}
	if st.Phase == engine.PhaseRoundEnd {
		if st.CurrentPlayer != -1 && (st.CurrentPlayer < 0 || st.CurrentPlayer >= engine.NumPlayers) {
			return errors.New("invalid current player in game_token")
		}
		if st.Result == nil {
			return errors.New("missing round result in game_token")
		}
	}
	if st.TrickNumber < 1 || st.TrickNumber > engine.HandSize {
		return errors.New("invalid trick number in game_token")
	}
	if st.TrumpSuit < engine.SuitSpades || st.TrumpSuit > engine.SuitClubs {
		return errors.New("invalid trump suit in game_token")
	}
	maxTrickLen := engine.NumPlayers - 1
	if st.Phase == engine.PhaseRoundEnd {
		maxTrickLen = engine.NumPlayers
	}
	if len(st.CurrentTrick) > maxTrickLen {
		return errors.New("invalid current trick length in game_token")
	}
	if len(st.CurrentTrick) > 0 && (st.TrickLeadSuit < engine.SuitSpades || st.TrickLeadSuit > engine.SuitClubs) {
		return errors.New("invalid trick lead suit in game_token")
	}
	for _, pl := range st.CurrentTrick {
		if pl.Player < 0 || pl.Player >= engine.NumPlayers || pl.Card < 0 || int(pl.Card) >= engine.DeckSize {
			return errors.New("invalid current trick entry in game_token")
		}
	}
	for p := 0; p < engine.NumPlayers; p++ {
		for _, c := range st.Hands[p] {
			if c < 0 || int(c) >= engine.DeckSize {
				return errors.New("invalid card in game_token")
			}
		}
	}
	return nil
}

// ==================== STATELESS ENCRYPTED GAME TOKENS ====================

func (s *Server) encodeToken(sess *Session) (string, error) {
	if sess.UpdatedAt == 0 {
		sess.UpdatedAt = s.now().Unix()
	}
	raw, err := json.Marshal(sess)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, s.aead.NonceSize())
	if _, err := crand.Read(nonce); err != nil {
		return "", err
	}
	sealed := s.aead.Seal(nonce, nonce, raw, tokenAAD)
	return base64.RawURLEncoding.EncodeToString(sealed), nil
}

func (s *Server) decodeToken(tok string) (*Session, error) {
	data, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(tok))
	if err != nil {
		return nil, errors.New("invalid game_token encoding")
	}
	ns := s.aead.NonceSize()
	if len(data) < ns+s.aead.Overhead() {
		return nil, errors.New("game_token too short")
	}
	plain, err := s.aead.Open(nil, data[:ns], data[ns:], tokenAAD)
	if err != nil {
		return nil, errors.New("invalid or expired game_token")
	}
	var sess Session
	if err := json.Unmarshal(plain, &sess); err != nil || sess.State == nil {
		return nil, errors.New("corrupt game_token payload")
	}
	if err := validateSessionState(sess.State); err != nil {
		return nil, err
	}
	if s.tokenTTL > 0 {
		if sess.UpdatedAt <= 0 {
			return nil, errors.New("invalid or expired game_token")
		}
		age := s.now().Sub(time.Unix(sess.UpdatedAt, 0))
		if age > s.tokenTTL || age < -5*time.Minute {
			return nil, errors.New("invalid or expired game_token")
		}
	}
	return &sess, nil
}

// loadSession returns a cloned copy safe to mutate without holding s.mu, plus whether it came from a stateless token.
func (s *Server) loadSession(gameID, token string) (*Session, bool, error) {
	return s.loadSessionInternal(gameID, token, false)
}

func (s *Server) loadSessionInternal(gameID, token string, statelessHTTP bool) (*Session, bool, error) {
	if strings.TrimSpace(token) != "" {
		sess, err := s.decodeToken(token)
		if err != nil {
			return nil, true, err
		}
		return sess, true, nil
	}
	if statelessHTTP {
		return nil, true, errors.New("game_token is required over stateless HTTP")
	}
	id := strings.TrimSpace(gameID)
	if id == "" {
		id = defaultGameID
	}
	if len(id) > maxGameIDLen {
		return nil, false, fmt.Errorf("game_id exceeds maximum length of %d", maxGameIDLen)
	}
	s.mu.Lock()
	sess, ok := s.sessions[id]
	var cp *Session
	if ok && sess != nil && sess.State != nil {
		cp = sess.clone()
	}
	s.mu.Unlock()
	if cp == nil {
		return nil, false, fmt.Errorf("no active game for game_id=%q; call new_game first", id)
	}
	return cp, false, nil
}

// storeSession saves a session under s.mu with bounded memory eviction.
// Stateless token requests do not touch s.sessions unless persistInMemory is true.
func (s *Server) storeSession(sess *Session, persistInMemory bool) {
	sess.UpdatedAt = s.now().Unix()
	if !persistInMemory {
		return
	}
	if sess.ID == "" {
		sess.ID = defaultGameID
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.sessions[sess.ID]; !exists && len(s.sessions) >= maxSessions {
		cutoff := s.now().Add(-sessionEvictAge).Unix()
		for k, v := range s.sessions {
			if v.UpdatedAt < cutoff {
				delete(s.sessions, k)
			}
		}
		// Enforce hard cap by evicting oldest entries if still full.
		for len(s.sessions) >= maxSessions {
			oldestKey := ""
			var oldestTS int64
			first := true
			for k, v := range s.sessions {
				if first || v.UpdatedAt < oldestTS {
					first = false
					oldestKey = k
					oldestTS = v.UpdatedAt
				}
			}
			if oldestKey == "" {
				break
			}
			delete(s.sessions, oldestKey)
		}
	}
	s.sessions[sess.ID] = sess.clone()
}

// ==================== CARD PARSING & PUBLIC PROJECTION ====================

// ParseCard parses flexible human or LLM card strings like "♠A", "SA", "AS",
// "♥10", "10H", "d7", "Ace of Spades", "10 of Hearts", or "7 Clubs".
func ParseCard(input string) (engine.Card, error) {
	raw := strings.TrimSpace(input)
	if raw == "" {
		return engine.NoCard, errors.New("empty card string")
	}
	// Normalize dashes/underscores to spaces, strip Unicode variation selectors (emoji suits), and drop whole-word "OF".
	clean := strings.NewReplacer("-", " ", "_", " ", "\uFE0F", "", "\uFE0E", "").Replace(strings.ToUpper(raw))
	fields := strings.Fields(clean)
	filtered := make([]string, 0, len(fields))
	for _, f := range fields {
		if f == "OF" {
			continue
		}
		filtered = append(filtered, f)
	}
	up := strings.Join(filtered, "")
	if up == "" {
		return engine.NoCard, fmt.Errorf("could not parse card %q", input)
	}

	// Match Unicode symbols and multi-character suit names BEFORE single letters
	// so plural suffixes like "CLUBS", "HEARTS", "DIAMONDS" never match "S" (Spades).
	suitMap := []struct {
		tok  string
		suit engine.Suit
	}{
		{"♠", engine.SuitSpades},
		{"♦", engine.SuitDiamonds},
		{"♥", engine.SuitHearts},
		{"♣", engine.SuitClubs},
		{"SPADES", engine.SuitSpades},
		{"SPADE", engine.SuitSpades},
		{"DIAMONDS", engine.SuitDiamonds},
		{"DIAMOND", engine.SuitDiamonds},
		{"HEARTS", engine.SuitHearts},
		{"HEART", engine.SuitHearts},
		{"CLUBS", engine.SuitClubs},
		{"CLUB", engine.SuitClubs},
		{"S", engine.SuitSpades},
		{"D", engine.SuitDiamonds},
		{"H", engine.SuitHearts},
		{"C", engine.SuitClubs},
	}

	suit := engine.Suit(-1)
	rest := up
	for _, sm := range suitMap {
		if strings.HasPrefix(up, sm.tok) {
			suit = sm.suit
			rest = strings.TrimPrefix(up, sm.tok)
			break
		}
		if strings.HasSuffix(up, sm.tok) {
			suit = sm.suit
			rest = strings.TrimSuffix(up, sm.tok)
			break
		}
	}
	if suit < 0 {
		return engine.NoCard, fmt.Errorf("could not parse suit in %q (use e.g. ♠A, ♥10, D7, CK)", input)
	}

	rankMap := map[string]engine.Rank{
		"2": engine.Rank2, "3": engine.Rank3, "4": engine.Rank4, "5": engine.Rank5,
		"6": engine.Rank6, "7": engine.Rank7, "8": engine.Rank8, "9": engine.Rank9,
		"10": engine.Rank10, "T": engine.Rank10,
		"J": engine.RankJ, "JACK": engine.RankJ,
		"Q": engine.RankQ, "QUEEN": engine.RankQ,
		"K": engine.RankK, "KING": engine.RankK,
		"A": engine.RankA, "ACE": engine.RankA,
	}
	rank, ok := rankMap[rest]
	if !ok {
		return engine.NoCard, fmt.Errorf("could not parse rank %q in %q (use 2-10, J, Q, K, A)", rest, input)
	}
	return engine.MakeCard(suit, rank), nil
}

func suitName(s engine.Suit) string {
	switch s {
	case engine.SuitSpades:
		return "♠ Spades"
	case engine.SuitDiamonds:
		return "♦ Diamonds"
	case engine.SuitHearts:
		return "♥ Hearts"
	case engine.SuitClubs:
		return "♣ Clubs"
	default:
		return "?"
	}
}

func seatLabel(seat int) string {
	if seat < 0 || seat >= engine.NumPlayers {
		return "?"
	}
	p := engine.BotProfiles[seat]
	if seat == 0 {
		return "You (South)"
	}
	if seat == 2 {
		return fmt.Sprintf("%s (North, Partner)", p.NameEn)
	}
	return fmt.Sprintf("%s (%s)", p.NameEn, p.SeatEn)
}

// PublicTrickPlay is a human-readable played card in the current trick.
type PublicTrickPlay struct {
	Seat   int    `json:"seat"`
	Player string `json:"player"`
	Card   string `json:"card"`
}

// PublicView contains strictly public Whist table state plus Seat 0's hand.
// It NEVER exposes bots' private hands.
type PublicView struct {
	GameID          string            `json:"game_id"`
	GameToken       string            `json:"game_token"`
	Phase           engine.Phase      `json:"phase"`
	RoundNumber     int               `json:"round_number"`
	TrickNumber     int               `json:"trick_number"`
	Dealer          string            `json:"dealer"`
	TrumpSuit       string            `json:"trump_suit"`
	TurnUpCard      string            `json:"turn_up_card,omitempty"`
	YourTurn        bool              `json:"your_turn"`
	YourHand        []string          `json:"your_hand"`
	LegalMoves      []string          `json:"legal_moves"`
	CurrentTrick    []PublicTrickPlay `json:"current_trick"`
	LeadSuit        string            `json:"lead_suit,omitempty"`
	TricksUs        int               `json:"tricks_us"`
	TricksThem      int               `json:"tricks_them"`
	MatchPointsUs   int               `json:"match_points_us"`
	MatchPointsThem int               `json:"match_points_them"`
	MatchSetsUs     int               `json:"match_sets_us"`
	MatchSetsThem   int               `json:"match_sets_them"`
	MatchGoal       int               `json:"match_goal"`
	BotCardCounts   map[string]int    `json:"bot_card_counts"`
	Difficulty      string            `json:"difficulty"`
	AILevel         int               `json:"ai_level"`
	Events          []string          `json:"events,omitempty"`
	RoundResult     *RoundSummary     `json:"round_result,omitempty"`
	BoardText       string            `json:"board_text"`
}

type RoundSummary struct {
	Winner        string `json:"winner"`
	TricksUs      int    `json:"tricks_us"`
	TricksThem    int    `json:"tricks_them"`
	PointsUs      int    `json:"points_us"`
	PointsThem    int    `json:"points_them"`
	TrickPointsUs int    `json:"trick_points_us,omitempty"`
	TrickPointsTh int    `json:"trick_points_them,omitempty"`
	HonorPointsUs int    `json:"honor_points_us,omitempty"`
	HonorPointsTh int    `json:"honor_points_them,omitempty"`
	SetWonBy      string `json:"set_won_by,omitempty"`
	MatchWonBy    string `json:"match_won_by,omitempty"`
}

func (s *Server) buildPublicView(sess *Session, events []string) (*PublicView, error) {
	st := sess.State
	tok, err := s.encodeToken(sess)
	if err != nil {
		return nil, err
	}

	sortedHand := engine.SortHand(st.Hands[0], st.TrumpSuit)
	handStrs := make([]string, len(sortedHand))
	for i, c := range sortedHand {
		handStrs[i] = c.String()
	}

	var legalStrs []string
	if st.Phase == engine.PhasePlaying && st.CurrentPlayer == 0 {
		leg := engine.AnalyzeHandLegality(st, 0)
		sortedLegal := engine.SortHand(leg.LegalCards, st.TrumpSuit)
		legalStrs = make([]string, len(sortedLegal))
		for i, c := range sortedLegal {
			legalStrs[i] = c.String()
		}
	} else {
		legalStrs = []string{}
	}

	curTrick := make([]PublicTrickPlay, len(st.CurrentTrick))
	for i, pl := range st.CurrentTrick {
		curTrick[i] = PublicTrickPlay{
			Seat:   pl.Player,
			Player: engine.BotProfiles[pl.Player].NameEn,
			Card:   pl.Card.String(),
		}
	}

	view := &PublicView{
		GameID:          sess.ID,
		GameToken:       tok,
		Phase:           st.Phase,
		RoundNumber:     st.RoundNumber,
		TrickNumber:     st.TrickNumber,
		Dealer:          seatLabel(st.Dealer),
		TrumpSuit:       suitName(st.TrumpSuit),
		YourTurn:        st.Phase == engine.PhasePlaying && st.CurrentPlayer == 0,
		YourHand:        handStrs,
		LegalMoves:      legalStrs,
		CurrentTrick:    curTrick,
		TricksUs:        st.TricksWonByTeam[0],
		TricksThem:      st.TricksWonByTeam[1],
		MatchPointsUs:   st.Match.Points[0],
		MatchPointsThem: st.Match.Points[1],
		MatchSetsUs:     st.Match.Games[0],
		MatchSetsThem:   st.Match.Games[1],
		MatchGoal:       st.Match.GameGoal,
		BotCardCounts: map[string]int{
			"Junho":   len(st.Hands[1]),
			"Mina":    len(st.Hands[2]),
			"Taehyun": len(st.Hands[3]),
		},
		Difficulty: string(sess.Difficulty),
		AILevel:    engine.ResolveEffectiveLevel(sess.Difficulty, sess.AILevel),
		Events:     events,
	}
	if st.TurnUpVisible && st.TurnUpCard != engine.NoCard {
		view.TurnUpCard = st.TurnUpCard.String()
	}
	if len(st.CurrentTrick) > 0 {
		view.LeadSuit = suitName(st.TrickLeadSuit)
	}
	if st.Result != nil {
		res := st.Result
		rs := &RoundSummary{
			Winner:        "Them",
			TricksUs:      res.TeamTricks[0],
			TricksThem:    res.TeamTricks[1],
			PointsUs:      res.TotalDelta[0],
			PointsThem:    res.TotalDelta[1],
			TrickPointsUs: res.TrickPoints[0],
			TrickPointsTh: res.TrickPoints[1],
			HonorPointsUs: res.HonorPoints[0],
			HonorPointsTh: res.HonorPoints[1],
		}
		if res.WinningTeam == 0 {
			rs.Winner = "Us"
		}
		if res.GameWonBy == 0 {
			rs.SetWonBy = "Us"
		} else if res.GameWonBy == 1 {
			rs.SetWonBy = "Them"
		}
		if res.RubberWonBy == 0 {
			rs.MatchWonBy = "Us"
		} else if res.RubberWonBy == 1 {
			rs.MatchWonBy = "Them"
		}
		view.RoundResult = rs
	}

	view.BoardText = formatBoardText(view)
	return view, nil
}

func formatBoardText(v *PublicView) string {
	var b strings.Builder
	fmt.Fprintf(&b, "WHIST · Round %d · Trick %d/13 · Trump: %s\n", v.RoundNumber, v.TrickNumber, v.TrumpSuit)
	fmt.Fprintf(&b, "Score: Us %d - %d Them (Match: Us %d/%d pts %d/2 Sets | Them %d/%d pts %d/2 Sets)\n",
		v.TricksUs, v.TricksThem,
		v.MatchPointsUs, v.MatchGoal, v.MatchSetsUs,
		v.MatchPointsThem, v.MatchGoal, v.MatchSetsThem)
	if v.TurnUpCard != "" {
		fmt.Fprintf(&b, "Turn-up card (%s): %s\n", v.Dealer, v.TurnUpCard)
	}
	if len(v.Events) > 0 {
		b.WriteString("Recent plays:\n")
		for _, ev := range v.Events {
			fmt.Fprintf(&b, "  - %s\n", ev)
		}
	}
	if len(v.CurrentTrick) > 0 {
		parts := make([]string, len(v.CurrentTrick))
		for i, pl := range v.CurrentTrick {
			parts[i] = fmt.Sprintf("%s: %s", pl.Player, pl.Card)
		}
		fmt.Fprintf(&b, "On table (lead %s): %s\n", v.LeadSuit, strings.Join(parts, " | "))
	}
	if v.Phase == engine.PhaseRoundEnd && v.RoundResult != nil {
		fmt.Fprintf(&b, "Round complete! Winner: %s (Us %d - %d Them, +%d / +%d pts).",
			v.RoundResult.Winner, v.RoundResult.TricksUs, v.RoundResult.TricksThem,
			v.RoundResult.PointsUs, v.RoundResult.PointsThem)
		if v.RoundResult.HonorPointsUs > 0 || v.RoundResult.HonorPointsTh > 0 {
			fmt.Fprintf(&b, " (Honors: +%d / +%d)", v.RoundResult.HonorPointsUs, v.RoundResult.HonorPointsTh)
		}
		if v.RoundResult.MatchWonBy != "" {
			fmt.Fprintf(&b, " MATCH WON BY %s!", strings.ToUpper(v.RoundResult.MatchWonBy))
		} else if v.RoundResult.SetWonBy != "" {
			fmt.Fprintf(&b, " SET WON BY %s!", strings.ToUpper(v.RoundResult.SetWonBy))
		}
		b.WriteString(" Call next_round to continue.")
	} else {
		fmt.Fprintf(&b, "Your hand (%d): %s\n", len(v.YourHand), strings.Join(v.YourHand, " "))
		if v.YourTurn {
			fmt.Fprintf(&b, "Legal plays: %s", strings.Join(v.LegalMoves, " "))
		}
	}
	return b.String()
}

// advanceBots runs AI bot turns until it is Seat 0's turn or the round finishes.
func advanceBots(sess *Session, rng *rand.Rand, events *[]string) error {
	for sess.State.Phase == engine.PhasePlaying && sess.State.CurrentPlayer != 0 {
		p := sess.State.CurrentPlayer
		dec := engine.ComputeDecisionWithLevel(sess.State, p, sess.Difficulty, sess.AILevel, rng)
		next, err := engine.ApplyPlay(sess.State, p, dec.Card)
		if err != nil {
			return err
		}
		sess.State = next
		ev := next.LastEvent
		line := fmt.Sprintf("%s played %s", engine.BotProfiles[p].NameEn, dec.Card.String())
		if ev != nil && ev.WasRuff {
			line += " (RUFF)"
		}
		if ev != nil && ev.TrickCompleted {
			line += fmt.Sprintf(" -> %s won the trick", engine.BotProfiles[ev.TrickWinner].NameEn)
		}
		*events = append(*events, line)
	}
	return nil
}

// ==================== CORE GAME ACTIONS ====================

type NewGameArgs struct {
	GameID     string `json:"game_id,omitempty"`
	Difficulty string `json:"difficulty,omitempty"`
	AILevel    *int   `json:"ai_level,omitempty"`
	GameGoal   int    `json:"game_goal,omitempty"`
	SetGoal    int    `json:"set_goal,omitempty"`
	Honors     bool   `json:"honors,omitempty"`
	Tutorial   bool   `json:"tutorial,omitempty"`
	Seed       uint64 `json:"seed,omitempty"`
}

func (s *Server) NewGame(args NewGameArgs) (*PublicView, error) {
	return s.newGameInternal(args, false)
}

func (s *Server) newGameInternal(args NewGameArgs, statelessHTTP bool) (*PublicView, error) {
	id := strings.TrimSpace(args.GameID)
	if len(id) > maxGameIDLen {
		return nil, fmt.Errorf("game_id exceeds maximum length of %d", maxGameIDLen)
	}
	persistInMemory := !statelessHTTP
	if id == "" {
		if statelessHTTP {
			// Isolate HTTP callers so they cannot clobber each other's sessions.
			id = randomGameID()
		} else {
			id = defaultGameID
		}
	}

	diff, err := parseDifficulty(args.Difficulty, args.AILevel != nil)
	if err != nil {
		return nil, err
	}
	lvl := -1
	if args.AILevel != nil {
		if *args.AILevel < 0 || *args.AILevel > 100 {
			return nil, errors.New("ai_level must be between 0 and 100")
		}
		lvl = *args.AILevel
	}

	goal := args.GameGoal
	if goal == 0 && args.SetGoal != 0 {
		goal = args.SetGoal
	}
	if goal == 0 {
		goal = engine.DefaultGameGoal
	} else if goal != 5 && goal != 7 && goal != 10 {
		return nil, errors.New("game_goal must be 5, 7, or 10")
	}

	rng := newRequestRNG(args.Seed)

	match := engine.MatchScore{GameGoal: goal, HonorsEnabled: args.Honors}
	var st *engine.State
	if args.Tutorial {
		st = engine.NewTutorialRound()
		st.Match = match
	} else {
		st = engine.NewRound(3, 1, match, rng, nil)
	}

	sess := &Session{
		ID:         id,
		State:      st,
		Difficulty: diff,
		AILevel:    lvl,
	}
	var events []string
	if err := advanceBots(sess, rng, &events); err != nil {
		return nil, err
	}
	s.storeSession(sess, persistInMemory)
	return s.buildPublicView(sess, events)
}

type SessionRefArgs struct {
	GameID    string `json:"game_id,omitempty"`
	GameToken string `json:"game_token,omitempty"`
}

func (s *Server) GetState(args SessionRefArgs) (*PublicView, error) {
	return s.getStateInternal(args, false)
}

func (s *Server) getStateInternal(args SessionRefArgs, statelessHTTP bool) (*PublicView, error) {
	sess, _, err := s.loadSessionInternal(args.GameID, args.GameToken, statelessHTTP)
	if err != nil {
		return nil, err
	}
	return s.buildPublicView(sess, nil)
}

type PlayCardArgs struct {
	GameID    string `json:"game_id,omitempty"`
	GameToken string `json:"game_token,omitempty"`
	Card      string `json:"card"`
}

func (s *Server) PlayCard(args PlayCardArgs) (*PublicView, error) {
	return s.playCardInternal(args, false)
}

func (s *Server) playCardInternal(args PlayCardArgs, statelessHTTP bool) (*PublicView, error) {
	// Serialize in-memory session mutations to prevent lost-update races across concurrent calls.
	if !statelessHTTP && strings.TrimSpace(args.GameToken) == "" {
		s.sessionOpMu.Lock()
		defer s.sessionOpMu.Unlock()
	}
	sess, fromToken, err := s.loadSessionInternal(args.GameID, args.GameToken, statelessHTTP)
	if err != nil {
		return nil, err
	}
	if sess.State.Phase != engine.PhasePlaying {
		return nil, errors.New("round has ended; call next_round or new_game")
	}
	if sess.State.CurrentPlayer != 0 {
		return nil, errors.New("not your turn")
	}
	card, err := ParseCard(args.Card)
	if err != nil {
		return nil, err
	}

	next, err := engine.ApplyPlay(sess.State, 0, card)
	if err != nil {
		return nil, err
	}
	sess.State = next
	line := fmt.Sprintf("You played %s", card.String())
	if next.LastEvent != nil && next.LastEvent.WasRuff {
		line += " (RUFF)"
	}
	if next.LastEvent != nil && next.LastEvent.TrickCompleted {
		line += fmt.Sprintf(" -> %s won the trick", engine.BotProfiles[next.LastEvent.TrickWinner].NameEn)
	}
	events := []string{line}

	rng := newRequestRNG(0)
	if err := advanceBots(sess, rng, &events); err != nil {
		return nil, err
	}
	// Stateless game_token / HTTP calls do not overwrite server-side sessions map.
	s.storeSession(sess, !fromToken && !statelessHTTP)
	return s.buildPublicView(sess, events)
}

func (s *Server) NextRound(args SessionRefArgs) (*PublicView, error) {
	return s.nextRoundInternal(args, false)
}

func (s *Server) nextRoundInternal(args SessionRefArgs, statelessHTTP bool) (*PublicView, error) {
	if !statelessHTTP && strings.TrimSpace(args.GameToken) == "" {
		s.sessionOpMu.Lock()
		defer s.sessionOpMu.Unlock()
	}
	sess, fromToken, err := s.loadSessionInternal(args.GameID, args.GameToken, statelessHTTP)
	if err != nil {
		return nil, err
	}
	prev := sess.State
	if prev.Phase != engine.PhaseRoundEnd {
		return nil, errors.New("current round is still in progress; finish all 13 tricks or call new_game")
	}
	nextDealer := (prev.Dealer + 1) % engine.NumPlayers
	nextRoundNum := prev.RoundNumber + 1
	rng := newRequestRNG(0)
	sess.State = engine.NewRound(nextDealer, nextRoundNum, prev.Match, rng, nil)
	var events []string
	if err := advanceBots(sess, rng, &events); err != nil {
		return nil, err
	}
	s.storeSession(sess, !fromToken && !statelessHTTP)
	return s.buildPublicView(sess, events)
}

type CoachAdvice struct {
	RecommendedCard string         `json:"recommended_card"`
	WinRatePct      int            `json:"win_rate_pct"`
	ReasonKey       string         `json:"reason_key"`
	ReasonParams    map[string]any `json:"reason_params,omitempty"`
}

func (s *Server) AskCoach(args SessionRefArgs) (*CoachAdvice, error) {
	return s.askCoachInternal(args, false)
}

func (s *Server) askCoachInternal(args SessionRefArgs, statelessHTTP bool) (*CoachAdvice, error) {
	sess, _, err := s.loadSessionInternal(args.GameID, args.GameToken, statelessHTTP)
	if err != nil {
		return nil, err
	}
	if sess.State.Phase != engine.PhasePlaying || sess.State.CurrentPlayer != 0 {
		return nil, errors.New("coach advice is available only on your turn during play")
	}
	rng := newRequestRNG(0)
	dec := engine.ComputeDecisionWithLevel(sess.State, 0, engine.DifficultyMaster, 85, rng)
	return &CoachAdvice{
		RecommendedCard: dec.Card.String(),
		WinRatePct:      dec.WinRatePct,
		ReasonKey:       dec.ReasonKey,
		ReasonParams:    dec.ReasonParams,
	}, nil
}

func parseDifficulty(raw string, hasAILevel bool) (engine.Difficulty, error) {
	clean := strings.ToLower(strings.TrimSpace(raw))
	if clean == "" {
		if hasAILevel {
			return engine.DifficultyAdaptive, nil
		}
		return engine.DifficultyClub, nil
	}
	switch clean {
	case "casual":
		return engine.DifficultyCasual, nil
	case "club":
		return engine.DifficultyClub, nil
	case "master":
		return engine.DifficultyMaster, nil
	case "adaptive":
		return engine.DifficultyAdaptive, nil
	default:
		return "", fmt.Errorf("invalid difficulty %q (use casual, club, master, or adaptive)", raw)
	}
}

// ==================== MCP JSON-RPC 2.0 PROTOCOL ====================

type rpcRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Result  any             `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

// HandleRPC processes a single MCP JSON-RPC 2.0 message. Returns nil for notifications.
func (s *Server) HandleRPC(raw []byte) *rpcResponse {
	return s.handleRPCInternal(raw, false)
}

func (s *Server) handleRPCInternal(raw []byte, statelessHTTP bool) *rpcResponse {
	var req rpcRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		return &rpcResponse{
			JSONRPC: "2.0",
			Error:   &rpcError{Code: -32700, Message: "parse error: invalid JSON"},
		}
	}
	if req.JSONRPC != "" && req.JSONRPC != "2.0" {
		return &rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &rpcError{Code: -32600, Message: "invalid jsonrpc version; expected 2.0"},
		}
	}

	// Per JSON-RPC 2.0, any request without an id (or null id) is a notification and returns no response.
	if len(req.ID) == 0 || string(req.ID) == "null" {
		return nil
	}

	switch req.Method {
	case "initialize":
		proto := "2025-03-26"
		var initParams struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		if len(req.Params) > 0 && json.Unmarshal(req.Params, &initParams) == nil && initParams.ProtocolVersion != "" {
			proto = initParams.ProtocolVersion
		}
		return &rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"protocolVersion": proto,
				"capabilities": map[string]any{
					"tools": map[string]any{"listChanged": false},
				},
				"serverInfo": map[string]any{
					"name":    "whist-mcp",
					"version": serverVersion,
				},
				"instructions": "Classic 4-player Partnership Whist engine. You (South) partner with Mina (North) against Junho (West) and Taehyun (East). Always show board_text and legal_moves clearly to the user, and pass game_token when playing over stateless HTTP.",
			},
		}

	case "ping":
		return &rpcResponse{JSONRPC: "2.0", ID: req.ID, Result: map[string]any{}}

	case "tools/list":
		return &rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result:  map[string]any{"tools": whistToolDefs()},
		}

	case "tools/call":
		var call struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := json.Unmarshal(req.Params, &call); err != nil {
			return &rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   &rpcError{Code: -32602, Message: "invalid tools/call params"},
			}
		}
		res, text, err := s.dispatchTool(call.Name, call.Arguments, statelessHTTP)
		if err != nil {
			return &rpcResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result: map[string]any{
					"isError": true,
					"content": []map[string]any{{"type": "text", "text": err.Error()}},
				},
			}
		}
		return &rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Result: map[string]any{
				"content":           []map[string]any{{"type": "text", "text": text}},
				"structuredContent": res,
			},
		}

	default:
		return &rpcResponse{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   &rpcError{Code: -32601, Message: "method not found: " + req.Method},
		}
	}
}

func (s *Server) dispatchTool(name string, rawArgs json.RawMessage, statelessHTTP bool) (any, string, error) {
	if len(rawArgs) == 0 {
		rawArgs = []byte("{}")
	}
	switch name {
	case "new_game":
		var a NewGameArgs
		if err := json.Unmarshal(rawArgs, &a); err != nil {
			return nil, "", errors.New("invalid new_game arguments")
		}
		view, err := s.newGameInternal(a, statelessHTTP)
		if err != nil {
			return nil, "", err
		}
		return view, renderToolText(view.BoardText, view), nil

	case "get_state":
		var a SessionRefArgs
		if err := json.Unmarshal(rawArgs, &a); err != nil {
			return nil, "", errors.New("invalid get_state arguments")
		}
		view, err := s.getStateInternal(a, statelessHTTP)
		if err != nil {
			return nil, "", err
		}
		return view, renderToolText(view.BoardText, view), nil

	case "play_card":
		var a PlayCardArgs
		if err := json.Unmarshal(rawArgs, &a); err != nil {
			return nil, "", errors.New("invalid play_card arguments")
		}
		view, err := s.playCardInternal(a, statelessHTTP)
		if err != nil {
			return nil, "", err
		}
		return view, renderToolText(view.BoardText, view), nil

	case "next_round":
		var a SessionRefArgs
		if err := json.Unmarshal(rawArgs, &a); err != nil {
			return nil, "", errors.New("invalid next_round arguments")
		}
		view, err := s.nextRoundInternal(a, statelessHTTP)
		if err != nil {
			return nil, "", err
		}
		return view, renderToolText(view.BoardText, view), nil

	case "ask_coach":
		var a SessionRefArgs
		if err := json.Unmarshal(rawArgs, &a); err != nil {
			return nil, "", errors.New("invalid ask_coach arguments")
		}
		adv, err := s.askCoachInternal(a, statelessHTTP)
		if err != nil {
			return nil, "", err
		}
		var summary string
		if adv.WinRatePct >= 0 {
			summary = fmt.Sprintf("AI Coach recommends %s (est. win chance: %d%%, reason: %s)",
				adv.RecommendedCard, adv.WinRatePct, adv.ReasonKey)
		} else {
			summary = fmt.Sprintf("AI Coach recommends %s (forced or equivalent move, reason: %s)",
				adv.RecommendedCard, adv.ReasonKey)
		}
		return adv, renderToolText(summary, adv), nil

	default:
		return nil, "", fmt.Errorf("unknown tool: %s", name)
	}
}

func renderToolText(summary string, payload any) string {
	b, _ := json.Marshal(payload)
	return summary + "\n\n" + string(b)
}

func newGameSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"difficulty": map[string]any{"type": "string", "enum": []string{"casual", "club", "master", "adaptive"}, "description": "Bot AI strength (default: club, or adaptive when ai_level is set)."},
			"ai_level":   map[string]any{"type": "integer", "minimum": 0, "maximum": 100, "description": "Optional fine-grained AI level (0-100)."},
			"game_goal":  map[string]any{"type": "integer", "enum": []int{5, 7, 10}, "description": "Points needed to win one Set (default: 5)."},
			"set_goal":   map[string]any{"type": "integer", "enum": []int{5, 7, 10}, "description": "Alias for game_goal: points needed to win one Set (default: 5)."},
			"honors":     map[string]any{"type": "boolean", "description": "Enable classic trump A-K-Q-J Honors bonus (default: false)."},
			"tutorial":   map[string]any{"type": "boolean", "description": "Deal the scripted teaching hand (default: false)."},
			"seed":       map[string]any{"type": "integer", "minimum": 0, "description": "Optional deterministic PRNG seed."},
			"game_id":    map[string]any{"type": "string", "maxLength": maxGameIDLen, "description": "Optional local session name (default: 'default' in stdio mode)."},
		},
	}
}

func sessionRefSchema() map[string]any {
	return map[string]any{
		"type": "object",
		"properties": map[string]any{
			"game_id":    map[string]any{"type": "string", "maxLength": maxGameIDLen},
			"game_token": map[string]any{"type": "string", "description": "Stateless encrypted token returned by previous tool calls."},
		},
	}
}

func playCardSchema() map[string]any {
	return map[string]any{
		"type":     "object",
		"required": []string{"card"},
		"properties": map[string]any{
			"card":       map[string]any{"type": "string", "description": "Card to play (e.g. '♠A', '♥10', 'SA', 'D7', 'Ace of Spades')."},
			"game_id":    map[string]any{"type": "string", "maxLength": maxGameIDLen},
			"game_token": map[string]any{"type": "string"},
		},
	}
}

func whistToolDefs() []map[string]any {
	return []map[string]any{
		{
			"name":        "new_game",
			"description": "Start a new Classic 4-Player Partnership Whist match and deal Round 1. Returns your hand, trump suit, legal plays, and game_token.",
			"inputSchema": newGameSchema(),
		},
		{
			"name":        "get_state",
			"description": "Get the current Whist table state, your hand, legal plays, and match score (strictly public info; never reveals bot hands).",
			"inputSchema": sessionRefSchema(),
		},
		{
			"name":        "play_card",
			"description": "Play a legal card from your hand (e.g. '♠A', '♥10', 'D7', 'Ace of Spades'). Automatically runs bot turns until your next turn or round end.",
			"inputSchema": playCardSchema(),
		},
		{
			"name":        "next_round",
			"description": "Deal the next round in the active Whist match after a round ends, rotating the dealer clockwise and carrying forward Set/Match scores.",
			"inputSchema": sessionRefSchema(),
		},
		{
			"name":        "ask_coach",
			"description": "Ask the Go PIMC AI Coach for the best legal card on your turn plus estimated win chance.",
			"inputSchema": sessionRefSchema(),
		},
	}
}

// ==================== HTTP TRANSPORT (STREAMABLE MCP + REST/OPENAPI) ====================

type ipLimiter struct {
	mu          sync.Mutex
	maxPerM     int
	hits        map[string][]time.Time
	lastCleanup time.Time
	nowFunc     func() time.Time
}

func newIPLimiter(maxPerMin int) *ipLimiter {
	return &ipLimiter{
		maxPerM: maxPerMin,
		hits:    make(map[string][]time.Time),
		nowFunc: time.Now,
	}
}

func (l *ipLimiter) allow(ip string) bool {
	if l.maxPerM <= 0 {
		return true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.nowFunc()
	cutoff := now.Add(-time.Minute)

	// Periodically sweep expired IPs to keep memory strictly bounded.
	if now.Sub(l.lastCleanup) > time.Minute || len(l.hits) > maxTrackedIPs {
		for k, arr := range l.hits {
			kept := arr[:0]
			for _, ts := range arr {
				if ts.After(cutoff) {
					kept = append(kept, ts)
				}
			}
			if len(kept) == 0 {
				delete(l.hits, k)
			} else {
				l.hits[k] = kept
			}
		}
		// Hard cap eviction if still flooded within one minute.
		for len(l.hits) >= maxTrackedIPs {
			for k := range l.hits {
				delete(l.hits, k)
				break
			}
		}
		l.lastCleanup = now
	}

	arr := l.hits[ip]
	kept := arr[:0]
	for _, ts := range arr {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= l.maxPerM {
		l.hits[ip] = kept
		return false
	}
	l.hits[ip] = append(kept, now)
	return true
}

// HTTPHandler returns an http.Handler exposing /mcp, /openapi.json, /healthz, and /v1/* REST routes.
func (s *Server) HTTPHandler(rateLimitPerMin int) http.Handler {
	return s.HTTPHandlerWithOptions(HTTPOptions{RateLimitPerMin: rateLimitPerMin})
}

// HTTPHandlerWithOptions returns an http.Handler with explicit proxy and OpenAPI options.
func (s *Server) HTTPHandlerWithOptions(opts HTTPOptions) http.Handler {
	limiter := newIPLimiter(opts.RateLimitPerMin)
	mux := http.NewServeMux()

	decodeBody := func(w http.ResponseWriter, r *http.Request, dst any, allowEmpty bool) (int, error) {
		r.Body = http.MaxBytesReader(w, r.Body, maxHTTPBodyBytes)
		err := json.NewDecoder(r.Body).Decode(dst)
		if err == nil {
			return http.StatusOK, nil
		}
		if allowEmpty && errors.Is(err, io.EOF) {
			return http.StatusOK, nil
		}
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return http.StatusRequestEntityTooLarge, errors.New("request body too large")
		}
		return http.StatusBadRequest, errors.New("invalid JSON request body")
	}

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "GET required"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "service": "whist-mcp", "version": serverVersion})
	})

	mux.HandleFunc("/openapi.json", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "GET required"})
			return
		}
		writeJSON(w, http.StatusOK, whistOpenAPISpec(r, opts.PublicURL))
	})

	mux.HandleFunc("/mcp", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required for /mcp"})
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxHTTPBodyBytes)
		body, err := io.ReadAll(r.Body)
		if err != nil {
			var maxErr *http.MaxBytesError
			if errors.As(err, &maxErr) {
				writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "request body too large"})
				return
			}
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "failed to read body"})
			return
		}
		resp := s.handleRPCInternal(body, true)
		if resp == nil {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		writeJSON(w, http.StatusOK, resp)
	})

	mux.HandleFunc("/v1/games", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
			return
		}
		var args NewGameArgs
		if status, err := decodeBody(w, r, &args, true); err != nil {
			writeJSON(w, status, map[string]string{"error": err.Error()})
			return
		}
		view, err := s.newGameInternal(args, true)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("/v1/games/state", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
			return
		}
		var args SessionRefArgs
		if status, err := decodeBody(w, r, &args, false); err != nil {
			writeJSON(w, status, map[string]string{"error": err.Error()})
			return
		}
		view, err := s.getStateInternal(args, true)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("/v1/games/play", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
			return
		}
		var args PlayCardArgs
		if status, err := decodeBody(w, r, &args, false); err != nil {
			writeJSON(w, status, map[string]string{"error": err.Error()})
			return
		}
		view, err := s.playCardInternal(args, true)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("/v1/games/next-round", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
			return
		}
		var args SessionRefArgs
		if status, err := decodeBody(w, r, &args, false); err != nil {
			writeJSON(w, status, map[string]string{"error": err.Error()})
			return
		}
		view, err := s.nextRoundInternal(args, true)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, view)
	})

	mux.HandleFunc("/v1/games/coach", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", "POST")
			writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "POST required"})
			return
		}
		var args SessionRefArgs
		if status, err := decodeBody(w, r, &args, false); err != nil {
			writeJSON(w, status, map[string]string{"error": err.Error()})
			return
		}
		adv, err := s.askCoachInternal(args, true)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, adv)
	})

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Mcp-Session-Id, MCP-Protocol-Version")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		if r.URL.Path != "/healthz" {
			ip := clientIP(r, opts.TrustProxy)
			if !limiter.allow(ip) {
				writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate limit exceeded"})
				return
			}
		}
		mux.ServeHTTP(w, r)
	})
}

func clientIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		vals := r.Header.Values("X-Forwarded-For")
		for i := len(vals) - 1; i >= 0; i-- {
			parts := strings.Split(vals[i], ",")
			for j := len(parts) - 1; j >= 0; j-- {
				if ip := strings.TrimSpace(parts[j]); ip != "" {
					return ip
				}
			}
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func whistOpenAPISpec(r *http.Request, publicURL string) map[string]any {
	serverURL := publicURL
	if serverURL == "" {
		scheme := "https"
		host := r.Host
		if r.TLS == nil && (strings.HasPrefix(host, "localhost") || strings.HasPrefix(host, "127.0.0.1") || strings.HasPrefix(host, "[::1]")) {
			scheme = "http"
		}
		serverURL = fmt.Sprintf("%s://%s", scheme, host)
	}
	return map[string]any{
		"openapi": "3.1.0",
		"info": map[string]any{
			"title":       "Whist AI Agent API",
			"version":     serverVersion,
			"description": "Play Classic 4-Player Partnership Whist against Go PIMC AI bots with stateless encrypted game tokens.",
		},
		"servers": []map[string]string{{"url": serverURL}},
		"paths": map[string]any{
			"/v1/games":            openAPIPost("newGame", "Start a new Whist match and deal Round 1.", newGameSchema(), false),
			"/v1/games/state":      openAPIPost("getState", "Get current public table state and your hand.", sessionRefSchema(), true),
			"/v1/games/play":       openAPIPost("playCard", "Play a legal card and advance bot turns.", playCardSchema(), true),
			"/v1/games/next-round": openAPIPost("nextRound", "Deal the next round in the active match.", sessionRefSchema(), true),
			"/v1/games/coach":      openAPIPost("askCoach", "Get a Go PIMC AI Coach move recommendation.", sessionRefSchema(), true),
		},
	}
}

func openAPIPost(opID, summary string, schema map[string]any, bodyRequired bool) map[string]any {
	return map[string]any{
		"post": map[string]any{
			"operationId": opID,
			"summary":     summary,
			"requestBody": map[string]any{
				"required": bodyRequired,
				"content": map[string]any{
					"application/json": map[string]any{
						"schema": schema,
					},
				},
			},
			"responses": map[string]any{
				"200": map[string]any{"description": "OK"},
			},
		},
	}
}
