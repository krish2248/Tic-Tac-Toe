import './kit/arcade.css';
import './styles.css';
import { mountHubBar, initTheme, setTheme, sfx, toast, store, todayKey, reportProgress, ads } from './kit/kit';
import { Ultimate, Classic, encodeMoves, decodeMoves, type ClassicLevel } from './engine/rules';
import { Engine, type UltLevel, type Puzzle } from './engine/client';
import { UltimateView, ClassicView, scribble } from './view';
import { peerSession, type OnlineSession } from './net/online';
import { initPortal } from './portal';

void initPortal().catch(() => {}); // game-portal builds only

const GAME_ID = 'tic-tac-toe';
// Dark is the default; a saved theme this game no longer offers (Light, Neon, Terminal) falls back to it.
const THEME_IDS = ['dark', 'chalk', 'notebook', 'paper'];
if (!THEME_IDS.includes(initTheme(GAME_ID, 'dark'))) setTheme(GAME_ID, 'dark');
const app = document.getElementById('app')!;
const view = document.getElementById('view')!;
const engine = new Engine();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
mountHubBar(app, {
  gameId: GAME_ID,
  title: 'Tic-Tac-Toe',
  extraThemes: [
    { id: 'dark', label: 'Dark' },
    { id: 'chalk', label: 'Chalkboard' },
    { id: 'notebook', label: 'Notebook paper' },
  ],
  hideHubThemes: ['light', 'neon', 'terminal'],
});

const LEVELS: Record<UltLevel, { name: string; desc: string }> = {
  easy: { name: 'Easy', desc: '200 simulations per move' },
  medium: { name: 'Medium', desc: '2,000 simulations' },
  hard: { name: 'Hard', desc: '20,000 simulations' },
  insane: { name: 'Insane', desc: 'thinks for 2 full seconds' },
};
const CLASSIC: Record<ClassicLevel, string> = { easy: 'Beatable', medium: 'Tricky', perfect: 'Unbeatable' };

interface Stat {
  mode: string;
  level?: string;
  result: 'win' | 'loss' | 'draw';
  moves: number;
  at: number;
}
const stats = () => store.get<Stat[]>('ttt:stats', []);
function record(s: Stat) {
  const all = stats();
  all.push(s);
  store.set('ttt:stats', all.slice(-500));
  const wins = all.filter((x) => x.result === 'win').length;
  reportProgress(GAME_ID, { played: all.length, best: `${wins} wins` });
}
const clockSetting = () => store.get<0 | 10 | 30>('ttt:clock', 0);

let cleanup: (() => void) | null = null;

// ================================================================ menu
function menu() {
  document.title = 'Tic-Tac-Toe — classic 3×3 and Ultimate, vs AI or a friend';
  const s = stats();
  const lv = (l: string) => {
    const sub = s.filter((x) => x.mode === 'ult-bot' && x.level === l);
    return sub.length ? `${sub.filter((x) => x.result === 'win').length}/${sub.length} won` : '';
  };
  const dailyDone = store.get<string>('ttt:daily-done', '') === todayKey();
  view.innerHTML = `
  <section class="section intro">
    <h1>Tic-Tac-Toe</h1>
    <p class="lede">The one you know, and the one that keeps you thinking.</p>
    <div class="modes">
      <article class="card mode">
        <svg class="mini" viewBox="0 0 90 90" aria-hidden="true"><path class="grid" d="M30 6V84M60 6V84M6 30H84M6 60H84"/><path class="x" d="M37 37l16 16M53 37L37 53M7 7l16 16M23 7L7 23"/><circle class="o" cx="75" cy="15" r="8.5"/><circle class="o" cx="15" cy="75" r="8.5"/></svg>
        <h2>Classic 3×3</h2>
        <p>Three in a row wins. A game takes a minute.</p>
        <div class="row">${(Object.keys(CLASSIC) as ClassicLevel[]).map((l) => `<a class="btn${l === 'easy' ? ' btn-primary' : ''}" href="#/c/bot/${l}">${CLASSIC[l]}</a>`).join('')}<a class="btn" href="#/c/local">2 players</a></div>
      </article>
      <article class="card mode">
        <svg class="mini" viewBox="0 0 90 90" aria-hidden="true"><path class="grid" d="M30 6V84M60 6V84M6 30H84M6 60H84"/><path class="fine" d="${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `M${c * 30 + 11} ${r * 30 + 5}v20m8-20v20M${c * 30 + 5} ${r * 30 + 11}h20m-20 8h20`)).join('')}"/><path class="x" d="M35 35l20 20M55 35L35 55"/><circle class="o" cx="75" cy="15" r="10"/></svg>
        <h2>Ultimate</h2>
        <p>Nine boards in one. Your move decides where your opponent must play next.</p>
        <div class="row"><a class="btn btn-primary" href="#/u/bot/medium">Play vs AI</a><a class="btn" href="#/u/online">Play a friend</a><a class="btn btn-ghost" href="#/tutorial">How it works</a></div>
      </article>
    </div>
    <a class="card daily" href="#/u/daily"><span>Daily puzzle · ${todayKey()}</span><b>${dailyDone ? 'Solved ✓' : 'Win in 2'}</b><small>${dailyStreak()} day streak</small></a>
  </section>
  <section class="section">
    <h2>Ultimate vs AI</h2>
    <div class="levels">${(Object.keys(LEVELS) as UltLevel[]).map((l) => `<a class="card level" href="#/u/bot/${l}"><b>${LEVELS[l].name}</b><span>${LEVELS[l].desc}</span><small>${lv(l)}</small></a>`).join('')}</div>
    <div class="row opts">
      <label>Move clock <select id="clock"><option value="0">Off</option><option value="10">10 s</option><option value="30">30 s</option></select></label>
      <span class="muted">If time runs out, a random legal move is played for you.</span>
    </div>
  </section>
  <section class="section">
    <h2>More ways to play</h2>
    <div class="levels">
      <a class="card level" href="#/u/local"><b>Ultimate, 2 players</b><span>Pass and play on one screen</span></a>
      <a class="card level" href="#/u/online"><b>Ultimate online</b><span>Send a link to a friend</span></a>
      <a class="card level" href="#/stats"><b>Your stats</b><span>${s.length} games played</span></a>
    </div>
  </section>
  <article class="section article">
    <h2>How to play Ultimate Tic-Tac-Toe</h2>
    <p>The board is a 3×3 grid of ordinary tic-tac-toe boards. X moves first, anywhere. After that, <b>the cell you play in decides the small board your opponent must play in next</b>: play in the top-right cell of any small board, and your opponent must move somewhere in the top-right small board.</p>
    <p>Win a small board by getting three in a row inside it; it becomes yours. If you're sent to a board that's already won or full, you may play in any open board instead — so sending your opponent to a finished board gives them a free choice. Win three small boards in a row on the big grid and you win the game. (If every board is decided with no line, whoever owns more small boards wins.)</p>
    <h3>Strategy in one minute</h3>
    <ul>
      <li><b>Think about where you send them.</b> A strong move in your board is a bad move if it sends your opponent to a board where they can win.</li>
      <li><b>Don't hand out free moves.</b> Sending the opponent to a won or full board lets them play anywhere — usually the worst thing you can do.</li>
      <li><b>The centre board is the meta-centre.</b> Like ordinary tic-tac-toe, it's part of four winning lines.</li>
    </ul>
    <p>The AI uses Monte Carlo Tree Search: it plays thousands of random games from each candidate move and favours the ones it wins most often. More simulations means stronger play.</p>
  </article>`;
  const sel = view.querySelector<HTMLSelectElement>('#clock')!;
  sel.value = String(clockSetting());
  sel.addEventListener('change', () => store.set('ttt:clock', Number(sel.value)));
}

function dailyStreak(): number {
  const hist = new Set(store.get<string[]>('ttt:daily-history', []));
  let n = 0;
  const d = new Date();
  if (!hist.has(todayKey(d))) d.setDate(d.getDate() - 1);
  while (hist.has(todayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// ================================================================ game screen
type Kind = 'ult' | 'classic';
interface Opts {
  kind: Kind;
  mode: 'bot' | 'local' | 'online' | 'daily' | 'replay';
  level?: UltLevel | ClassicLevel;
  me?: 1 | 2;
  start?: number[];
}

function play(opts: Opts) {
  const ult = opts.kind === 'ult';
  view.innerHTML = `
  <section class="play">
    <aside class="side">
      <div class="players"></div>
      <div class="clock tabular" hidden></div>
      <p class="status" aria-live="polite"></p>
      <div class="actions row"></div>
      <div class="extra"></div>
    </aside>
    <div class="board-host"></div>
  </section>
  <section class="section history-box" hidden>
    <h2>Replay</h2>
    <input type="range" min="0" value="0" class="scrub" aria-label="Move number">
    <p class="muted scrub-label tabular"></p>
  </section>`;
  const statusEl = view.querySelector<HTMLElement>('.status')!;
  const actions = view.querySelector<HTMLElement>('.actions')!;
  const extra = view.querySelector<HTMLElement>('.extra')!;
  const clockEl = view.querySelector<HTMLElement>('.clock')!;
  const host = view.querySelector<HTMLElement>('.board-host')!;
  let g: Ultimate | Classic = ult ? Ultimate.from(opts.start ?? []) : new Classic();
  let busy = false;
  let hint: number | null = null;
  let online: OnlineSession | null = null;
  const boardView = ult ? new UltimateView(host, (i) => void human(i)) : new ClassicView(host, (i) => void human(i));
  let clockTimer = 0;
  let viewIndex = -1; // replay scrubbing (-1 = live)

  const names = (): [string, string] => {
    if (opts.mode === 'bot') {
      const n = ult ? `AI (${LEVELS[opts.level as UltLevel].name})` : `AI (${CLASSIC[opts.level as ClassicLevel]})`;
      return opts.me === 1 ? ['You', n] : [n, 'You'];
    }
    if (opts.mode === 'online') return opts.me === 1 ? ['You', 'Friend'] : ['Friend', 'You'];
    if (opts.mode === 'daily') return opts.me === 1 ? ['You', 'Defender'] : ['Defender', 'You'];
    return ['Player X', 'Player O'];
  };
  const myTurn = () => !g.over && opts.mode !== 'replay' && (opts.mode === 'local' || g.turn === opts.me);

  const render = (animate = false) => {
    const [a, b] = names();
    view.querySelector('.players')!.innerHTML = [a, b].map((n, i) => `<div class="pl ${g.turn === i + 1 && !g.over ? 'active' : ''}"><b class="m${i + 1}">${i ? 'O' : 'X'}</b><span>${esc(n)}</span></div>`).join('');
    const shown = viewIndex >= 0 ? (ult ? Ultimate.from(g.history.slice(0, viewIndex)) : replayClassic(g.history.slice(0, viewIndex))) : g;
    (boardView as UltimateView).render(shown as Ultimate, { animateLast: animate && viewIndex < 0, interactive: viewIndex < 0 && myTurn() && !busy, hint });
  };

  const startClock = () => {
    clearInterval(clockTimer);
    const secs = clockSetting();
    if (!secs || g.over || !myTurn() || opts.mode === 'daily' || opts.mode === 'replay') return (clockEl.hidden = true);
    let left = secs;
    clockEl.hidden = false;
    clockEl.textContent = `⏱ ${left}s`;
    clockTimer = window.setInterval(() => {
      left--;
      clockEl.textContent = `⏱ ${left}s`;
      clockEl.classList.toggle('low', left <= 3);
      if (left <= 3 && left > 0) sfx.tick();
      if (left <= 0) {
        clearInterval(clockTimer);
        const legal = g.legal();
        toast('Time! A random move was played.');
        void human(legal[Math.floor(Math.random() * legal.length)], true);
      }
    }, 1000);
  };

  async function apply(i: number): Promise<boolean> {
    if (!(g as Ultimate).play(i)) return false;
    hint = null;
    scribble();
    render(true);
    if (ult && !g.over && (g as Ultimate).next >= 0) (boardView as UltimateView).showSend(i, (g as Ultimate).next);
    return true;
  }

  async function human(i: number, forced = false) {
    if ((busy && !forced) || !myTurn()) return;
    if (!g.legal().includes(i)) return sfx.error();
    clearInterval(clockTimer);
    if (opts.mode === 'online') online?.move(i);
    await apply(i);
    hooks.after?.(i);
    if (g.over) return finish();
    if (opts.mode === 'bot') await botTurn();
    else startClock();
    render();
  }

  async function botTurn() {
    if (g.over || g.turn === opts.me) return;
    busy = true;
    render();
    statusEl.innerHTML = '<span class="thinking">AI is thinking</span>';
    const t0 = performance.now();
    const move = ult ? (await engine.ultimate(g.history, opts.level as UltLevel)).move : await engine.classic(g.history, opts.level as ClassicLevel);
    await wait(Math.max(0, 500 - (performance.now() - t0)));
    statusEl.textContent = '';
    busy = false;
    await apply(move);
    if (g.over) return finish();
    startClock();
    render();
  }

  function finish() {
    clearInterval(clockTimer);
    clockEl.hidden = true;
    render();
    const [a, b] = names();
    let result: Stat['result'] = 'draw';
    if (g.winner) result = opts.mode === 'local' ? 'win' : g.winner === opts.me ? 'win' : 'loss';
    statusEl.innerHTML = g.draw ? 'Draw.' : `<b>${esc(g.winner === 1 ? a : b)}</b> win${g.winner && (g.winner === 1 ? a : b) === 'You' ? '' : 's'}!`;
    if (result === 'win') sfx.win();
    else if (result === 'loss') sfx.lose();
    else sfx.draw();
    if (opts.mode !== 'daily' && opts.mode !== 'replay') record({ mode: `${opts.kind}-${opts.mode}`, level: opts.level, result, moves: g.history.length, at: Date.now() });
    hooks.finish?.();
    if (opts.mode === 'daily') return;
    actions.innerHTML = `${opts.mode === 'online' ? '<button class="btn btn-primary" data-a="rematch">Rematch</button>' : '<button class="btn btn-primary" data-a="again">Play again</button>'}
      ${ult ? '<button class="btn" data-a="share">Share this game</button>' : ''}<a class="btn btn-ghost" href="#/">Menu</a>`;
    showHistory();
  }

  function showHistory() {
    if (!ult || !g.history.length) return;
    const box = view.querySelector<HTMLElement>('.history-box')!;
    box.hidden = false;
    const scrub = box.querySelector<HTMLInputElement>('.scrub')!;
    scrub.max = String(g.history.length);
    scrub.value = String(g.history.length);
    const label = box.querySelector<HTMLElement>('.scrub-label')!;
    const upd = () => {
      const k = Number(scrub.value);
      viewIndex = k === g.history.length ? -1 : k;
      label.textContent = `Move ${k} of ${g.history.length}`;
      render();
    };
    scrub.oninput = upd;
    upd();
  }

  actions.addEventListener('click', async (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'again') {
      await ads.showMidgame();
      if (opts.mode === 'bot') location.hash = `#/${ult ? 'u' : 'c'}/bot/${opts.level}?first=${opts.me === 1 ? 2 : 1}&n=${Date.now()}`;
      else start();
    }
    if (a === 'rematch') {
      online?.rematch();
      statusEl.textContent = 'Rematch requested…';
    }
    if (a === 'share') {
      const url = `${location.origin}${location.pathname}#/replay?m=${encodeMoves(g.history)}`;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) void navigator.share({ url, title: 'Ultimate Tic-Tac-Toe game' }).catch(() => {});
      else void navigator.clipboard.writeText(url).then(() => toast('Link to this game copied'));
    }
    if (a === 'hint' && myTurn() && !busy) {
      statusEl.innerHTML = '<span class="thinking">Looking for a good move</span>';
      hint = ult ? (await engine.ultimate(g.history, 'hard')).move : await engine.classic(g.history, 'perfect');
      statusEl.textContent = 'Suggested move highlighted.';
      render();
    }
    if (a === 'undo' && !busy && g.history.length) {
      const h = g.history.slice(0, opts.mode === 'bot' ? -2 : -1);
      start(h);
    }
  });

  function start(moves: number[] = opts.start ?? []) {
    g = ult ? Ultimate.from(moves) : replayClassic(moves);
    viewIndex = -1;
    hint = null;
    statusEl.textContent = '';
    view.querySelector<HTMLElement>('.history-box')!.hidden = true;
    if (opts.mode === 'bot' || opts.mode === 'local')
      actions.innerHTML = `<button class="btn" data-a="hint">Hint</button><button class="btn" data-a="undo">Undo</button><a class="btn btn-ghost" href="#/">Menu</a>`;
    render();
    if (opts.mode === 'bot' && g.turn !== opts.me) void botTurn();
    else startClock();
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === 'h' || e.key === 'H') actions.querySelector<HTMLElement>('[data-a="hint"]')?.click();
  };
  window.addEventListener('keydown', onKey);
  const prevCleanup = cleanup;
  cleanup = () => {
    prevCleanup?.();
    clearInterval(clockTimer);
    window.removeEventListener('keydown', onKey);
    online?.leave();
  };

  const hooks: { after?: (i: number) => void; finish?: () => void } = {};
  return {
    start,
    hooks,
    statusEl,
    actions,
    extra,
    get game() {
      return g;
    },
    apply,
    render,
    finish,
    showHistory,
    setOnline: (s: OnlineSession) => (online = s),
    remote: async (i: number) => {
      if (g.over || g.turn === opts.me || !g.legal().includes(i)) return;
      await apply(i);
      if (g.over) finish();
      else render();
    },
    view: boardView,
  };
}

function replayClassic(moves: number[]): Classic {
  const c = new Classic();
  for (const m of moves) c.play(m);
  return c;
}

// ================================================================ routes
function botGame(kind: Kind, level: string, params: URLSearchParams) {
  const me = (params.get('first') === '2' ? 2 : 1) as 1 | 2;
  document.title = kind === 'ult' ? `Ultimate Tic-Tac-Toe vs AI (${level})` : `Tic-Tac-Toe vs AI (${level})`;
  const s = play({ kind, mode: 'bot', level: level as UltLevel, me });
  s.start();
  if (kind === 'ult' && !store.get('ttt:tutorial-seen', false)) tutorial();
}

function tutorial(standalone = false) {
  const steps = [
    ['Nine boards in one', 'Each small board is an ordinary game of tic-tac-toe. Win three in a row inside it and the board is yours.'],
    ['You choose where they play', 'The cell you pick sends your opponent to the matching small board — top-right cell → top-right board. The glowing board is where you must play.'],
    ['Win the big board', 'Capture three small boards in a row. If you’re sent to a finished board, you may play anywhere.'],
  ];
  let k = 0;
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  const paint = () => {
    back.innerHTML = `<div class="modal card tut" role="dialog" aria-modal="true" aria-labelledby="tut-h"><p class="muted">Step ${k + 1} of 3</p><h2 id="tut-h">${steps[k][0]}</h2><div class="tut-fig tut-${k}" aria-hidden="true">${tutFigure(k)}</div><p>${steps[k][1]}</p><div class="row"><button class="btn btn-primary" data-n>${k < 2 ? 'Next' : 'Let’s play'}</button><button class="btn btn-ghost" data-x>Skip</button></div></div>`;
    back.querySelector<HTMLElement>('[data-n]')!.focus();
  };
  const close = () => {
    store.set('ttt:tutorial-seen', true);
    back.remove();
    if (standalone) location.hash = '#/u/bot/easy';
  };
  back.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-n]')) {
      if (k < 2) {
        k++;
        paint();
      } else close();
    } else if (t.closest('[data-x]')) close();
  });
  back.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  document.body.append(back);
  paint();
}

function tutFigure(k: number): string {
  const grid = (hl: number[], marks: Record<number, string> = {}) =>
    `<div class="mini">${Array.from({ length: 9 }, (_, b) => `<div class="mb ${hl.includes(b) ? 'on' : ''}">${Array.from({ length: 9 }, (_, c) => `<i>${marks[b * 9 + c] ?? ''}</i>`).join('')}</div>`).join('')}</div>`;
  if (k === 0) return grid([4], { 36: 'X', 40: 'X', 44: 'X', 39: 'O' });
  if (k === 1) return grid([2], { 2: 'X' });
  return grid([0, 4, 8], {});
}

async function daily() {
  document.title = `Ultimate Tic-Tac-Toe daily puzzle — ${todayKey()}`;
  view.innerHTML = '<p class="loading">Finding today’s puzzle and proving it has exactly one winning move…</p>';
  let puzzle: Puzzle;
  try {
    puzzle = await engine.daily(todayKey());
  } catch {
    view.innerHTML = '<p class="loading">Couldn’t build today’s puzzle. Try again later.</p>';
    return;
  }
  const me = (puzzle.moves.length % 2 === 0 ? 1 : 2) as 1 | 2;
  const s = play({ kind: 'ult', mode: 'daily', me, start: puzzle.moves });
  let tries = store.get<{ d: string; n: number }>('ttt:daily-tries', { d: '', n: 0 });
  if (tries.d !== puzzle.dateKey) tries = { d: puzzle.dateKey, n: 0 };
  let mine = 0;
  const intro = () => (s.statusEl.innerHTML = `<b>You are ${me === 1 ? 'X' : 'O'}. Win in ${puzzle.winIn}.</b> Exactly one move forces a win; the defender plays its best reply.`);
  const reset = () => {
    mine = 0;
    s.start(puzzle.moves);
    intro();
    s.actions.innerHTML = `<button class="btn" data-r>Restart</button><button class="btn" data-h>Show a hint</button>`;
  };
  s.actions.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-r]')) reset();
    if (t.closest('[data-h]') && (await ads.showRewarded())) toast(`Hint: play in board ${Math.floor(puzzle.solution / 9) + 1}.`, 4000);
  });
  s.hooks.after = async () => {
    mine++;
    const g = s.game as Ultimate;
    if (g.over) return; // a win is handled in finish()
    const remaining = puzzle.winIn - mine; // own moves left to force the win
    const defence = await engine.defend(g.history);
    const after = g.clone();
    after.play(defence);
    // After the defender's best reply we must still force a win within 2·remaining − 1 plies.
    const still = remaining > 0 && (after.over ? after.winner === me : (await engine.check(after.history, 2 * remaining - 1)).length > 0);
    if (!still) {
      tries.n++;
      store.set('ttt:daily-tries', tries);
      s.statusEl.textContent = 'That lets the defender off the hook. Try again!';
      sfx.error();
      await wait(1500);
      return reset();
    }
    await wait(300);
    await s.apply(defence);
    s.render();
  };
  s.hooks.finish = () => {
    const g = s.game as Ultimate;
    if (g.winner !== me) return;
    tries.n++;
    store.set('ttt:daily-tries', tries);
    store.set('ttt:daily-done', puzzle.dateKey);
    const hist = store.get<string[]>('ttt:daily-history', []);
    if (!hist.includes(puzzle.dateKey)) store.set('ttt:daily-history', [...hist, puzzle.dateKey]);
    reportProgress(GAME_ID, { dailyDone: puzzle.dateKey, streak: dailyStreak() });
    s.statusEl.innerHTML = `<b>Solved</b> in ${tries.n} ${tries.n === 1 ? 'try' : 'tries'}! 🔥 ${dailyStreak()}`;
    s.actions.innerHTML = `<button class="btn btn-primary" data-share>Share</button><a class="btn btn-ghost" href="#/">Menu</a>`;
    s.actions.querySelector('[data-share]')!.addEventListener('click', () => {
      const text = `Ultimate Tic-Tac-Toe daily ${puzzle.dateKey} — solved in ${tries.n} ${tries.n === 1 ? 'try' : 'tries'} 🔥${dailyStreak()}\n${location.origin}${location.pathname}#/u/daily`;
      void navigator.clipboard.writeText(text).then(() => toast('Copied'));
    });
  };
  reset();
}

async function onlineGame(params: URLSearchParams) {
  document.title = 'Ultimate Tic-Tac-Toe online';
  const code = params.get('room');
  view.innerHTML = `<section class="section card lobby">
    <h1>Play a friend</h1>
    <button class="btn btn-primary" id="create">Create a game</button>
    <form class="row" id="join"><label>Or join with a code <input id="code" maxlength="6" value="${esc(code ?? '')}" placeholder="ABCDE"></label><button class="btn">Join</button></form>
    <div id="share" hidden><p>Send this link — the game starts when your friend opens it:</p><div class="row"><input id="link" readonly><button class="btn btn-sm" id="copy">Copy</button></div></div>
    <p class="muted">Peer-to-peer: your browsers connect directly. Nothing is stored.</p></section>`;
  const go = async (mode: 'create' | 'join', c: string | null) => {
    let s: ReturnType<typeof play> | null = null;
    try {
      const session = await peerSession(mode, c, 'Player', {
        waiting: (room) => {
          const box = view.querySelector<HTMLElement>('#share')!;
          box.hidden = false;
          const url = new URL(location.href);
          url.hash = `#/u/online?room=${room}`;
          view.querySelector<HTMLInputElement>('#link')!.value = url.toString();
          view.querySelector('#copy')!.addEventListener('click', () => void navigator.clipboard.writeText(url.toString()).then(() => toast('Link copied')));
        },
        start: ({ me, rematch }) => {
          s = play({ kind: 'ult', mode: 'online', me });
          s.setOnline(session);
          s.start();
          s.statusEl.textContent = `${rematch ? 'Rematch! ' : 'Connected. '}You are ${me === 1 ? 'X — you move first' : 'O'}.`;
          sfx.win();
        },
        move: (i) => void s?.remote(i),
        chat: (t) => toast(t),
        opponentLeft: () => toast('Your friend left.', 4000),
        rematchOffered: () => toast('Your friend wants a rematch.', 4000),
        error: (m) => toast(m, 5000),
      });
      const prev = cleanup;
      cleanup = () => {
        prev?.();
        session.leave();
      };
    } catch (e) {
      toast((e as Error).message, 5000);
    }
  };
  view.querySelector('#create')!.addEventListener('click', () => void go('create', null));
  view.querySelector('#join')!.addEventListener('submit', (e) => {
    e.preventDefault();
    void go('join', view.querySelector<HTMLInputElement>('#code')!.value.trim());
  });
  if (code) void go('join', code);
}

function replay(params: URLSearchParams) {
  const moves = decodeMoves(params.get('m') ?? '');
  try {
    Ultimate.from(moves);
  } catch {
    toast('That game link is broken.');
    location.hash = '#/';
    return;
  }
  document.title = 'Ultimate Tic-Tac-Toe — shared game';
  const s = play({ kind: 'ult', mode: 'replay', me: 1, start: moves });
  s.start(moves);
  s.statusEl.textContent = `A shared game, ${moves.length} moves. Drag the slider to replay it.`;
  s.actions.innerHTML = '<a class="btn btn-primary" href="#/u/bot/medium">Play your own</a>';
  s.showHistory();
}

function statsPage() {
  document.title = 'Ultimate Tic-Tac-Toe — your stats';
  const s = stats();
  const rows = (Object.keys(LEVELS) as UltLevel[]).map((l) => {
    const sub = s.filter((x) => x.mode === 'ult-bot' && x.level === l);
    const w = sub.filter((x) => x.result === 'win').length;
    return `<tr><td>${LEVELS[l].name}</td><td class="tabular">${sub.length}</td><td class="tabular">${sub.length ? Math.round((100 * w) / sub.length) + '%' : '–'}</td><td class="tabular">${sub.length ? Math.round(sub.reduce((a, x) => a + x.moves, 0) / sub.length) : '–'}</td></tr>`;
  });
  view.innerHTML = `<section class="section"><h1>Your stats</h1>
    <table class="tbl"><thead><tr><th>Ultimate vs AI</th><th>Games</th><th>Win rate</th><th>Avg moves</th></tr></thead><tbody>${rows.join('')}</tbody></table>
    <p class="muted tabular">All modes: ${s.length} games · ${s.filter((x) => x.result === 'win').length} wins · ${s.filter((x) => x.result === 'draw').length} draws · daily streak 🔥 ${dailyStreak()}</p></section>`;
}

async function route() {
  cleanup?.();
  cleanup = null;
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  const [path, query] = location.hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query);
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/u\/bot\/(easy|medium|hard|insane)$/))) botGame('ult', m[1], params);
  else if ((m = path.match(/^\/c\/bot\/(easy|medium|perfect)$/))) botGame('classic', m[1], params);
  else if (path === '/u/local') play({ kind: 'ult', mode: 'local' }).start();
  else if (path === '/c/local') play({ kind: 'classic', mode: 'local' }).start();
  else if (path === '/u/daily') await daily();
  else if (path === '/u/online') await onlineGame(params);
  else if (path === '/replay') replay(params);
  else if (path === '/stats') statsPage();
  else if (path === '/tutorial') {
    menu();
    tutorial(true);
  } else menu();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => void route());
void route();
