package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/wjkoh/whist/engine"
)

func TestParseCard(t *testing.T) {
	cases := []struct {
		in   string
		want engine.Card
	}{
		{"♠A", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"SA", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"as", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"♥10", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"10H", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"d7", engine.MakeCard(engine.SuitDiamonds, engine.Rank7)},
		{"CK", engine.MakeCard(engine.SuitClubs, engine.RankK)},
	}
	for _, tc := range cases {
		got, err := ParseCard(tc.in)
		if err != nil {
			t.Fatalf("ParseCard(%q) unexpected error: %v", tc.in, err)
		}
		if got != tc.want {
			t.Fatalf("ParseCard(%q) = %v, want %v", tc.in, got, tc.want)
		}
	}
	if _, err := ParseCard("ZZ"); err == nil {
		t.Fatal("expected error for invalid card ZZ")
	}
}

func TestWhistMCPFullRoundAndZeroLeak(t *testing.T) {
	key := deriveTokenKey("test-whist-secret-key")
	srvA := NewServer(key)
	srvB := NewServer(key) // Second stateless instance sharing key

	// 1. Initialize & list tools over RPC
	initResp := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}`))
	if initResp == nil || initResp.Error != nil {
		t.Fatalf("initialize failed: %+v", initResp)
	}
	if notif := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)); notif != nil {
		t.Fatalf("expected nil response for notification, got %+v", notif)
	}
	listResp := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`))
	if listResp == nil || listResp.Error != nil {
		t.Fatalf("tools/list failed: %+v", listResp)
	}

	// 2. Start a game and verify hidden bot hands are NEVER leaked
	view, err := srvA.NewGame(NewGameArgs{Difficulty: "casual", Seed: 42})
	if err != nil {
		t.Fatalf("NewGame failed: %v", err)
	}
	if view.GameToken == "" || len(view.YourHand) != 13 || len(view.LegalMoves) == 0 {
		t.Fatalf("unexpected initial view: hand=%d legal=%d token=%v", len(view.YourHand), len(view.LegalMoves), view.GameToken != "")
	}

	// Verify bot hands never appear in serialized PublicView JSON
	sess := srvA.sessions[defaultGameID]
	pubBytes, _ := json.Marshal(view)
	pubJSON := string(pubBytes)
	for p := 1; p < engine.NumPlayers; p++ {
		for _, c := range sess.State.Hands[p] {
			// Skip TurnUpCard (publicly visible on Trick 1) and cards already played on currentTrick
			if sess.State.TurnUpVisible && c == sess.State.TurnUpCard {
				continue
			}
			played := false
			for _, pl := range sess.State.CurrentTrick {
				if pl.Card == c {
					played = true
					break
				}
			}
			if played {
				continue
			}
			if strings.Contains(pubJSON, `"`+c.String()+`"`) {
				t.Fatalf("private bot card %s (seat %d) leaked in PublicView JSON", c.String(), p)
			}
		}
	}

	// 3. Play all 13 tricks alternating across srvA and stateless srvB via game_token
	token := view.GameToken
	for trick := 0; trick < 13 && view.Phase == engine.PhasePlaying; trick++ {
		targetSrv := srvA
		if trick%2 == 1 {
			targetSrv = srvB
		}
		if trick == 0 {
			adv, err := targetSrv.AskCoach(SessionRefArgs{GameToken: token})
			if err != nil || adv.RecommendedCard == "" {
				t.Fatalf("AskCoach failed: %v %+v", err, adv)
			}
		}
		cardToPlay := view.LegalMoves[0]
		view, err = targetSrv.PlayCard(PlayCardArgs{GameToken: token, Card: cardToPlay})
		if err != nil {
			t.Fatalf("PlayCard(%s) trick %d failed: %v", cardToPlay, trick+1, err)
		}
		token = view.GameToken
	}
	if view.Phase != engine.PhaseRoundEnd || view.RoundResult == nil {
		t.Fatalf("expected round_end after 13 tricks, got phase=%s", view.Phase)
	}
	if view.TricksUs+view.TricksThem != 13 {
		t.Fatalf("tricks sum mismatch: %d + %d != 13", view.TricksUs, view.TricksThem)
	}

	// 4. Deal Round 2 via stateless token on srvB
	r2, err := srvB.NextRound(SessionRefArgs{GameToken: token})
	if err != nil {
		t.Fatalf("NextRound failed: %v", err)
	}
	if r2.RoundNumber != 2 {
		t.Fatalf("expected round 2, got %d", r2.RoundNumber)
	}
}

func TestWhistHTTPAndOpenAPI(t *testing.T) {
	srv := NewServer(deriveTokenKey("http-test-key"))
	ts := httptest.NewServer(srv.HTTPHandler(100))
	defer ts.Close()

	// Healthz
	resp, err := http.Get(ts.URL + "/healthz")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("healthz failed: %v status=%v", err, resp)
	}
	resp.Body.Close()

	// OpenAPI
	resp, err = http.Get(ts.URL + "/openapi.json")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("openapi failed: %v", err)
	}
	var spec map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&spec); err != nil || spec["openapi"] != "3.1.0" {
		t.Fatalf("invalid openapi spec: %v %+v", err, spec)
	}
	resp.Body.Close()

	// Streamable HTTP POST /mcp tools/call new_game
	body := `{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"new_game","arguments":{"difficulty":"casual","seed":7}}}`
	resp, err = http.Post(ts.URL+"/mcp", "application/json", bytes.NewBufferString(body))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("POST /mcp failed: %v", err)
	}
	var rpc rpcResponse
	if err := json.NewDecoder(resp.Body).Decode(&rpc); err != nil || rpc.Error != nil {
		t.Fatalf("MCP response decode error: %v %+v", err, rpc)
	}
	resp.Body.Close()
}
