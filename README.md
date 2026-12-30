# Whist (휘스트)

[![CI](https://github.com/wjkoh/whist/actions/workflows/ci.yml/badge.svg)](https://github.com/wjkoh/whist/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/wjkoh/whist?color=ffbe0b)](https://github.com/wjkoh/whist/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-2ec4b6.svg)](LICENSE)

Classic 4-player Partnership Whist in the browser, powered by a zero-dependency Go rules and AI engine compiled to WebAssembly.

**[Play at whist.wjkoh.com](https://whist.wjkoh.com/)** · **[한국어](https://whist.wjkoh.com/?lang=ko)** · **[Design Write-Up](https://wjkoh.com/posts/whist/)**

<p align="center">
  <img src="docs/screenshots/desktop-play.png" alt="Whist desktop view showing Trick 5 of 13 with Hearts trump badges, a 3-trick zig-zag book stack, Set and Match scoreboard, adaptive AI meter, and on-demand Hint" width="100%" />
  <br />
  <sub><b>Desktop:</b> Trick 5 of 13 with turned-up Hearts trump, 3-trick zig-zag book stack, Set and Match scoreboard, adaptive AI meter, and on-demand Hint.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/mobile-play.png" alt="Whist mobile view showing Trick 5 of 13 with compact top scoreboard, partner avatars, played trick cards, and two-row touch hand" width="320" />
  <br />
  <sub><b>Mobile:</b> Single-row header, compact top scoreboard, partner avatars, played trick cards, and two-row touch hand.</sub>
</p>

## Highlights

- **Go + WebAssembly AI:** Rules, belief tracking, turned-up trump memory, partnership signals, and determinized PIMC search run in a Web Worker. Bots never inspect hidden hands.
- **Zig-Zag Trick Books:** Captured tricks stack face-down in an alternating tabletop pattern so the 6-trick book and overtricks read at a glance.
- **On-Demand AI Coach & Adaptive Ladder:** Tap **Hint** on any turn for a deterministic PIMC recommendation with win probability. Bots adapt across 6 tiers from Bronze to Master after each Set.
- **Bilingual EN/KO & Printable Kit:** Switch between English and Korean mid-hand across prompts, hints, bot banter, and the single-page Visual Guide. Download or print 2-page US Letter rules and scorecard PDFs in both languages.
- **Pixel Art & Parlor Audio:** Bayer-dithered WebGL2 plasma table, crisp SVG playing cards, 16-bit tablemate portraits, self-hosted Galmuri11 typography, and 6 synthesized public-domain classical pieces.

## Rules at a Glance

- **Fixed 2 vs. 2 Partnerships:** You sit South across from partner Mina; Junho sits West and Taehyun sits East.
- **Turned-Up Trump:** Deal all 52 cards, 13 each. The dealer's 13th card turns face-up to set trump and stays visible until Trick 1 completes.
- **Book of 6 & Match Scoring:** Tricks past 6 score 1 point each. First team to 5 points wins a **Set**; first to 2 Sets wins the **Match**. Optional Classic Honors in Settings add 2 points for 3 trump honors or 4 points for all 4.

## Quick Start

Requires [Nix](https://nixos.org/) and [direnv](https://direnv.net/), or Go 1.24+, Node.js 20+, Python 3, and [Task](https://taskfile.dev/). Browser E2E tests also require Chrome or Chromium.

```bash
# Run go vet and race-enabled Go tests across engine, MCP, and simulator
task test

# Run static HTML/JS/CSS validation, EN/KO audit, and desktop + mobile Chrome E2E
task test:e2e

# Run 200 simulated hands or benchmark Master vs. Casual
task sim GAMES=200
go run ./cmd/whist-sim -games 200 -benchmark

# Build web/whist.wasm and serve locally at http://127.0.0.1:8091
task dev
```

## Play With AI Agents

`whist-mcp` exposes the Go rules and PIMC engine over MCP and OpenAPI 3.1 so you can play Whist inside Claude Desktop, Claude Code, Antigravity, Cursor, Codex, or ChatGPT Actions. The Go engine holds all hidden cards and enforces every rule.

### Local `stdio` MCP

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

An agent skill lives at [`skills/whist/SKILL.md`](skills/whist/SKILL.md).

### Self-Hosted HTTP MCP & OpenAPI

Run the same binary in HTTP mode for stateless AES-256-GCM `game_token` play with no database:

```bash
WHIST_TOKEN_KEY="replace-with-strong-secret" whist-mcp --http :8080 --public-url https://mcp.example.com
```

Add `--trust-proxy` only behind a trusted reverse proxy that sets `X-Forwarded-For`. The server exposes `POST /mcp`, `GET /openapi.json`, `POST /v1/games*`, and `GET /healthz`.

## Project Layout

| Path | Role |
| :--- | :--- |
| `engine/` | Pure Go rules, legality analysis, belief tracker, PIMC AI, coach, and tutorial |
| `cmd/whist-wasm/` | WebAssembly RPC bridge compiled to `web/whist.wasm` |
| `cmd/whist-mcp/` | Dual-mode `stdio` and Streamable HTTP MCP + OpenAPI 3.1 server |
| `cmd/whist-sim/` | Multi-core self-play simulator and benchmark CLI |
| `web/` | Static frontend, WebGL2 shader, Web Audio SFX/BGM, SVG cards, and offline PDFs |
| `skills/whist/` | Agent skill instructions for playing through `whist-mcp` |
| `e2e/` | Static HTML/JS/CSS validator, EN/KO audit, and desktop + mobile Chrome E2E suites |

## License

MIT. See [LICENSE](LICENSE).
