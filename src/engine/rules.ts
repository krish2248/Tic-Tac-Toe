// Pure rules for classic and Ultimate Tic-Tac-Toe. No DOM.
// Ultimate: 9 small boards (b = 0..8) of 9 cells (c = 0..8); global index i = b * 9 + c.
// Your move in cell c sends your opponent to small board c. If that board is won or full,
// they may play anywhere. Win three small boards in a line to win the game.
export type Mark = 0 | 1 | 2; // 1 = X (moves first), 2 = O
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
] as const;

export function lineWinner(cells: ArrayLike<number>, offset = 0): { mark: 1 | 2; line: readonly number[] } | null {
  for (const l of LINES) {
    const a = cells[offset + l[0]];
    if ((a === 1 || a === 2) && a === cells[offset + l[1]] && a === cells[offset + l[2]]) return { mark: a as 1 | 2, line: l };
  }
  return null;
}

// ---------------------------------------------------------------- classic
export class Classic {
  cells = new Int8Array(9);
  turn: 1 | 2 = 1;
  winner: 0 | 1 | 2 = 0;
  line: readonly number[] | null = null;
  draw = false;
  history: number[] = [];

  clone(): Classic {
    const g = new Classic();
    g.cells.set(this.cells);
    Object.assign(g, { turn: this.turn, winner: this.winner, line: this.line, draw: this.draw, history: [...this.history] });
    return g;
  }
  get over(): boolean {
    return this.winner !== 0 || this.draw;
  }
  legal(): number[] {
    if (this.over) return [];
    const out: number[] = [];
    for (let i = 0; i < 9; i++) if (!this.cells[i]) out.push(i);
    return out;
  }
  play(i: number): boolean {
    if (this.over || i < 0 || i > 8 || this.cells[i]) return false;
    this.cells[i] = this.turn;
    this.history.push(i);
    const w = lineWinner(this.cells);
    if (w) {
      this.winner = w.mark;
      this.line = w.line;
    } else if (this.history.length === 9) this.draw = true;
    this.turn = this.turn === 1 ? 2 : 1;
    return true;
  }
}

/** Perfect play: +10 - depth for wins, so it prefers faster wins and slower losses. */
export function classicScores(g: Classic): Map<number, number> {
  const memo = new Map<string, number>();
  const me = g.turn;
  const search = (s: Classic, depth: number): number => {
    if (s.winner) return s.winner === me ? 10 - depth : depth - 10;
    if (s.draw) return 0;
    const key = s.cells.join('') + s.turn;
    const hit = memo.get(key);
    if (hit !== undefined) return hit; // same cells ⇒ same depth, so memo is exact
    const vals = s.legal().map((m) => {
      const n = s.clone();
      n.play(m);
      return search(n, depth + 1);
    });
    const v = s.turn === me ? Math.max(...vals) : Math.min(...vals);
    memo.set(key, v);
    return v;
  };
  const out = new Map<number, number>();
  for (const m of g.legal()) {
    const n = g.clone();
    n.play(m);
    out.set(m, search(n, 1));
  }
  return out;
}

export type ClassicLevel = 'easy' | 'medium' | 'perfect';
export function classicMove(g: Classic, level: ClassicLevel, rng = Math.random): number {
  const legal = g.legal();
  const miss = level === 'easy' ? 0.55 : level === 'medium' ? 0.2 : 0;
  if (rng() < miss) return legal[Math.floor(rng() * legal.length)];
  const scores = classicScores(g);
  const best = Math.max(...scores.values());
  const top = [...scores].filter(([, v]) => v === best).map(([m]) => m);
  return top[Math.floor(rng() * top.length)];
}

// ---------------------------------------------------------------- ultimate
export class Ultimate {
  cells = new Int8Array(81);
  boards = new Int8Array(9); // 0 open, 1 X won, 2 O won, 3 full (drawn)
  turn: 1 | 2 = 1;
  next = -1; // board the player must play in, -1 = any
  winner: 0 | 1 | 2 = 0;
  line: readonly number[] | null = null;
  draw = false;
  history: number[] = [];

  clone(): Ultimate {
    const g = new Ultimate();
    g.cells.set(this.cells);
    g.boards.set(this.boards);
    g.turn = this.turn;
    g.next = this.next;
    g.winner = this.winner;
    g.line = this.line;
    g.draw = this.draw;
    g.history = this.history.slice();
    return g;
  }

  static from(moves: number[]): Ultimate {
    const g = new Ultimate();
    for (const m of moves) if (!g.play(m)) throw new Error(`illegal move ${m}`);
    return g;
  }

  get over(): boolean {
    return this.winner !== 0 || this.draw;
  }

  /** Boards the player to move may play in. */
  activeBoards(): number[] {
    if (this.over) return [];
    if (this.next >= 0 && this.boards[this.next] === 0) return [this.next];
    const out: number[] = [];
    for (let b = 0; b < 9; b++) if (this.boards[b] === 0) out.push(b);
    return out;
  }

  legal(): number[] {
    const out: number[] = [];
    for (const b of this.activeBoards()) for (let c = 0; c < 9; c++) if (!this.cells[b * 9 + c]) out.push(b * 9 + c);
    return out;
  }

  isLegal(i: number): boolean {
    if (this.over || i < 0 || i > 80 || this.cells[i]) return false;
    const b = Math.floor(i / 9);
    if (this.boards[b] !== 0) return false;
    return this.next < 0 || this.boards[this.next] !== 0 || this.next === b;
  }

  play(i: number): boolean {
    if (!this.isLegal(i)) return false;
    const b = Math.floor(i / 9);
    const c = i % 9;
    this.cells[i] = this.turn;
    this.history.push(i);
    const w = lineWinner(this.cells, b * 9);
    if (w) this.boards[b] = w.mark;
    else {
      let full = true;
      for (let k = 0; k < 9; k++) if (!this.cells[b * 9 + k]) full = false;
      if (full) this.boards[b] = 3;
    }
    const meta = lineWinner(this.boards);
    if (meta) {
      this.winner = meta.mark;
      this.line = meta.line;
    } else if (this.boards.every((x) => x !== 0)) {
      // all boards decided with no line: most small boards wins, else draw (common house rule)
      const x = this.boards.filter((v) => v === 1).length;
      const o = this.boards.filter((v) => v === 2).length;
      if (x > o) this.winner = 1;
      else if (o > x) this.winner = 2;
      else this.draw = true;
    }
    this.next = this.boards[c] === 0 ? c : -1;
    this.turn = this.turn === 1 ? 2 : 1;
    return true;
  }
}

/** Encode a move list for share links: two digits per move (board, cell). */
export const encodeMoves = (m: number[]): string => m.map((i) => `${Math.floor(i / 9)}${i % 9}`).join('');
export const decodeMoves = (s: string): number[] => {
  const out: number[] = [];
  for (let k = 0; k + 1 < s.length; k += 2) {
    const b = Number(s[k]);
    const c = Number(s[k + 1]);
    if (b >= 0 && b < 9 && c >= 0 && c < 9) out.push(b * 9 + c);
  }
  return out;
};
