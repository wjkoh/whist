# Whist (휘스트)

[![CI](https://github.com/wjkoh/whist/actions/workflows/ci.yml/badge.svg)](https://github.com/wjkoh/whist/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-2ec4b6.svg)](LICENSE)

An open-source web edition of **Classic 4-Player Partnership Whist**, powered by a zero-dependency Go rules and PIMC AI engine compiled to WebAssembly.

**[Play Online at whist.wjkoh.com](https://whist.wjkoh.com/)** · **[한국어 버전](https://whist.wjkoh.com/?lang=ko)**

<p align="center">
  <img src="docs/screenshots/desktop-play.png" alt="Whist desktop gameplay showing pixel-art cards, zig-zag trick books, scoreboard, and Go WebAssembly AI tablemates" width="76%" />
  <img src="docs/screenshots/mobile-play.png" alt="Whist mobile gameplay layout" width="21%" />
</p>

## Highlights

- **Zero-Dependency Go + WebAssembly AI:** Rules, card-counting belief tracking, turned-up trump memory, classic Whist partnership signals, and determinized Perfect-Information Monte Carlo search run inside a dedicated Web Worker in compiled Go WASM. Bots never inspect hidden hands.
- **Real-World Zig-Zag Trick Books:** Captured tricks stack face-down in front of their winner in an alternating zig-zag tabletop pattern, making the 6-trick book and overtricks visible at a glance.
- **Tap-to-Reveal AI Coach & Adaptive Ladder:** Tap **Hint** on any turn for a deterministic PIMC recommendation with win probability and explanation, or let bots adapt across 6 tiers from Bronze through Master after each completed Set.
- **Bilingual EN/KO & Printable Offline Kit:** Switch between English and Korean (`한국어`) mid-hand across every prompt, legality tooltip, coach hint, banter line, and single-page Visual Guide. Includes 2-page printable US Letter offline rules and scorecard PDFs in both languages.
- **Hi-Bit Pixel Art & Parlor BGM:** Bayer-dithered WebGL2 liquid plasma table, integer-grid pixel-art SVG playing cards, 16-bit tablemate portraits with context-aware banter, self-hosted `Galmuri11` pixel typography, and 6 synthesized public-domain classical BGM pieces.

## Classic Partnership Whist Rules

- **4 Players, Fixed 2 vs. 2 Partnerships:** South (You) and North (Partner Mina) play against West (Junho) and East (Taehyun).
- **Turned-Up Trump:** All 52 cards are dealt 13 each. The dealer's final card is turned face-up to set the trump suit and stays visible until the dealer plays to Trick 1.
- **Book of 6 & Match Scoring:** The team winning 7 or more of the 13 tricks scores 1 point for each trick past 6. First team to reach the target (default 5 points) wins a **Set** (traditionally called a Game); first team to win **2 Sets** wins the **Match** (Rubber). Optional Classic Honors scoring (+2 or +4 for trump A-K-Q-J) can be toggled in Settings.

## Quick Start

With [Nix](https://nixos.org/) and [direnv](https://direnv.net/), or Go 1.24+, Node.js 20+, and [Task](https://taskfile.dev/):

```bash
# Run go vet and race-enabled Go unit tests across engine, MCP, and simulator
task test

# Run EN/KO audit plus headless Chrome desktop and mobile E2E tests
task test:e2e

# Run multi-core AI self-play benchmark (Master vs. Casual)
go run ./cmd/whist-sim -games 200 -benchmark

# Compile web/whist.wasm + wasm_exec.js and start local server on http://127.0.0.1:8091
task dev
```

## Play With AI Agents (Claude, ChatGPT, Antigravity)

`whist-mcp` exposes the pure Go rules and PIMC AI engine as an MCP server so you can play Whist directly inside Claude Desktop, Claude Code, Antigravity (`agy`), Cursor, Codex, or self-hosted ChatGPT and Claude web integrations. The Go engine holds all hidden cards and enforces every rule.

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

An agent skill is included at [`skills/whist/SKILL.md`](skills/whist/SKILL.md).

### Self-Hosted Streamable HTTP MCP & OpenAPI (Claude.ai / ChatGPT Actions)

Run the same binary in HTTP mode for stateless AES-256-GCM `game_token` play with zero database:

```bash
WHIST_TOKEN_KEY="replace-with-strong-secret" whist-mcp --http :8080 --public-url https://mcp.example.com
```

Add `--trust-proxy` only when running behind a trusted reverse proxy that sets `X-Forwarded-For`.

Endpoints exposed: `POST /mcp` (Streamable HTTP MCP), `GET /openapi.json` (OpenAPI 3.1 schema for ChatGPT Actions), `POST /v1/games*`, and `GET /healthz`.

## Project Layout

| Path | Description |
| :--- | :--- |
| `engine/` | Pure Go rules, legality analysis, imperfect-information belief tracking, PIMC AI, coach, and tutorial |
| `cmd/whist-wasm/` | WebAssembly RPC bridge compiled to `web/whist.wasm` |
| `cmd/whist-mcp/` | Dual-mode `stdio` + Streamable HTTP MCP and OpenAPI 3.1 server |
| `cmd/whist-sim/` | Multi-core self-play simulator and benchmark CLI |
| `web/` | Static frontend (HTML/CSS/ES modules, WebGL2 shader, Web Audio SFX/BGM, pixel SVG cards, offline PDFs) |
| `e2e/` | Automated EN/KO parity audit plus headless Chrome desktop and mobile touch E2E suites |

## License

MIT. See [LICENSE](LICENSE).
