import type { UltLevel, Puzzle } from './worker';
import type { ClassicLevel } from './rules';
export type { UltLevel, Puzzle };

export class Engine {
  private w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private seq = 0;
  private pending = new Map<number, (d: Record<string, unknown>) => void>();
  constructor() {
    this.w.onmessage = (e) => {
      this.pending.get(e.data.id)?.(e.data);
      this.pending.delete(e.data.id);
    };
  }
  private call<T>(msg: object): Promise<T> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, (d) => (d.error ? reject(new Error(String(d.error))) : resolve(d as T)));
      this.w.postMessage({ ...msg, id });
    });
  }
  ultimate(moves: number[], level: UltLevel) {
    return this.call<{ move: number; stats: { move: number; visits: number; winRate: number }[] }>({ type: 'ultimate', moves, level });
  }
  classic(moves: number[], level: ClassicLevel) {
    return this.call<{ move: number }>({ type: 'classic', moves, level }).then((r) => r.move);
  }
  daily(dateKey: string) {
    return this.call<{ puzzle: Puzzle }>({ type: 'daily', dateKey }).then((r) => r.puzzle);
  }
  defend(moves: number[]) {
    return this.call<{ move: number }>({ type: 'defend', moves }).then((r) => r.move);
  }
  check(moves: number[], plies: number) {
    return this.call<{ wins: number[] }>({ type: 'check', moves, plies }).then((r) => r.wins);
  }
}
