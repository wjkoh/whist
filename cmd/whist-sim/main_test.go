package main

import (
	"testing"

	"github.com/wjkoh/whist/engine"
)

func TestResolveSeatDifficulty(t *testing.T) {
	// Benchmark without explicit -difficulty must default Team 0 to Master vs Team 1 Casual.
	cfgDefaultBench := simConfig{Difficulty: engine.DifficultyClub, DifficultySet: false, Benchmark: true}
	if d, _ := resolveSeatDifficulty(cfgDefaultBench, 0); d != engine.DifficultyMaster {
		t.Fatalf("benchmark default Team 0 = %q, want master", d)
	}
	if d, _ := resolveSeatDifficulty(cfgDefaultBench, 2); d != engine.DifficultyMaster {
		t.Fatalf("benchmark default Team 0 partner = %q, want master", d)
	}
	if d, _ := resolveSeatDifficulty(cfgDefaultBench, 1); d != engine.DifficultyCasual {
		t.Fatalf("benchmark default Team 1 = %q, want casual", d)
	}

	// Explicit -difficulty club in benchmark pits Club vs Casual.
	cfgClubBench := simConfig{Difficulty: engine.DifficultyClub, DifficultySet: true, Benchmark: true}
	if d, _ := resolveSeatDifficulty(cfgClubBench, 0); d != engine.DifficultyClub {
		t.Fatalf("benchmark explicit club Team 0 = %q, want club", d)
	}
	if d, _ := resolveSeatDifficulty(cfgClubBench, 3); d != engine.DifficultyCasual {
		t.Fatalf("benchmark explicit club Team 1 = %q, want casual", d)
	}

	// Explicit -difficulty casual in benchmark upgrades Team 0 to Master vs Casual.
	cfgCasualBench := simConfig{Difficulty: engine.DifficultyCasual, DifficultySet: true, Benchmark: true}
	if d, _ := resolveSeatDifficulty(cfgCasualBench, 0); d != engine.DifficultyMaster {
		t.Fatalf("benchmark casual override Team 0 = %q, want master", d)
	}

	// Non-benchmark passes through difficulty + ai-level.
	cfgNormal := simConfig{Difficulty: engine.DifficultyAdaptive, AILevel: 72, Benchmark: false}
	d, lvl := resolveSeatDifficulty(cfgNormal, 1)
	if d != engine.DifficultyAdaptive || lvl != 72 {
		t.Fatalf("non-benchmark got (%q, %d), want (adaptive, 72)", d, lvl)
	}
}

func TestRunSimulationInvariants(t *testing.T) {
	if _, err := runSimulation(simConfig{Games: 0}); err == nil {
		t.Fatal("expected error for Games == 0")
	}

	res, err := runSimulation(simConfig{
		Games:      8,
		Difficulty: engine.DifficultyCasual,
		Seed:       42,
		Workers:    2,
	})
	if err != nil {
		t.Fatalf("runSimulation failed: %v", err)
	}
	if res.Completed != 8 {
		t.Fatalf("Completed = %d, want 8", res.Completed)
	}
	if res.Team0Tricks+res.Team1Tricks != 8*13 {
		t.Fatalf("total tricks = %d, want %d", res.Team0Tricks+res.Team1Tricks, 8*13)
	}
	if res.Team0Pts+res.Team1Pts <= 0 {
		t.Fatalf("expected positive total trick points, got %d + %d", res.Team0Pts, res.Team1Pts)
	}
}
