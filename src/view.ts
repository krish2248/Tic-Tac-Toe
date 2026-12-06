import { seeded, prefersReducedMotion, noise, tone, currentTheme } from './kit/kit';
import type { Ultimate, Classic } from './engine/rules';

const NS = 'http://www.w3.org/2000/svg';

/** A hand-drawn mark: slight random wobble per cell, drawn with a stroke animation. */
export function markSvg(mark: 1 | 2, seed: number, animate: boolean, big = false): string {
  const r = seeded(seed * 7919 + mark);
  const j = (a: number) => (r() - 0.5) * a;
  const w = big ? 7 : 9;
  const cls = `mark ${mark === 1 ? 'mx' : 'mo'}${animate && !prefersReducedMotion() ? ' draw' : ''}`;
  if (mark === 1) {
    const a = `M${20 + j(6)} ${20 + j(6)} Q${50 + j(8)} ${50 + j(8)} ${80 + j(6)} ${80 + j(6)}`;
    const b = `M${80 + j(6)} ${20 + j(6)} Q${50 + j(8)} ${50 + j(8)} ${20 + j(6)} ${80 + j(6)}`;
    return `<svg viewBox="0 0 100 100" class="${cls}" aria-hidden="true"><path pathLength="1" d="${a}" stroke-width="${w}"/><path pathLength="1" d="${b}" stroke-width="${w}" style="animation-delay:.12s"/></svg>`;
  }
  // wobbly circle that slightly overshoots its start, like a pen
  const pts: string[] = [];
  const start = r() * Math.PI * 2;
  const n = 24;
  for (let k = 0; k <= n + 2; k++) {
    const t = start + (k / n) * Math.PI * 2;
    const rad = 31 + j(5) + (k > n ? 2 : 0);
    pts.push(`${(50 + Math.cos(t) * rad).toFixed(1)} ${(50 + Math.sin(t) * rad).toFixed(1)}`);
  }
  return `<svg viewBox="0 0 100 100" class="${cls}" aria-hidden="true"><path pathLength="1" d="M${pts.join(' L')}" stroke-width="${w}" stroke-linejoin="round"/></svg>`;
}

export function scribble(): void {
  const t = currentTheme();
  if (t === 'chalk') noise({ dur: 0.18, gain: 0.25, freq: 3800, q: 0.7, slideTo: 2400 });
  else if (t === 'terminal') tone({ freq: 1200, dur: 0.04, type: 'square', gain: 0.05 });
  else noise({ dur: 0.12, gain: 0.18, freq: 5200, q: 1.2, slideTo: 3000 });
}

// ---------------------------------------------------------------- Ultimate board
export class UltimateView {
  el: HTMLElement;
  private cells: HTMLButtonElement[] = [];
  private boards: HTMLElement[] = [];
  private overlay: SVGSVGElement;
  constructor(host: HTMLElement, onCell: (i: number) => void) {
    this.el = document.createElement('div');
    this.el.className = 'ult';
    this.el.setAttribute('role', 'grid');
    this.el.setAttribute('aria-label', 'Ultimate tic-tac-toe board');
    for (let b = 0; b < 9; b++) {
      const bd = document.createElement('div');
      bd.className = 'small';
      bd.dataset.board = String(b);
      for (let c = 0; c < 9; c++) {
        const i = b * 9 + c;
        const btn = document.createElement('button');
        btn.className = 'cell';
        btn.dataset.i = String(i);
        btn.addEventListener('click', () => onCell(i));
        bd.append(btn);
        this.cells.push(btn);
      }
      const cap = document.createElement('div');
      cap.className = 'capture';
      bd.append(cap);
      this.el.append(bd);
      this.boards.push(bd);
    }
    this.overlay = document.createElementNS(NS, 'svg');
    this.overlay.setAttribute('class', 'ult-overlay');
    this.overlay.setAttribute('viewBox', '0 0 300 300');
    this.overlay.setAttribute('aria-hidden', 'true');
    this.el.append(this.overlay);
    host.append(this.el);
  }

  render(g: Ultimate, opts: { animateLast?: boolean; interactive: boolean; hint?: number | null }): void {
    const active = new Set(g.activeBoards());
    const last = g.history[g.history.length - 1];
    for (let i = 0; i < 81; i++) {
      const btn = this.cells[i];
      const v = g.cells[i] as 0 | 1 | 2;
      const want = v ? `${v}` : '';
      if (btn.dataset.v !== want) {
        btn.dataset.v = want;
        btn.innerHTML = v ? markSvg(v, i, !!opts.animateLast && i === last) : '';
      }
      const b = Math.floor(i / 9);
      const playable = opts.interactive && !v && active.has(b);
      btn.disabled = !playable;
      btn.tabIndex = playable ? 0 : -1;
      btn.classList.toggle('last', i === last);
      btn.classList.toggle('hint', opts.hint === i);
      btn.setAttribute('aria-label', `Board ${b + 1}, cell ${(i % 9) + 1}: ${v === 1 ? 'X' : v === 2 ? 'O' : playable ? 'empty, playable' : 'empty'}`);
    }
    for (let b = 0; b < 9; b++) {
      const bd = this.boards[b];
      const state = g.boards[b];
      bd.classList.toggle('active', active.has(b) && !g.over);
      bd.classList.toggle('dim', !active.has(b) && !g.over && state === 0);
      bd.classList.toggle('won-x', state === 1);
      bd.classList.toggle('won-o', state === 2);
      bd.classList.toggle('full', state === 3);
      const cap = bd.querySelector<HTMLElement>('.capture')!;
      const want = state === 1 || state === 2 ? String(state) : '';
      if (cap.dataset.v !== want) {
        cap.dataset.v = want;
        cap.innerHTML = want ? markSvg(state as 1 | 2, 1000 + b, !!opts.animateLast, true) : '';
      }
    }
    this.overlay.innerHTML = '';
    if (g.line) this.drawMetaLine(g.line as number[]);
  }

  /** Arrow from the cell just played to the board the opponent is sent to. */
  showSend(from: number, toBoard: number): void {
    if (prefersReducedMotion()) return;
    const fb = Math.floor(from / 9);
    const fc = from % 9;
    const x1 = (fb % 3) * 100 + (fc % 3) * 33.3 + 16.7;
    const y1 = Math.floor(fb / 3) * 100 + Math.floor(fc / 3) * 33.3 + 16.7;
    const x2 = (toBoard % 3) * 100 + 50;
    const y2 = Math.floor(toBoard / 3) * 100 + 50;
    if (Math.hypot(x2 - x1, y2 - y1) < 20) return;
    const shorten = 26 / Math.hypot(x2 - x1, y2 - y1);
    const ex = x2 - (x2 - x1) * shorten;
    const ey = y2 - (y2 - y1) * shorten;
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'send');
    g.innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs><path pathLength="1" d="M${x1} ${y1} Q${(x1 + ex) / 2 + (ey - y1) * 0.15} ${(y1 + ey) / 2 - (ex - x1) * 0.15} ${ex} ${ey}" marker-end="url(#ah)"/>`;
    this.overlay.append(g);
    setTimeout(() => g.remove(), 1300);
  }

  private drawMetaLine(line: number[]): void {
    const c = (b: number) => [(b % 3) * 100 + 50, Math.floor(b / 3) * 100 + 50];
    const [a, , z] = line;
    const [x1, y1] = c(a);
    const [x2, y2] = c(z);
    const dx = (x2 - x1) * 0.18;
    const dy = (y2 - y1) * 0.18;
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${x1 - dx} ${y1 - dy} L${x2 + dx} ${y2 + dy}`);
    p.setAttribute('pathLength', '1');
    p.setAttribute('class', 'meta-line');
    this.overlay.append(p);
  }

  focusFirstPlayable(): void {
    this.cells.find((c) => !c.disabled)?.focus();
  }
}

// ---------------------------------------------------------------- Classic board
export class ClassicView {
  el: HTMLElement;
  private cells: HTMLButtonElement[] = [];
  private overlay: SVGSVGElement;
  constructor(host: HTMLElement, onCell: (i: number) => void) {
    this.el = document.createElement('div');
    this.el.className = 'classic';
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.className = 'cell';
      b.addEventListener('click', () => onCell(i));
      this.el.append(b);
      this.cells.push(b);
    }
    this.overlay = document.createElementNS(NS, 'svg');
    this.overlay.setAttribute('class', 'ult-overlay');
    this.overlay.setAttribute('viewBox', '0 0 300 300');
    this.el.append(this.overlay);
    host.append(this.el);
  }
  render(g: Classic, opts: { animateLast?: boolean; interactive: boolean; hint?: number | null }): void {
    const last = g.history[g.history.length - 1];
    this.cells.forEach((btn, i) => {
      const v = g.cells[i] as 0 | 1 | 2;
      const want = v ? `${v}` : '';
      if (btn.dataset.v !== want) {
        btn.dataset.v = want;
        btn.innerHTML = v ? markSvg(v, i + 500, !!opts.animateLast && i === last) : '';
      }
      btn.disabled = !opts.interactive || !!v || g.over;
      btn.classList.toggle('hint', opts.hint === i);
      btn.setAttribute('aria-label', `Cell ${i + 1}: ${v === 1 ? 'X' : v === 2 ? 'O' : 'empty'}`);
    });
    this.overlay.innerHTML = '';
    if (g.line) {
      const c = (k: number) => [(k % 3) * 100 + 50, Math.floor(k / 3) * 100 + 50];
      const [x1, y1] = c(g.line[0]);
      const [x2, y2] = c(g.line[2]);
      this.overlay.innerHTML = `<path class="meta-line" pathLength="1" d="M${x1 - (x2 - x1) * 0.2} ${y1 - (y2 - y1) * 0.2} L${x2 + (x2 - x1) * 0.2} ${y2 + (y2 - y1) * 0.2}"/>`;
    }
  }
}
