// Arcade kit — shared runtime for every game: themes, global mute, synth sounds,
// toasts, hub bar and the cross-game progress record the arcade home page reads.
// All games are served from krish2248.github.io, so localStorage is shared.

export const HUB_URL = 'https://krish2248.github.io/arcade/';
export type HubTheme = 'light' | 'neon' | 'paper' | 'terminal';
export const HUB_THEMES: { id: string; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'neon', label: 'Neon' },
  { id: 'paper', label: 'Paper' },
  { id: 'terminal', label: 'Terminal' },
];

const THEME_KEY = 'arcade:theme';
const MUTE_KEY = 'arcade:muted';
const VOLUME_KEY = 'arcade:volume';

export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode / quota — game still works */
    }
  },
};

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Themes ----------
type ThemeListener = (theme: string) => void;
const themeListeners = new Set<ThemeListener>();

/** Per-game theme key so a game's own themes (e.g. LCARS) don't leak into other games,
 *  while hub themes stay shared. */
export function initTheme(gameId: string, fallback = 'neon'): string {
  const own = store.get<string | null>(`${gameId}:theme`, null);
  const theme = own ?? store.get<string>(THEME_KEY, fallback);
  document.documentElement.dataset.theme = theme;
  return theme;
}

export function setTheme(gameId: string, theme: string): void {
  document.documentElement.dataset.theme = theme;
  store.set(`${gameId}:theme`, theme);
  if (HUB_THEMES.some((t) => t.id === theme)) store.set(THEME_KEY, theme);
  themeListeners.forEach((fn) => fn(theme));
}

export const onThemeChange = (fn: ThemeListener): (() => void) => {
  themeListeners.add(fn);
  return () => themeListeners.delete(fn);
};

export const currentTheme = (): string => document.documentElement.dataset.theme ?? 'light';

// ---------- Sound (WebAudio synth — no audio files to 404) ----------
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export const isMuted = (): boolean => store.get<boolean>(MUTE_KEY, false);
export const getVolume = (): number => store.get<number>(VOLUME_KEY, 0.7);

export function setMuted(m: boolean): void {
  store.set(MUTE_KEY, m);
  if (master) master.gain.value = m ? 0 : getVolume();
}
export function setVolume(v: number): void {
  store.set(VOLUME_KEY, v);
  if (master && !isMuted()) master.gain.value = v;
}

export function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = isMuted() ? 0 : getVolume();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

export interface ToneOpts {
  freq: number;
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  slideTo?: number;
  delay?: number;
}

export function tone({ freq, dur = 0.12, type = 'sine', gain = 0.25, attack = 0.005, slideTo, delay = 0 }: ToneOpts): void {
  if (isMuted()) return;
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + delay;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Filtered noise burst — clacks, knocks, whooshes, dice. */
export function noise({ dur = 0.08, gain = 0.3, freq = 1800, q = 1, type = 'bandpass' as BiquadFilterType, delay = 0, slideTo }: { dur?: number; gain?: number; freq?: number; q?: number; type?: BiquadFilterType; delay?: number; slideTo?: number }): void {
  if (isMuted()) return;
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(a.ctx.sampleRate * dur));
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const f = a.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  f.Q.value = q;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.out);
  src.start(t0);
}

export const sfx = {
  click: () => tone({ freq: 880, dur: 0.05, type: 'triangle', gain: 0.12 }),
  hover: () => tone({ freq: 1320, dur: 0.03, type: 'sine', gain: 0.04 }),
  win: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, dur: 0.35, type: 'triangle', gain: 0.18, delay: i * 0.09 })),
  lose: () => [392, 349.23, 293.66].forEach((f, i) => tone({ freq: f, dur: 0.32, type: 'sawtooth', gain: 0.07, delay: i * 0.14 })),
  draw: () => [440, 440].forEach((f, i) => tone({ freq: f, dur: 0.15, type: 'square', gain: 0.06, delay: i * 0.16 })),
  tick: () => tone({ freq: 1200, dur: 0.03, type: 'square', gain: 0.05 }),
  whoosh: () => noise({ dur: 0.35, gain: 0.25, freq: 400, slideTo: 3000, q: 0.8 }),
  error: () => tone({ freq: 180, dur: 0.15, type: 'square', gain: 0.08 }),
};

// ---------- Toasts ----------
export function toast(message: string, ms = 2400): void {
  let host = document.querySelector<HTMLElement>('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  host.append(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- Hub bar ----------
export interface HubBarOpts {
  gameId: string;
  title: string;
  extraThemes?: { id: string; label: string }[];
  /** Hub theme ids this game does not offer. */
  hideHubThemes?: string[];
  onSettings?: () => void;
}

export function mountHubBar(target: HTMLElement, opts: HubBarOpts): HTMLElement {
  const bar = document.createElement('header');
  bar.className = 'hubbar';
  const themes = [...(opts.extraThemes ?? []), ...HUB_THEMES.filter((t) => !opts.hideHubThemes?.includes(t.id))];
  bar.innerHTML = `
    <a class="brand" href="${HUB_URL}" title="Back to Krish's Arcade">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="12.5" r="1.6" fill="currentColor"/><path d="M15 11h4M17 9v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      Arcade <small>/ ${opts.title}</small>
    </a>
    <span class="spacer"></span>
    <label class="sr-only" for="hub-theme">Theme</label>
    <select id="hub-theme">${themes.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}</select>
    <button class="btn btn-ghost btn-icon" id="hub-mute" aria-pressed="false" title="Mute (M)"></button>
    ${opts.onSettings ? '<button class="btn btn-ghost btn-icon" id="hub-settings" aria-label="Settings" title="Settings"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.4h-4L10.6 6a7 7 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7 7 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg></button>' : ''}
  `;
  target.prepend(bar);
  const sel = bar.querySelector<HTMLSelectElement>('#hub-theme')!;
  sel.value = currentTheme();
  if (!themes.some((t) => t.id === sel.value)) sel.value = themes[0].id;
  sel.addEventListener('change', () => setTheme(opts.gameId, sel.value));
  onThemeChange((t) => (sel.value = t));

  const mute = bar.querySelector<HTMLButtonElement>('#hub-mute')!;
  const paint = () => {
    const m = isMuted();
    mute.setAttribute('aria-pressed', String(m));
    mute.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
    mute.innerHTML = m
      ? '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6" stroke="currentColor" stroke-width="2"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  };
  paint();
  const toggle = () => {
    setMuted(!isMuted());
    paint();
    sfx.click();
  };
  mute.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && !e.ctrlKey && !e.metaKey) toggle();
  });
  bar.querySelector('#hub-settings')?.addEventListener('click', () => opts.onSettings?.());
  return bar;
}

// ---------- Cross-game progress (read by the arcade home page) ----------
export interface GameProgress {
  best?: string; // human-readable "your best" line
  played?: number;
  lastPlayed?: number;
  streak?: number;
  dailyDone?: string; // yyyy-mm-dd of last daily solved
  continueUrl?: string;
  continueLabel?: string;
}

export function reportProgress(gameId: string, patch: Partial<GameProgress>): void {
  const all = store.get<Record<string, GameProgress>>('arcade:progress', {});
  all[gameId] = { ...all[gameId], ...patch, lastPlayed: Date.now() };
  store.set('arcade:progress', all);
}

export const todayKey = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Deterministic PRNG (mulberry32) for daily puzzles and shareable seeds. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- Ads adapter (portal builds swap the implementation; no-op on own site) ----------
export interface Ads {
  showMidgame(): Promise<void>;
  showRewarded(): Promise<boolean>;
}
export const ads: Ads = {
  async showMidgame() {},
  async showRewarded() {
    return true;
  },
};
export function setAds(impl: Ads): void {
  ads.showMidgame = impl.showMidgame;
  ads.showRewarded = impl.showRewarded;
}
