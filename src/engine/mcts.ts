// Monte Carlo Tree Search (UCT) for Ultimate Tic-Tac-Toe.
// Strength is the iteration budget (or a time box). Playouts are random but take an
// immediate meta-win if one exists, which makes them far less noisy.
import { Ultimate, lineWinner } from './rules';

interface Node {
  move: number;
  parent: Node | null;
  children: Node[];
  untried: number[];
  visits: number;
  wins: number; // from the perspective of the player who made `move`
  player: 1 | 2; // who made `move`
}

const newNode = (move: number, parent: Node | null, g: Ultimate, player: 1 | 2): Node => ({ move, parent, children: [], untried: g.legal(), visits: 0, wins: 0, player });

function wouldWinGame(g: Ultimate, i: number): boolean {
  const b = Math.floor(i / 9);
  g.cells[i] = g.turn;
  const smallWin = lineWinner(g.cells, b * 9);
  g.cells[i] = 0;
  if (!smallWin) return false;
  const prev = g.boards[b];
  g.boards[b] = g.turn;
  const meta = lineWinner(g.boards);
  g.boards[b] = prev;
  return !!meta && meta.mark === g.turn;
}

function playout(g: Ultimate, rng: () => number): 0 | 1 | 2 {
  let guard = 0;
  while (!g.over && guard++ < 81) {
    const legal = g.legal();
    let m = -1;
    for (const x of legal) if (wouldWinGame(g, x)) {
      m = x;
      break;
    }
    if (m < 0) m = legal[Math.floor(rng() * legal.length)];
    g.play(m);
  }
  return g.winner;
}

export interface MctsResult {
  move: number;
  stats: { move: number; visits: number; winRate: number }[];
  iterations: number;
}

export function mcts(root: Ultimate, opts: { iterations?: number; timeMs?: number; rng?: () => number; c?: number }): MctsResult {
  const rng = opts.rng ?? Math.random;
  const C = opts.c ?? 1.3;
  const legal = root.legal();
  // never miss an immediate game win
  for (const m of legal) if (wouldWinGame(root, m)) return { move: m, stats: [{ move: m, visits: 1, winRate: 1 }], iterations: 0 };
  const tree = newNode(-1, null, root, root.turn === 1 ? 2 : 1);
  const deadline = opts.timeMs ? performance.now() + opts.timeMs : Infinity;
  const maxIt = opts.iterations ?? Infinity;
  let it = 0;
  while (it < maxIt && (it % 64 !== 0 || performance.now() < deadline)) {
    it++;
    const g = root.clone();
    let node = tree;
    // selection
    while (node.untried.length === 0 && node.children.length) {
      const logN = Math.log(node.visits);
      let best = node.children[0];
      let bestV = -Infinity;
      for (const ch of node.children) {
        const v = ch.wins / ch.visits + C * Math.sqrt(logN / ch.visits);
        if (v > bestV) {
          bestV = v;
          best = ch;
        }
      }
      node = best;
      g.play(node.move);
    }
    // expansion
    if (node.untried.length && !g.over) {
      const k = Math.floor(rng() * node.untried.length);
      const m = node.untried[k];
      node.untried[k] = node.untried[node.untried.length - 1];
      node.untried.pop();
      const player = g.turn;
      g.play(m);
      const child = newNode(m, node, g, player);
      node.children.push(child);
      node = child;
    }
    // simulation
    const winner = playout(g, rng);
    // backpropagation
    for (let n: Node | null = node; n; n = n.parent) {
      n.visits++;
      if (winner === n.player) n.wins += 1;
      else if (winner === 0) n.wins += 0.5;
    }
  }
  const stats = tree.children.map((ch) => ({ move: ch.move, visits: ch.visits, winRate: ch.visits ? ch.wins / ch.visits : 0 })).sort((a, b) => b.visits - a.visits);
  return { move: stats[0]?.move ?? legal[0], stats, iterations: it };
}

/**
 * Exact bounded search: can the side to move force a game win within `plies` plies?
 * Returns the winning first moves (empty if none). Used to verify daily puzzles.
 */
export function forcedWins(g: Ultimate, plies: number): number[] {
  const me = g.turn;
  const win = (s: Ultimate, d: number): boolean => {
    if (s.winner) return s.winner === me;
    if (s.over || d === 0) return false;
    const moves = s.legal();
    if (s.turn === me) {
      for (const m of moves) {
        const n = s.clone();
        n.play(m);
        if (win(n, d - 1)) return true;
      }
      return false;
    }
    for (const m of moves) {
      const n = s.clone();
      n.play(m);
      if (!win(n, d - 1)) return false;
    }
    return true;
  };
  return g.legal().filter((m) => {
    const n = g.clone();
    n.play(m);
    return win(n, plies - 1);
  });
}
