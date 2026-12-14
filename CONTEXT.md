# CONTEXT — Ultimate Tic-Tac-Toe (repo: Tic-Tac-Toe)

## What this is
Ultimate Tic-Tac-Toe (main) + classic. Live: https://krish2248.github.io/Tic-Tac-Toe/

## History
- 2025-04: vanilla two-player classic tic-tac-toe with a 10 s timer and dark mode.
- Dec 2026 audit (brief 04) confirmed: idle timer gave the opponent +1 point every 10 s forever (score farming); "Reset score" cleared cells but clicked cells lost their `{ once: true }` handlers; no AI.
- 2026-12-06 rebuild: Vite + TypeScript; pure rules module with tests; perfect minimax for classic; MCTS for Ultimate in a Web Worker; P2P online; daily puzzle; tutorial; replay + share links; per-move clock where timeout = random move.
- 2026-12-14: themes changed at Krish's request. Removed Light, Neon and Terminal; added Dark (2048-Dark palette: #0d0d0d bg, white X, jade #4caf70 O) and made it the default. Offered: Dark, Chalkboard, Notebook paper, Paper. Kit got `mountHubBar({ hideHubThemes })`; a saved theme no longer offered falls back to Dark (also in the index.html first-paint script).

## Architecture
- `src/engine/rules.ts` Classic + Ultimate (Int8Array state, `next` board, house rule: if all boards decided without a line, more boards wins), share-link encoding (two digits per move).
- `src/engine/mcts.ts` UCT + `forcedWins` exact bounded search; `worker.ts` + `client.ts`.
- `src/view.ts` SVG boards/marks; `src/main.ts` routes (#/u/bot/<level>, #/c/bot/<level>, #/u/local, #/c/local, #/u/online, #/u/daily, #/replay?m=, #/stats, #/tutorial).
- `src/net/online.ts` PeerJS transport (copied from connect4-online).
- Tests: `tests/engine.test.ts` (11). Browser e2e script outside the repo covered menu, tutorial, AI game to result, hint, undo, replay slider, classic unbeatable, clock timeout, daily puzzle, share link, themes, two-browser online, phone layout (cells ~41 px at 390 px width — slightly below the 44 px target because 81 cells must fit; whole cell area is the tap target).

## Open items
- Online via the Connect 4 Node server (same process could host both) — needs the server deployed first.
- Portal build (copy `src/portal.ts` from connect4-online) and arcade hub route.
