/// <reference lib="webworker" />
import { Ultimate, Classic, classicMove, type ClassicLevel } from './rules';
import { mcts, forcedWins } from './mcts';
import { seeded, hashString } from '../kit/kit';

export type UltLevel = 'easy' | 'medium' | 'hard' | 'insane';
export const BUDGET: Record<UltLevel, { iterations?: number; timeMs?: number }> = {
  easy: { iterations: 200 },
  medium: { iterations: 2000 },
  hard: { iterations: 20000 },
  insane: { timeMs: 2000 },
};

export interface Puzzle {
  moves: number[];
  winIn: number;
  solution: number;
  dateKey: string;
}

function daily(dateKey: string): Puzzle {
  const rng = seeded(hashString(`uttt-daily-${dateKey}`));
  for (let attempt = 0; attempt < 3000; attempt++) {
    const g = new Ultimate();
    const len = 30 + Math.floor(rng() * 25);
    while (!g.over && g.history.length < len) {
      const l = g.legal();
      g.play(l[Math.floor(rng() * l.length)]);
    }
    if (g.over || g.legal().length > 12) continue; // keep the search small and the puzzle readable
    if (forcedWins(g, 1).length) continue; // not a one-mover
    const wins = forcedWins(g, 3);
    if (wins.length !== 1) continue;
    return { moves: g.history, winIn: 2, solution: wins[0], dateKey };
  }
  throw new Error('no puzzle found');
}

self.onmessage = (e: MessageEvent) => {
  const { id, type } = e.data;
  const post = (data: object) => (self as unknown as Worker).postMessage({ id, ...data });
  try {
    if (type === 'ultimate') {
      const g = Ultimate.from(e.data.moves);
      const r = mcts(g, BUDGET[e.data.level as UltLevel]);
      post({ move: r.move, stats: r.stats.slice(0, 5), iterations: r.iterations });
    } else if (type === 'classic') {
      const g = new Classic();
      for (const m of e.data.moves) g.play(m);
      post({ move: classicMove(g, e.data.level as ClassicLevel) });
    } else if (type === 'daily') post({ puzzle: daily(e.data.dateKey) });
    else if (type === 'defend') {
      // best defence in a puzzle: prefer moves after which the attacker has no fast win
      const g = Ultimate.from(e.data.moves);
      const safe = g.legal().filter((m) => {
        const n = g.clone();
        n.play(m);
        return forcedWins(n, 1).length === 0;
      });
      post({ move: safe.length ? safe[0] : mcts(g, { iterations: 3000 }).move });
    } else if (type === 'check') {
      // is the attacker still winning within `plies`?
      const g = Ultimate.from(e.data.moves);
      post({ wins: forcedWins(g, e.data.plies) });
    }
  } catch (err) {
    post({ error: String((err as Error).message ?? err) });
  }
};
