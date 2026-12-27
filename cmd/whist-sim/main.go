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

var version = "0.1.0"

func main() {
	showVer := flag.Bool("version", false, "print version and exit")
	games := flag.Int("games", 200, "number of 13-trick Whist hands to simulate")
	diffFlag := flag.String("difficulty", "club", "bot difficulty: adaptive, casual, club, master")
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

	diff := engine.Difficulty(*diffFlag)
	switch diff {
	case engine.DifficultyAdaptive, engine.DifficultyCasual, engine.DifficultyClub, engine.DifficultyMaster:
	default:
		fmt.Fprintf(os.Stderr, "error: invalid -difficulty %q (use adaptive, casual, club, or master)\n", *diffFlag)
		os.Exit(2)
	}
	workers := runtime.NumCPU()
	if workers > *games {
		workers = *games
	}
	if workers < 1 {
		workers = 1
	}

	t0 := time.Now()
	var completed, team0Wins, team0Tricks, team1Tricks, team0Pts, team1Pts atomic.Int64

	jobs := make(chan int, *games)
	for i := 0; i < *games; i++ {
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
				rng := rand.New(rand.NewPCG(*seed+uint64(idx)*1315423911, uint64(idx)+1))
				st := engine.NewRound(idx%engine.NumPlayers, 1, engine.MatchScore{GameGoal: 5}, rng, nil)
				for st.Phase == engine.PhasePlaying {
					p := st.CurrentPlayer
					d := diff
					if *benchmark {
						if engine.TeamOf(p) == 0 {
							if diff == engine.DifficultyCasual {
								d = engine.DifficultyMaster
							} else {
								d = diff
							}
						} else {
							d = engine.DifficultyCasual
						}
					}
					dec := engine.ChoosePlayCard(st, p, d, rng)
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
		fmt.Fprintf(os.Stderr, "simulation error: %v\n", firstErr)
		os.Exit(1)
	}

	n := completed.Load()
	elapsed := time.Since(t0)
	fmt.Printf("whist-sim v%s | %d hands in %s (%.1f hands/sec, %d CPU workers)\n",
		version, n, elapsed.Round(time.Millisecond), float64(n)/elapsed.Seconds(), workers)
	fmt.Printf("  Team 0 (S/N) Win Rate: %.1f%% (%d/%d)\n", float64(team0Wins.Load())*100/float64(n), team0Wins.Load(), n)
	fmt.Printf("  Avg Tricks (S/N vs W/E): %.2f vs %.2f\n", float64(team0Tricks.Load())/float64(n), float64(team1Tricks.Load())/float64(n))
	fmt.Printf("  Total Trick Pts (S/N vs W/E): %d vs %d\n", team0Pts.Load(), team1Pts.Load())
}
