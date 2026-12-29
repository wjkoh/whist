package main

import (
	"flag"
	"fmt"
	"math/rand/v2"
	"os"
	"runtime"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wjkoh/whist/engine"
)

var version = "1.0.0"

type simConfig struct {
	Games         int
	Difficulty    engine.Difficulty
	DifficultySet bool
	AILevel       int
	Benchmark     bool
	Seed          uint64
	Workers       int
}

type simSummary struct {
	Completed   int64
	Team0Wins   int64
	Team0Tricks int64
	Team1Tricks int64
	Team0Pts    int64
	Team1Pts    int64
	Workers     int
	Elapsed     time.Duration
}

func resolveSeatDifficulty(cfg simConfig, seat int) (engine.Difficulty, int) {
	if !cfg.Benchmark {
		return cfg.Difficulty, cfg.AILevel
	}
	if engine.TeamOf(seat) == 0 {
		if !cfg.DifficultySet || cfg.Difficulty == engine.DifficultyCasual {
			return engine.DifficultyMaster, -1
		}
		return cfg.Difficulty, cfg.AILevel
	}
	return engine.DifficultyCasual, -1
}

func runSimulation(cfg simConfig) (simSummary, error) {
	if cfg.Games <= 0 {
		return simSummary{}, fmt.Errorf("games must be > 0")
	}
	workers := cfg.Workers
	if workers <= 0 {
		workers = runtime.NumCPU()
	}
	if workers > cfg.Games {
		workers = cfg.Games
	}
	if workers < 1 {
		workers = 1
	}

	t0 := time.Now()
	var completed, team0Wins, team0Tricks, team1Tricks, team0Pts, team1Pts atomic.Int64

	jobs := make(chan int, cfg.Games)
	for i := 0; i < cfg.Games; i++ {
		jobs <- i
	}
	close(jobs)

	var wg sync.WaitGroup
	var errMu sync.Mutex
	var firstErr error

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobs {
				rng := rand.New(rand.NewPCG(cfg.Seed+uint64(idx)*1315423911, uint64(idx)+1))
				st := engine.NewRound(idx%engine.NumPlayers, 1, engine.MatchScore{GameGoal: 5}, rng, nil)
				for st.Phase == engine.PhasePlaying {
					p := st.CurrentPlayer
					d, lvl := resolveSeatDifficulty(cfg, p)
					dec := engine.ChoosePlayCardWithLevel(st, p, d, lvl, rng)
					next, err := engine.ApplyPlay(st, p, dec.Card)
					if err != nil {
						errMu.Lock()
						if firstErr == nil {
							firstErr = err
						}
						errMu.Unlock()
						return
					}
					st = next
				}
				completed.Add(1)
				team0Tricks.Add(int64(st.Result.TeamTricks[0]))
				team1Tricks.Add(int64(st.Result.TeamTricks[1]))
				team0Pts.Add(int64(st.Result.TrickPoints[0]))
				team1Pts.Add(int64(st.Result.TrickPoints[1]))
				if st.Result.WinningTeam == 0 {
					team0Wins.Add(1)
				}
			}
		}()
	}
	wg.Wait()

	if firstErr != nil {
		return simSummary{}, firstErr
	}
	return simSummary{
		Completed:   completed.Load(),
		Team0Wins:   team0Wins.Load(),
		Team0Tricks: team0Tricks.Load(),
		Team1Tricks: team1Tricks.Load(),
		Team0Pts:    team0Pts.Load(),
		Team1Pts:    team1Pts.Load(),
		Workers:     workers,
		Elapsed:     time.Since(t0),
	}, nil
}

func main() {
	showVer := flag.Bool("version", false, "print version and exit")
	games := flag.Int("games", 200, "number of 13-trick Whist hands to simulate")
	diffFlag := flag.String("difficulty", "club", "bot difficulty: adaptive, casual, club, master")
	aiLevel := flag.Int("ai-level", -1, "adaptive AI level (0-100, used with -difficulty adaptive)")
	benchmark := flag.Bool("benchmark", false, "pit Team 0 (-difficulty, default master) vs Team 1 (Casual)")
	seed := flag.Uint64("seed", 42, "base PRNG seed")
	flag.Parse()

	if *showVer {
		fmt.Printf("whist-sim %s\n", version)
		return
	}
	if *games <= 0 {
		fmt.Fprintln(os.Stderr, "error: -games must be > 0")
		os.Exit(2)
	}

	diffSet := false
	flag.Visit(func(f *flag.Flag) {
		if f.Name == "difficulty" {
			diffSet = true
		}
	})

	diff := engine.Difficulty(*diffFlag)
	switch diff {
	case engine.DifficultyAdaptive, engine.DifficultyCasual, engine.DifficultyClub, engine.DifficultyMaster:
	default:
		fmt.Fprintf(os.Stderr, "error: invalid -difficulty %q (use adaptive, casual, club, or master)\n", *diffFlag)
		os.Exit(2)
	}

	res, err := runSimulation(simConfig{
		Games:         *games,
		Difficulty:    diff,
		DifficultySet: diffSet,
		AILevel:       *aiLevel,
		Benchmark:     *benchmark,
		Seed:          *seed,
	})
	if err != nil {
		fmt.Fprintf(os.Stderr, "simulation error: %v\n", err)
		os.Exit(1)
	}

	n := res.Completed
	secs := res.Elapsed.Seconds()
	if secs <= 0 {
		secs = 1e-6
	}
	fmt.Printf("whist-sim v%s | %d hands in %s (%.1f hands/sec, %d CPU workers)\n",
		version, n, res.Elapsed.Round(time.Millisecond), float64(n)/secs, res.Workers)
	fmt.Printf("  Team 0 (S/N) Win Rate: %.1f%% (%d/%d)\n", float64(res.Team0Wins)*100/float64(n), res.Team0Wins, n)
	fmt.Printf("  Avg Tricks (S/N vs W/E): %.2f vs %.2f\n", float64(res.Team0Tricks)/float64(n), float64(res.Team1Tricks)/float64(n))
	fmt.Printf("  Total Trick Pts (S/N vs W/E): %d vs %d\n", res.Team0Pts, res.Team1Pts)
}
