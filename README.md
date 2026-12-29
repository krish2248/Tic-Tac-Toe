# Tic-Tac-Toe: classic and Ultimate

![Choose classic 3×3 or Ultimate](docs/screenshot.png)

**Play:** https://krish2248.github.io/Tic-Tac-Toe/

Two games in one place. Classic 3×3 is the one you know. Ultimate is nine of those boards at once, and the cell you play in decides which board your opponent must play in next.

| | Classic 3×3 | Ultimate |
|---|---|---|
| Boards | 1 | 9 |
| To win | Three in a row | Three small boards in a row |
| Against the computer | Beatable, Tricky, Unbeatable | Easy, Medium, Hard, Insane |
| Two players, one screen | Yes | Yes |
| Online with a friend | No | Yes |
| Daily puzzle | No | Yes |

| Classic | Ultimate |
|---|---|
| ![Classic board](docs/classic.png) | ![Ultimate board](docs/ultimate.png) |

## Features
- **Ultimate vs AI**: Monte Carlo Tree Search in a Web Worker. Easy 200 / Medium 2,000 / Hard 20,000 simulations per move, Insane thinks for 2 seconds. Playouts always take an immediate game win.
- **Classic vs AI**: Beatable (55 % random), Tricky (20 % random), Unbeatable (perfect minimax — tests prove it never loses against any line of play).
- **Online**: send a link, play a friend peer-to-peer (WebRTC); rematch alternates who starts.
- **Daily puzzle**: date-seeded position where exactly one move forces a win in 2, verified by exact search; the defender plays its best reply; streaks + share.
- Hand-drawn SVG marks with stroke animation, glowing active boards, an arrow showing which board your move sends the opponent to, captured boards, a self-drawing win line.
- Optional move clock (off / 10 s / 30 s): on timeout a random legal move is played — no free points (the old version awarded the opponent a point every 10 s of idling).
- Hint (runs the Hard AI for you), undo, replay slider after every game, shareable game links, 3-step tutorial on your first Ultimate game, stats by AI level.
- Themes: Dark (default; white X and jade-green O on near-black, as in 2048-Dark), Chalkboard (chalk sounds), Notebook paper and Paper.

## Run
```bash
npm install
npm run dev
npm test     # rules, all 8 lines, draws, Ultimate send/capture/free-move rules, perfect classic AI, MCTS strength
npm run build
```
`VITE_PORTAL=crazygames` or `VITE_PORTAL=gamedistribution` (+ `VITE_GD_GAME_ID`) builds a version with that portal's SDK: ads only between games, and a rewarded ad only for the daily-puzzle hint.

MIT licence.
