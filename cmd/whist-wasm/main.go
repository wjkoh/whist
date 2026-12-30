//go:build js && wasm

package main

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"syscall/js"

	"github.com/wjkoh/whist/engine"
)

type apiRequest struct {
	Op         string            `json:"op"`
	State      *engine.State     `json:"state,omitempty"`
	Dealer     int               `json:"dealer,omitempty"`
	RoundNum   int               `json:"roundNumber,omitempty"`
	Match      engine.MatchScore `json:"match,omitempty"`
	Seed       uint64            `json:"seed,omitempty"`
	Player     int               `json:"player,omitempty"`
	Difficulty engine.Difficulty `json:"difficulty,omitempty"`
	AILevel    *int              `json:"aiLevel,omitempty"`
	Card       *engine.Card      `json:"card,omitempty"`
}

type apiResponse struct {
	OK       bool                  `json:"ok"`
	Error    string                `json:"error,omitempty"`
	State    *engine.State         `json:"state,omitempty"`
	Decision *engine.PlayDecision  `json:"decision,omitempty"`
	Legal    *engine.LegalAnalysis `json:"legal,omitempty"`
}

var globalRNG = rand.New(rand.NewPCG(rand.Uint64(), rand.Uint64()))

func handleCall(_ js.Value, args []js.Value) (out any) {
	defer func() {
		if r := recover(); r != nil {
			out = encodeResp(apiResponse{OK: false, Error: fmt.Sprintf("engine panic: %v", r)})
		}
	}()
	if len(args) < 1 {
		return encodeResp(apiResponse{OK: false, Error: "missing JSON request argument"})
	}
	var req apiRequest
	if err := json.Unmarshal([]byte(args[0].String()), &req); err != nil {
		return encodeResp(apiResponse{OK: false, Error: err.Error()})
	}

	rng := globalRNG
	if req.Seed != 0 {
		rng = rand.New(rand.NewPCG(req.Seed, req.Seed^0x9e3779b97f4a7c15))
	}

	switch req.Op {
	case "newRound":
		st := engine.NewRound(req.Dealer, req.RoundNum, req.Match, rng, nil)
		return encodeStateResp(st)

	case "applyPlay":
		if req.State == nil {
			return encodeResp(apiResponse{OK: false, Error: "state required"})
		}
		if err := validateState(req.State); err != nil {
			return encodeResp(apiResponse{OK: false, Error: err.Error()})
		}
		if req.Player < 0 || req.Player >= engine.NumPlayers {
			return encodeResp(apiResponse{OK: false, Error: "invalid player"})
		}
		if req.Card == nil {
			return encodeResp(apiResponse{OK: false, Error: "card required"})
		}
		st, err := engine.ApplyPlay(req.State, req.Player, *req.Card)
		if err != nil {
			return encodeResp(apiResponse{OK: false, Error: err.Error()})
		}
		return encodeStateResp(st)

	case "analyzeHuman":
		if req.State == nil {
			return encodeResp(apiResponse{OK: false, Error: "state required"})
		}
		if err := validateState(req.State); err != nil {
			return encodeResp(apiResponse{OK: false, Error: err.Error()})
		}
		return encodeStateResp(req.State)

	case "computeDecision":
		if req.State == nil {
			return encodeResp(apiResponse{OK: false, Error: "state required"})
		}
		if err := validateState(req.State); err != nil {
			return encodeResp(apiResponse{OK: false, Error: err.Error()})
		}
		if req.Player < 0 || req.Player >= engine.NumPlayers {
			return encodeResp(apiResponse{OK: false, Error: "invalid player"})
		}
		if req.State.Phase != engine.PhasePlaying || req.Player != req.State.CurrentPlayer {
			return encodeResp(apiResponse{OK: false, Error: "not player's active turn"})
		}
		diff := req.Difficulty
		if diff == "" {
			diff = engine.DifficultyMaster
		}
		lvl := -1
		if req.AILevel != nil {
			lvl = *req.AILevel
		}
		dec := engine.ComputeDecisionWithLevel(req.State, req.Player, diff, lvl, rng)
		return encodeResp(apiResponse{OK: true, Decision: &dec})

	default:
		return encodeResp(apiResponse{OK: false, Error: "unknown op: " + req.Op})
	}
}

func validateState(st *engine.State) error {
	if st.Dealer < 0 || st.Dealer >= engine.NumPlayers {
		return fmt.Errorf("invalid dealer seat: %d", st.Dealer)
	}
	if st.Phase != engine.PhasePlaying && st.Phase != engine.PhaseRoundEnd {
		return fmt.Errorf("invalid phase: %q", st.Phase)
	}
	if st.Phase == engine.PhasePlaying && (st.CurrentPlayer < 0 || st.CurrentPlayer >= engine.NumPlayers) {
		return fmt.Errorf("invalid current player: %d", st.CurrentPlayer)
	}
	if st.Phase == engine.PhaseRoundEnd {
		if st.CurrentPlayer != -1 && (st.CurrentPlayer < 0 || st.CurrentPlayer >= engine.NumPlayers) {
			return fmt.Errorf("invalid current player: %d", st.CurrentPlayer)
		}
		if st.Result == nil {
			return fmt.Errorf("missing round result for round_end phase")
		}
	}
	if st.TrickNumber < 1 || st.TrickNumber > engine.HandSize {
		return fmt.Errorf("invalid trick number: %d", st.TrickNumber)
	}
	if st.TrumpSuit < engine.SuitSpades || st.TrumpSuit > engine.SuitClubs {
		return fmt.Errorf("invalid trump suit: %d", st.TrumpSuit)
	}
	maxTrickLen := engine.NumPlayers - 1
	if st.Phase == engine.PhaseRoundEnd {
		maxTrickLen = engine.NumPlayers
	}
	if len(st.CurrentTrick) > maxTrickLen {
		return fmt.Errorf("invalid current trick length: %d", len(st.CurrentTrick))
	}
	if len(st.CurrentTrick) > 0 && (st.TrickLeadSuit < engine.SuitSpades || st.TrickLeadSuit > engine.SuitClubs) {
		return fmt.Errorf("invalid trick lead suit: %d", st.TrickLeadSuit)
	}
	for _, pl := range st.CurrentTrick {
		if pl.Player < 0 || pl.Player >= engine.NumPlayers || pl.Card < 0 || int(pl.Card) >= engine.DeckSize {
			return fmt.Errorf("invalid current trick play: player=%d card=%d", pl.Player, pl.Card)
		}
	}
	for p := 0; p < engine.NumPlayers; p++ {
		for _, c := range st.Hands[p] {
			if c < 0 || int(c) >= engine.DeckSize {
				return fmt.Errorf("invalid card %d in seat %d hand", c, p)
			}
		}
	}
	return nil
}

func encodeStateResp(st *engine.State) string {
	leg := engine.AnalyzeHandLegality(st, 0)
	return encodeResp(apiResponse{
		OK:    true,
		State: st,
		Legal: &leg,
	})
}

func encodeResp(resp apiResponse) string {
	b, err := json.Marshal(resp)
	if err != nil {
		return `{"ok":false,"error":"marshal error"}`
	}
	return string(b)
}

func main() {
	js.Global().Set("whistCall", js.FuncOf(handleCall))
	js.Global().Set("whistReady", js.ValueOf(true))
	select {}
}
