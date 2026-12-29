---
name: whist
description: Play Classic 4-Player Partnership Whist in chat using the official Go PIMC engine via the whist-mcp MCP server.
---

# Whist Agent Skill

Play Classic 4-Player Partnership Whist with the user (or autonomously against Go PIMC AI bots) using the `whist-mcp` MCP server.

## Prerequisites

Install `whist-mcp` and register it as an MCP server:

```bash
go install github.com/wjkoh/whist/cmd/whist-mcp@latest
```

```json
{
  "mcpServers": {
    "whist": {
      "command": "whist-mcp"
    }
  }
}
```

## How to Play a Session

1. Call `new_game` (default `difficulty: "club"`, `game_goal: 5`). Pass `tutorial: true` if the user is new to Whist.
2. Show the user the returned `board_text` cleanly, highlighting the trump suit, cards on the table, current score, their sorted hand, and `legal_moves`.
3. Wait for the user to pick a card from `legal_moves` (or choose one yourself if the user asks you to play autonomously).
4. Call `play_card` with the card string (e.g. `"♠A"`, `"♥10"`, `"D7"`). Always pass the latest `game_token` if connected over stateless HTTP.
5. Narrate the bot plays from `events` (Junho West, Mina North Partner, Taehyun East) concisely, then display the updated board.
6. If the user asks for advice, call `ask_coach` and explain the recommended card and win probability in plain terms.
7. When `phase` reaches `"round_end"`, summarize the trick count, Set/Match progress, and offer to call `next_round`.

## Tool Reference

| Tool | Required Args | Optional Args | Purpose |
| :--- | :--- | :--- | :--- |
| `new_game` | none | `difficulty`, `ai_level`, `game_goal` / `set_goal`, `honors`, `tutorial`, `seed`, `game_id` | Deal Round 1 of a new match |
| `get_state` | none | `game_id`, `game_token` | Fetch current public table state and legal moves |
| `play_card` | `card` | `game_id`, `game_token` | Play one legal card and auto-advance bot turns |
| `next_round` | none | `game_id`, `game_token` | Deal the next round after a round ends, rotating dealer and keeping Set/Match scores |
| `ask_coach` | none | `game_id`, `game_token` | Ask the Go PIMC Coach for the strongest legal play |

## Fair-Play Guardrails

- Never invent card deals or trick winners in prose; treat `whist-mcp` as the sole referee.
- Never claim to know hidden bot hands; `whist-mcp` intentionally withholds private cards.
