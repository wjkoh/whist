package engine

import "math/rand/v2"

// ComputeDecision returns the AI / Coach recommendation for player in the active state.
func ComputeDecision(state *State, player int, diff Difficulty, rng *rand.Rand) PlayDecision {
	return ChoosePlayCard(state, player, diff, rng)
}
