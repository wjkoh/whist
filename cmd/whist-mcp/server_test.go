package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/wjkoh/whist/engine"
)

func TestParseCardNaturalPhrasing(t *testing.T) {
	cases := []struct {
		in   string
		want engine.Card
	}{
		{"♠A", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"SA", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"as", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"♥10", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"10H", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"T♠", engine.MakeCard(engine.SuitSpades, engine.Rank10)},
		{"d7", engine.MakeCard(engine.SuitDiamonds, engine.Rank7)},
		{"CK", engine.MakeCard(engine.SuitClubs, engine.RankK)},
		{"7 Clubs", engine.MakeCard(engine.SuitClubs, engine.Rank7)},
		{"10 Hearts", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"A Diamonds", engine.MakeCard(engine.SuitDiamonds, engine.RankA)},
		{"Ace of Spades", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"10 of Hearts", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"King-Hearts", engine.MakeCard(engine.SuitHearts, engine.RankK)},
		{"queen of clubs", engine.MakeCard(engine.SuitClubs, engine.RankQ)},
		{"Jack_Diamonds", engine.MakeCard(engine.SuitDiamonds, engine.RankJ)},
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

	bad := []string{"", "   ", "ZZ", "10S2", "1H", "11C", "of"}
	for _, in := range bad {
		if _, err := ParseCard(in); err == nil {
			t.Fatalf("expected error for invalid card %q", in)
		}
	}
}

func TestWhistMCPFullRoundAndZeroLeak(t *testing.T) {
	key := deriveTokenKey("test-whist-secret-key")
	srvA := NewServer(key)
	srvB := NewServer(key) // Second stateless instance sharing key

	// 1. Initialize, ping, notifications, and tools/list over RPC
	initResp := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}`))
	if initResp == nil || initResp.Error != nil {
		t.Fatalf("initialize failed: %+v", initResp)
	}
	if notif := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)); notif != nil {
		t.Fatalf("expected nil response for notification, got %+v", notif)
	}
	if notif := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","method":"ping"}`)); notif != nil {
		t.Fatalf("expected nil response for any notification without id, got %+v", notif)
	}
	if pingResp := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","id":2,"method":"ping"}`)); pingResp == nil || pingResp.Error != nil {
		t.Fatalf("ping failed: %+v", pingResp)
	}
	listResp := srvA.HandleRPC([]byte(`{"jsonrpc":"2.0","id":3,"method":"tools/list"}`))
	if listResp == nil || listResp.Error != nil {
		t.Fatalf("tools/list failed: %+v", listResp)
	}

	// 2. Start a game and verify hidden bot hands are NEVER leaked
	view, err := srvA.NewGame(NewGameArgs{Difficulty: "casual", Seed: 42, Honors: true})
	if err != nil {
		t.Fatalf("NewGame failed: %v", err)
	}
	if view.GameToken == "" || len(view.YourHand) != 13 || len(view.LegalMoves) == 0 {
		t.Fatalf("unexpected initial view: hand=%d legal=%d token=%v", len(view.YourHand), len(view.LegalMoves), view.GameToken != "")
	}

	// Verify GetState via both game_id and game_token
	stView, err := srvA.GetState(SessionRefArgs{GameID: defaultGameID})
	if err != nil || len(stView.YourHand) != 13 {
		t.Fatalf("GetState(game_id) failed: %v", err)
	}
	stTokView, err := srvB.GetState(SessionRefArgs{GameToken: view.GameToken})
	if err != nil || len(stTokView.YourHand) != 13 {
		t.Fatalf("GetState(game_token) failed: %v", err)
	}

	// NextRound must be rejected while round is still in progress
	if _, err := srvA.NextRound(SessionRefArgs{GameToken: view.GameToken}); err == nil {
		t.Fatal("expected NextRound to fail while PhasePlaying")
	}

	// Verify bot hands never appear in serialized PublicView JSON
	sess := srvA.sessions[defaultGameID]
	pubBytes, _ := json.Marshal(view)
	pubJSON := string(pubBytes)
	for p := 1; p < engine.NumPlayers; p++ {
		for _, c := range sess.State.Hands[p] {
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

	// Verify stateless token calls did NOT pollute srvB.sessions map
	if len(srvB.sessions) != 0 {
		t.Fatalf("expected stateless token play not to mutate srvB.sessions, got %d entries", len(srvB.sessions))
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

func TestTokenSecurityAndExpiry(t *testing.T) {
	now := time.Unix(1700000000, 0)
	key1 := deriveTokenKey("secret-key-one")
	key2 := deriveTokenKey("secret-key-two")
	srv := NewServer(key1)
	srv.nowFunc = func() time.Time { return now }
	srvOther := NewServer(key2)

	view, err := srv.NewGame(NewGameArgs{Difficulty: "casual", Seed: 11})
	if err != nil {
		t.Fatalf("NewGame failed: %v", err)
	}

	// Wrong key must fail
	if _, err := srvOther.GetState(SessionRefArgs{GameToken: view.GameToken}); err == nil {
		t.Fatal("expected error decoding token with wrong key")
	}

	// Tampered ciphertext must fail
	raw, _ := base64.RawURLEncoding.DecodeString(view.GameToken)
	raw[len(raw)-1] ^= 0xff
	tampered := base64.RawURLEncoding.EncodeToString(raw)
	if _, err := srv.GetState(SessionRefArgs{GameToken: tampered}); err == nil {
		t.Fatal("expected error for tampered game_token")
	}

	// Truncated / malformed encoding must fail
	if _, err := srv.GetState(SessionRefArgs{GameToken: "!!!not-base64!!!"}); err == nil {
		t.Fatal("expected error for bad base64 token")
	}
	if _, err := srv.GetState(SessionRefArgs{GameToken: base64.RawURLEncoding.EncodeToString([]byte("short"))}); err == nil {
		t.Fatal("expected error for short token")
	}

	// Expired token beyond TTL must fail
	srv.nowFunc = func() time.Time { return now.Add(defaultTokenTTL + time.Hour) }
	if _, err := srv.GetState(SessionRefArgs{GameToken: view.GameToken}); err == nil {
		t.Fatal("expected error for expired game_token")
	}
}

func TestValidationAndCoachForcedText(t *testing.T) {
	srv := NewServer(deriveTokenKey("val-test"))

	// ai_level without explicit difficulty should auto-select adaptive and preserve level
	lvl := 92
	v, err := srv.NewGame(NewGameArgs{AILevel: &lvl, SetGoal: 7, Seed: 5})
	if err != nil {
		t.Fatalf("NewGame with ai_level failed: %v", err)
	}
	if v.Difficulty != "adaptive" || v.AILevel != 92 || v.MatchGoal != 7 {
		t.Fatalf("unexpected adaptive setup: diff=%s lvl=%d goal=%d", v.Difficulty, v.AILevel, v.MatchGoal)
	}

	// Invalid difficulty, ai_level, game_goal, game_id must fail
	if _, err := srv.NewGame(NewGameArgs{Difficulty: "impossible"}); err == nil {
		t.Fatal("expected error for invalid difficulty")
	}
	badLvl := 101
	if _, err := srv.NewGame(NewGameArgs{AILevel: &badLvl}); err == nil {
		t.Fatal("expected error for ai_level > 100")
	}
	if _, err := srv.NewGame(NewGameArgs{GameGoal: 6}); err == nil {
		t.Fatal("expected error for unsupported game_goal")
	}
	if _, err := srv.NewGame(NewGameArgs{GameID: strings.Repeat("x", maxGameIDLen+1)}); err == nil {
		t.Fatal("expected error for oversized game_id")
	}

	// Play until last trick (forced 1 legal card) and verify ask_coach tool text does NOT contain "-1%"
	tv, err := srv.NewGame(NewGameArgs{Tutorial: true, Difficulty: "casual"})
	if err != nil {
		t.Fatalf("tutorial NewGame failed: %v", err)
	}
	tok := tv.GameToken
	for len(tv.LegalMoves) > 1 && tv.Phase == engine.PhasePlaying {
		tv, err = srv.PlayCard(PlayCardArgs{GameToken: tok, Card: tv.LegalMoves[0]})
		if err != nil {
			t.Fatalf("play failed: %v", err)
		}
		tok = tv.GameToken
	}
	if tv.Phase == engine.PhasePlaying && len(tv.LegalMoves) == 1 {
		argsJSON, _ := json.Marshal(SessionRefArgs{GameToken: tok})
		_, txt, err := srv.dispatchTool("ask_coach", argsJSON, true)
		if err != nil {
			t.Fatalf("ask_coach on forced move failed: %v", err)
		}
		if strings.Contains(txt, "-1%") {
			t.Fatalf("ask_coach output leaked -1%%: %s", txt)
		}
	}
}

func TestSessionCapAndRateLimiter(t *testing.T) {
	srv := NewServer(deriveTokenKey("cap-test"))
	// Flooding > maxSessions must keep len(srv.sessions) bounded at maxSessions.
	for i := 0; i < maxSessions+25; i++ {
		st := engine.NewTutorialRound()
		srv.storeSession(&Session{ID: fmt.Sprintf("s-%d", i), State: st, Difficulty: engine.DifficultyCasual}, true)
	}
	if len(srv.sessions) > maxSessions {
		t.Fatalf("sessions grew past hard cap: %d > %d", len(srv.sessions), maxSessions)
	}

	// Rate limiter spoofing & eviction
	now := time.Unix(1700000000, 0)
	lim := newIPLimiter(2)
	lim.nowFunc = func() time.Time { return now }
	if !lim.allow("1.2.3.4") || !lim.allow("1.2.3.4") || lim.allow("1.2.3.4") {
		t.Fatal("expected 2 requests allowed and 3rd rejected")
	}
	// Advance past 1 minute; old IP should be evicted cleanly on next sweep.
	now = now.Add(2 * time.Minute)
	if !lim.allow("5.6.7.8") {
		t.Fatal("expected new IP allowed after window")
	}
	if _, stillThere := lim.hits["1.2.3.4"]; stillThere {
		t.Fatal("expected expired IP 1.2.3.4 to be evicted")
	}

	// clientIP ignores X-Forwarded-For unless TrustProxy is true
	req := httptest.NewRequest(http.MethodPost, "/mcp", nil)
	req.RemoteAddr = "198.51.100.10:5555"
	req.Header.Set("X-Forwarded-For", "203.0.113.99")
	if got := clientIP(req, false); got != "198.51.100.10" {
		t.Fatalf("clientIP(trustProxy=false) = %q, want 198.51.100.10", got)
	}
	if got := clientIP(req, true); got != "203.0.113.99" {
		t.Fatalf("clientIP(trustProxy=true) = %q, want 203.0.113.99", got)
	}
}

func TestWhistHTTPAllRoutesSecurityAndConcurrency(t *testing.T) {
	srv := NewServer(deriveTokenKey("http-full-test-key"))
	ts := httptest.NewServer(srv.HTTPHandlerWithOptions(HTTPOptions{
		RateLimitPerMin: 500,
		PublicURL:       "https://mcp.example.com",
	}))
	defer ts.Close()

	// Healthz GET ok, POST 405 with Allow header
	resp, err := http.Get(ts.URL + "/healthz")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("healthz failed: %v %v", err, resp)
	}
	resp.Body.Close()

	resp, err = http.Post(ts.URL+"/healthz", "application/json", nil)
	if err != nil || resp.StatusCode != 405 || resp.Header.Get("Allow") == "" {
		t.Fatalf("POST /healthz expected 405 with Allow, got %d %q", resp.StatusCode, resp.Header.Get("Allow"))
	}
	resp.Body.Close()

	// OpenAPI uses PublicURL and includes real request schemas
	resp, err = http.Get(ts.URL + "/openapi.json")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("openapi failed: %v", err)
	}
	var spec map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&spec); err != nil || spec["openapi"] != "3.1.0" {
		t.Fatalf("invalid openapi spec: %v", err)
	}
	resp.Body.Close()
	servers := spec["servers"].([]any)
	if servers[0].(map[string]any)["url"] != "https://mcp.example.com" {
		t.Fatalf("expected PublicURL in openapi servers, got %+v", servers)
	}

	// OPTIONS preflight
	optReq, _ := http.NewRequest(http.MethodOptions, ts.URL+"/v1/games", nil)
	resp, err = http.DefaultClient.Do(optReq)
	if err != nil || resp.StatusCode != http.StatusNoContent {
		t.Fatalf("OPTIONS expected 204, got %v", resp)
	}
	resp.Body.Close()

	// Malformed JSON on POST /v1/games must return 400 (not silently ignore)
	resp, err = http.Post(ts.URL+"/v1/games", "application/json", strings.NewReader("{bad json"))
	if err != nil || resp.StatusCode != 400 {
		t.Fatalf("malformed JSON expected 400, got %d", resp.StatusCode)
	}
	resp.Body.Close()

	// Oversized body (> 64KB) must return 413
	bigBody := `{"game_id":"` + strings.Repeat("a", maxHTTPBodyBytes+1024) + `"}`
	resp, err = http.Post(ts.URL+"/v1/games", "application/json", strings.NewReader(bigBody))
	if err != nil || resp.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized body expected 413, got %d", resp.StatusCode)
	}
	resp.Body.Close()

	// GET on POST-only route must return 405 with Allow: POST
	resp, err = http.Get(ts.URL + "/v1/games/play")
	if err != nil || resp.StatusCode != 405 || resp.Header.Get("Allow") != "POST" {
		t.Fatalf("GET /v1/games/play expected 405 Allow: POST, got %d %q", resp.StatusCode, resp.Header.Get("Allow"))
	}
	resp.Body.Close()

	// Multi-tenant anonymous HTTP games must NOT clobber each other or populate srv.sessions
	resp1, _ := http.Post(ts.URL+"/v1/games", "application/json", strings.NewReader(`{"difficulty":"casual","seed":1}`))
	var g1 PublicView
	_ = json.NewDecoder(resp1.Body).Decode(&g1)
	resp1.Body.Close()

	resp2, _ := http.Post(ts.URL+"/v1/games", "application/json", strings.NewReader(`{"difficulty":"casual","seed":2}`))
	var g2 PublicView
	_ = json.NewDecoder(resp2.Body).Decode(&g2)
	resp2.Body.Close()

	if g1.GameID == g2.GameID || g1.GameID == defaultGameID {
		t.Fatalf("expected isolated random HTTP game IDs, got %q and %q", g1.GameID, g2.GameID)
	}
	if len(srv.sessions) != 0 {
		t.Fatalf("anonymous HTTP new_game should be stateless, got %d sessions", len(srv.sessions))
	}

	// Exercise /v1/games/state, /v1/games/coach, /v1/games/play, /v1/games/next-round concurrently under -race
	var wg sync.WaitGroup
	for _, view := range []PublicView{g1, g2} {
		v := view
		wg.Add(1)
		go func() {
			defer wg.Done()
			// State
			r, err := http.Post(ts.URL+"/v1/games/state", "application/json",
				strings.NewReader(fmt.Sprintf(`{"game_token":%q}`, v.GameToken)))
			if err != nil || r.StatusCode != 200 {
				t.Errorf("/v1/games/state failed: %v %v", err, r)
				return
			}
			r.Body.Close()
			// Coach
			r, err = http.Post(ts.URL+"/v1/games/coach", "application/json",
				strings.NewReader(fmt.Sprintf(`{"game_token":%q}`, v.GameToken)))
			if err != nil || r.StatusCode != 200 {
				t.Errorf("/v1/games/coach failed: %v %v", err, r)
				return
			}
			r.Body.Close()
			// Play 1 card
			r, err = http.Post(ts.URL+"/v1/games/play", "application/json",
				strings.NewReader(fmt.Sprintf(`{"game_token":%q,"card":%q}`, v.GameToken, v.LegalMoves[0])))
			if err != nil || r.StatusCode != 200 {
				t.Errorf("/v1/games/play failed: %v %v", err, r)
				return
			}
			r.Body.Close()
		}()
	}
	wg.Wait()

	// Streamable HTTP POST /mcp tools/call new_game + notification (202 Accepted)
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

	resp, err = http.Post(ts.URL+"/mcp", "application/json", strings.NewReader(`{"jsonrpc":"2.0","method":"notifications/initialized"}`))
	if err != nil || resp.StatusCode != http.StatusAccepted {
		t.Fatalf("MCP notification expected 202, got %v", resp)
	}
	resp.Body.Close()
}

func TestRunStdioJSONRPCLoop(t *testing.T) {
	srv := NewServer(deriveTokenKey("stdio-test"))
	input := strings.Join([]string{
		"",
		`{"jsonrpc":"2.0","id":1,"method":"initialize"}`,
		`{"jsonrpc":"2.0","method":"notifications/initialized"}`,
		`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"new_game","arguments":{"difficulty":"casual","seed":3}}}`,
		`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_state","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"ask_coach","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"unknown_tool","arguments":{}}}`,
		`{"jsonrpc":"2.0","id":6,"method":"unknown/method"}`,
		`{invalid-json`,
	}, "\n") + "\n"

	var out bytes.Buffer
	if err := runStdio(srv, strings.NewReader(input), &out); err != nil {
		t.Fatalf("runStdio failed: %v", err)
	}
	lines := strings.Split(strings.TrimSpace(out.String()), "\n")
	if len(lines) != 7 {
		t.Fatalf("expected 7 JSON-RPC responses (skipping empty line + notification), got %d:\n%s", len(lines), out.String())
	}
	// Verify parse error code -32700 on last line and method-not-found -32601 on second-to-last
	var last, prev rpcResponse
	_ = json.Unmarshal([]byte(lines[len(lines)-1]), &last)
	_ = json.Unmarshal([]byte(lines[len(lines)-2]), &prev)
	if last.Error == nil || last.Error.Code != -32700 {
		t.Fatalf("expected -32700 parse error, got %+v", last)
	}
	if prev.Error == nil || prev.Error.Code != -32601 {
		t.Fatalf("expected -32601 method not found, got %+v", prev)
	}
}

func TestHTTPStatelessNoCrossTenantSessionHijack(t *testing.T) {
	srv := NewServer(deriveTokenKey("http-isolation-secret"))
	ts := httptest.NewServer(srv.HTTPHandlerWithOptions(HTTPOptions{}))
	defer ts.Close()

	// Even when an HTTP caller passes explicit game_id="default" or "alice", HTTP mode must stay
	// strictly stateless and NEVER persist into srv.sessions or allow game_id-only lookups.
	for _, body := range []string{
		`{"game_id":"default","difficulty":"casual","seed":11}`,
		`{"game_id":"alice","difficulty":"casual","seed":12}`,
	} {
		resp, err := http.Post(ts.URL+"/v1/games", "application/json", strings.NewReader(body))
		if err != nil || resp.StatusCode != 200 {
			t.Fatalf("POST /v1/games failed: %v %v", err, resp)
		}
		resp.Body.Close()
	}
	if len(srv.sessions) != 0 {
		t.Fatalf("HTTP mode must never populate in-memory sessions, got %d", len(srv.sessions))
	}

	// Pre-populate an in-memory session (e.g. if mixed with stdio) and verify HTTP routes still reject game_id-only access
	if _, err := srv.NewGame(NewGameArgs{GameID: "default", Difficulty: "casual", Seed: 13}); err != nil {
		t.Fatalf("in-memory NewGame failed: %v", err)
	}
	for _, tc := range []struct {
		path string
		body string
	}{
		{"/v1/games/state", `{"game_id":"default"}`},
		{"/v1/games/state", `{}`},
		{"/v1/games/coach", `{"game_id":"default"}`},
		{"/v1/games/play", `{"game_id":"default","card":"♠A"}`},
		{"/v1/games/next-round", `{"game_id":"default"}`},
	} {
		resp, err := http.Post(ts.URL+tc.path, "application/json", strings.NewReader(tc.body))
		if err != nil {
			t.Fatalf("POST %s error: %v", tc.path, err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("POST %s with %s expected 400 (game_token required over HTTP), got %d", tc.path, tc.body, resp.StatusCode)
		}
	}

	// HTTP /mcp tools/call get_state without game_token must also fail (isError: true)
	mcpBody := `{"jsonrpc":"2.0","id":20,"method":"tools/call","params":{"name":"get_state","arguments":{"game_id":"default"}}}`
	resp, err := http.Post(ts.URL+"/mcp", "application/json", strings.NewReader(mcpBody))
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("POST /mcp failed: %v %v", err, resp)
	}
	var rpc rpcResponse
	if err := json.NewDecoder(resp.Body).Decode(&rpc); err != nil {
		t.Fatalf("decode MCP response: %v", err)
	}
	resp.Body.Close()
	resMap, _ := rpc.Result.(map[string]any)
	if isErr, _ := resMap["isError"].(bool); !isErr {
		t.Fatalf("HTTP /mcp get_state without game_token must return isError=true, got %+v", rpc.Result)
	}
}

func TestMultiHeaderXForwardedForRateLimit(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/v1/games", nil)
	req.RemoteAddr = "10.0.0.1:4321"
	req.Header.Add("X-Forwarded-For", "198.51.100.99") // attacker-forged first header
	req.Header.Add("X-Forwarded-For", "203.0.113.42")  // proxy-appended second header

	got := clientIP(req, true)
	if got != "203.0.113.42" {
		t.Fatalf("multi-header X-Forwarded-For must extract rightmost proxy IP 203.0.113.42, got %q", got)
	}
}

func TestParseCardEmojiVariationSelectors(t *testing.T) {
	cases := []struct {
		in   string
		want engine.Card
	}{
		{"♠\uFE0FA", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"A♠\uFE0F", engine.MakeCard(engine.SuitSpades, engine.RankA)},
		{"♥\uFE0F10", engine.MakeCard(engine.SuitHearts, engine.Rank10)},
		{"♦\uFE0FK", engine.MakeCard(engine.SuitDiamonds, engine.RankK)},
		{"♣\uFE0E2", engine.MakeCard(engine.SuitClubs, engine.Rank2)},
	}
	for _, tc := range cases {
		got, err := ParseCard(tc.in)
		if err != nil || got != tc.want {
			t.Fatalf("ParseCard(%q) = (%v, %v), want (%v, nil)", tc.in, got, err, tc.want)
		}
	}
}

func TestValidateSessionStateStrictBounds(t *testing.T) {
	base := engine.NewRound(3, 1, engine.MatchScore{GameGoal: 5}, newRequestRNG(42), nil)

	// 1. Out-of-range player in CurrentTrick
	s1 := base.Clone()
	s1.CurrentTrick = []engine.TrickPlay{{Player: 9, Card: 0}}
	s1.TrickLeadSuit = engine.SuitSpades
	if err := validateSessionState(s1); err == nil {
		t.Fatal("expected error for out-of-range CurrentTrick player")
	}

	// 2. Invalid TrickLeadSuit when CurrentTrick is non-empty
	s2 := base.Clone()
	s2.CurrentTrick = []engine.TrickPlay{{Player: 0, Card: 0}}
	s2.TrickLeadSuit = -1
	if err := validateSessionState(s2); err == nil {
		t.Fatal("expected error for invalid TrickLeadSuit with non-empty CurrentTrick")
	}

	// 3. PhaseRoundEnd without Result
	s3 := base.Clone()
	s3.Phase = engine.PhaseRoundEnd
	s3.CurrentPlayer = -1
	s3.Result = nil
	if err := validateSessionState(s3); err == nil {
		t.Fatal("expected error for PhaseRoundEnd with nil Result")
	}
}

func TestDecodeTokenRejectsMissingUpdatedAtWithTTL(t *testing.T) {
	srv := NewServer(deriveTokenKey("ttl-zero-test"))
	srv.tokenTTL = time.Hour

	st := engine.NewRound(3, 1, engine.MatchScore{GameGoal: 5}, newRequestRNG(1), nil)
	sess := &Session{ID: "g-1", State: st, Difficulty: engine.DifficultyCasual, UpdatedAt: -1}
	raw, err := json.Marshal(sess)
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	nonce := make([]byte, srv.aead.NonceSize())
	sealed := srv.aead.Seal(nonce, nonce, raw, tokenAAD)
	tok := base64.RawURLEncoding.EncodeToString(sealed)

	if _, err := srv.decodeToken(tok); err == nil {
		t.Fatal("decodeToken must reject UpdatedAt <= 0 when tokenTTL > 0")
	}
}

func TestOpenAPIRequestBodyRequiredAndTutorialOptions(t *testing.T) {
	srv := NewServer(deriveTokenKey("openapi-test"))
	ts := httptest.NewServer(srv.HTTPHandlerWithOptions(HTTPOptions{PublicURL: "https://mcp.example.com"}))
	defer ts.Close()

	resp, err := http.Get(ts.URL + "/openapi.json")
	if err != nil || resp.StatusCode != 200 {
		t.Fatalf("GET /openapi.json failed: %v", err)
	}
	var spec map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&spec); err != nil {
		t.Fatalf("decode openapi: %v", err)
	}
	resp.Body.Close()

	paths := spec["paths"].(map[string]any)
	for _, p := range []string{"/v1/games/state", "/v1/games/play", "/v1/games/next-round", "/v1/games/coach"} {
		post := paths[p].(map[string]any)["post"].(map[string]any)
		rb := post["requestBody"].(map[string]any)
		if req, _ := rb["required"].(bool); !req {
			t.Fatalf("OpenAPI %s requestBody.required expected true, got %v", p, rb["required"])
		}
	}

	// Tutorial: true must honor caller's GameGoal and Honors
	v, err := srv.NewGame(NewGameArgs{Tutorial: true, GameGoal: 10, Honors: true, Difficulty: "casual"})
	if err != nil {
		t.Fatalf("Tutorial NewGame failed: %v", err)
	}
	sess, err := srv.decodeToken(v.GameToken)
	if err != nil {
		t.Fatalf("decodeToken failed: %v", err)
	}
	if sess.State.Match.GameGoal != 10 || !sess.State.Match.HonorsEnabled {
		t.Fatalf("Tutorial NewGame ignored GameGoal/Honors: got goal=%d honors=%v", sess.State.Match.GameGoal, sess.State.Match.HonorsEnabled)
	}
}
