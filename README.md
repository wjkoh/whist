# Whist (휘스트)

Created: Sunday, December 27, 2026, 12:45 AM PST

An open-source web edition of **Classic Partnership Whist**, powered by a zero-dependency Go rules and PIMC AI engine compiled to WebAssembly.

Play online at **[whist.wjkoh.com](https://whist.wjkoh.com/)**.

## Highlights

- **Pure Go + WebAssembly AI Engine:** All rules, card-counting belief tracking, turned-up trump tracking, classic Whist partnership heuristics, and determinized Perfect-Information Monte Carlo search run inside a dedicated Web Worker in compiled Go WASM. Bots never peek at hidden hands.
- **Real-World Zig-Zag Trick Stacks:** Each captured trick stacks face-down in front of its winner in an authentic alternating zig-zag tabletop book pattern, letting players count books at a glance.
- **English Default and Instant Korean Toggle:** Switch seamlessly between English and Korean (`한국어`) mid-hand across every prompt, legality tooltip, AI Coach explanation, and guide tab.
- **Hi-Bit Pixel Art & WebGL2 Shader:** Pixel-quantized Bayer-dithered liquid plasma table, integer-grid pixel-art SVG playing cards with 3D cursor tilt, classic crimson-and-gold pixel card backs, 16-bit tablemate portraits, self-hosted `Galmuri11` (SIL OFL) pixel typography, and 16-bit chiptune Web Audio.

## Classic Partnership Whist Rules

- **4 Players, 2 vs. 2 Fixed Partnerships:** South (You) and North (Partner Mina) play against West (Junho) and East (Taehyun).
- **Turned-Up Trump:** All 52 cards are dealt 13 each. The dealer's final card is turned face-up to establish the trump suit and stays visible until the dealer plays to Trick 1.
- **Book of 6 & Scoring:** The partnership winning 7 or more of the 13 tricks scores 1 point for every trick above 6 (the book). First team to 5 points wins a Game; 2 Games wins a Rubber. Classic Honors scoring can be enabled in Settings.

## Quick Start

With [Nix](https://nixos.org/) and [direnv](https://direnv.net/), or Go 1.24+ and [Task](https://taskfile.dev/):

```bash
# Run race-enabled Go unit tests and self-play invariants
task test

# Run real-world headless Chrome human-play E2E tests
task test:e2e

# Run multi-core AI self-play benchmark (Master vs. Casual)
go run ./cmd/whist-sim -games 200 -benchmark

# Compile web/whist.wasm + wasm_exec.js and start local server on http://127.0.0.1:8091
task dev
```

## Play With AI Agents (Claude, ChatGPT, Antigravity)

`whist-mcp` exposes the pure Go rules and PIMC AI engine as an MCP server so you can play Whist directly inside Claude Desktop, Claude Code, Antigravity (`agy`), Cursor, Codex, or self-hosted ChatGPT / Claude web integrations. The Go engine holds all hidden cards and enforces every rule.

### Local `stdio` MCP (Claude Desktop, Antigravity, Cursor, Claude Code)

```bash
go install github.com/wjkoh/whist/cmd/whist-mcp@latest
```

Add to your MCP client config:

```json
{
  "mcpServers": {
    "whist": {
      "command": "whist-mcp"
    }
  }
}
```

An agent skill is also included at [`skills/whist/SKILL.md`](skills/whist/SKILL.md).

### Self-Hosted Streamable HTTP MCP & OpenAPI (Claude.ai / ChatGPT Actions)

Run the same binary in HTTP mode for stateless AES-GCM `game_token` play with zero database:

```bash
WHIST_TOKEN_KEY="replace-with-strong-secret" whist-mcp --http :8080
```

Endpoints exposed: `POST /mcp` (Streamable HTTP MCP), `GET /openapi.json` (OpenAPI 3.1 schema for ChatGPT Actions), `POST /v1/games*`, and `GET /healthz`.

## License

MIT — see [LICENSE](LICENSE).
