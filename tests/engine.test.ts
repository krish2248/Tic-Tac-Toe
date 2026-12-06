import { describe, it, expect } from 'vitest';
import { Classic, Ultimate, classicScores, classicMove, encodeMoves, decodeMoves, lineWinner } from '../src/engine/rules';
import { mcts, forcedWins } from '../src/engine/mcts';
import { seeded } from '../src/kit/kit';

describe('classic', () => {
  it('detects all 8 win lines', () => {
    const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    for (const l of lines) {
      const cells = Array(9).fill(0);
      l.forEach((i) => (cells[i] = 2));
      expect(lineWinner(cells)?.mark).toBe(2);
    }
  });
  it('detects a draw', () => {
    const g = new Classic();
    [0, 1, 2, 4, 3, 5, 7, 6, 8].forEach((m) => g.play(m));
    expect(g.draw).toBe(true);
    expect(g.winner).toBe(0);
  });
  it('rejects occupied cells and moves after the end', () => {
    const g = new Classic();
    g.play(4);
    expect(g.play(4)).toBe(false);
    expect(g.play(99)).toBe(false);
    expect(g.play(-1)).toBe(false);
  });
  it('perfect play never loses (exhaustive vs every opponent line)', () => {
    const explore = (g: Classic, botIs: 1 | 2): void => {
      if (g.over) {
        expect(g.winner === 0 || g.winner === botIs).toBe(true);
        return;
      }
      if (g.turn === botIs) {
        const n = g.clone();
        n.play(classicMove(g, 'perfect', () => 0.5));
        explore(n, botIs);
      } else for (const m of g.legal()) {
        const n = g.clone();
        n.play(m);
        explore(n, botIs);
      }
    };
    explore(new Classic(), 1);
    explore(new Classic(), 2);
  });
  it('empty board is a draw with perfect play', () => {
    expect(Math.max(...classicScores(new Classic()).values())).toBe(0);
  });
});

describe('ultimate rules', () => {
  it('sends the opponent to the board matching the cell', () => {
    const g = new Ultimate();
    g.play(4 * 9 + 2); // centre board, cell 2
    expect(g.next).toBe(2);
    expect(g.activeBoards()).toEqual([2]);
    expect(g.isLegal(0)).toBe(false);
    expect(g.isLegal(2 * 9 + 5)).toBe(true);
  });
  it('captures a small board and frees the player when sent to a won board', () => {
    const h = new Ultimate();
    // X b4c0 -> O must play board 0
    expect(h.play(4 * 9 + 0)).toBe(true);
    expect(h.play(0 * 9 + 4)).toBe(true); // O b0c4 -> X to board 4
    expect(h.play(4 * 9 + 1)).toBe(true); // X b4c1 -> O to board 1
    expect(h.play(1 * 9 + 4)).toBe(true); // O b1c4 -> X to board 4
    expect(h.play(4 * 9 + 2)).toBe(true); // X wins board 4 (0,1,2) -> O to board 2
    expect(h.boards[4]).toBe(1);
    expect(h.play(2 * 9 + 4)).toBe(true); // O b2c4 -> X to board 4, which is won
    expect(h.next).toBe(-1);
    expect(h.activeBoards()).not.toContain(4);
    expect(h.legal().every((i) => Math.floor(i / 9) !== 4)).toBe(true);
  });
  it('wins the meta-board with three small boards in a line', () => {
    const rng = seeded(9);
    let won = 0;
    for (let t = 0; t < 200; t++) {
      const g = new Ultimate();
      while (!g.over) {
        const l = g.legal();
        g.play(l[Math.floor(rng() * l.length)]);
      }
      if (g.winner && g.line) {
        expect(g.line.every((b) => g.boards[b] === g.winner)).toBe(true);
        won++;
      }
      expect(g.history.length).toBeLessThanOrEqual(81);
    }
    expect(won).toBeGreaterThan(50);
  });
  it('share links round-trip', () => {
    const m = [40, 4, 36, 0, 80];
    expect(decodeMoves(encodeMoves(m))).toEqual(m);
  });
});

describe('mcts', () => {
  it('takes an immediate game win', () => {
    // X owns boards 0 and 1; X to move in board 2 with two in a row there
    const g = new Ultimate();
    g.boards[0] = 1;
    g.boards[1] = 1;
    g.cells[2 * 9 + 0] = 1;
    g.cells[2 * 9 + 1] = 1;
    g.next = 2;
    const r = mcts(g, { iterations: 50, rng: seeded(1) });
    expect(r.move).toBe(2 * 9 + 2);
    expect(forcedWins(g, 1)).toEqual([2 * 9 + 2]);
  });
  it('more iterations beat fewer (200 vs 2000 over 10 games, colours alternating)', () => {
    let strong = 0;
    for (let t = 0; t < 10; t++) {
      const g = new Ultimate();
      const strongIs = (t % 2) + 1;
      const rng = seeded(100 + t);
      while (!g.over) g.play(mcts(g, { iterations: g.turn === strongIs ? 2000 : 200, rng }).move);
      if (g.winner === strongIs) strong++;
      else if (g.winner === 0) strong += 0.5;
    }
    expect(strong).toBeGreaterThanOrEqual(6);
  }, 120_000);
});
