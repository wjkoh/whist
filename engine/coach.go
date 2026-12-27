package engine

import "math/rand/v2"

// ComputeDecision returns the AI / Coach recommendation for player in the active state.
func ComputeDecision(state *State, player int, diff Difficulty, rng *rand.Rand) PlayDecision {
	return ChoosePlayCard(state, player, diff, rng)
}

// ComputeDecisionWithLevel returns the AI / Coach recommendation scaled by adaptive AI level (0..100).
func ComputeDecisionWithLevel(state *State, player int, diff Difficulty, aiLevel int, rng *rand.Rand) PlayDecision {
	return ChoosePlayCardWithLevel(state, player, diff, aiLevel, rng)
}
