// Online play: browser-to-browser WebRTC via the PeerJS broker (works on static hosting).
// Both sides validate every move against the rules, so a modified client can't play illegal moves.

export interface OnlineEvents {
  waiting(code: string): void;
  start(info: { me: 1 | 2; code: string; rematch: boolean; opponent: string }): void;
  move(col: number): void;
  chat(text: string, mine: boolean): void;
  opponentLeft(): void;
  rematchOffered(): void;
  timer?(player: 1 | 2, seconds: number): void;
  error(msg: string): void;
}

export interface OnlineSession {
  kind: 'p2p';
  move(col: number): void;
  chat(text: string): void;
  rematch(): void;
  leave(): void;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ALPHABET[b % ALPHABET.length]).join('');
const PREFIX = 'krish-uttt-v1-';

type Msg = { t: 'hello'; name: string; first: 1 | 2 } | { t: 'move'; n: number; col: number } | { t: 'chat'; text: string } | { t: 'rematch' } | { t: 'bye' };

export async function peerSession(mode: 'create' | 'join', code: string | null, name: string, ev: OnlineEvents): Promise<OnlineSession> {
  const { default: Peer } = await import('peerjs');
  const room = mode === 'create' ? makeCode() : (code ?? '').toUpperCase().trim();
  const peer = mode === 'create' ? new Peer(PREFIX + room, { debug: 0 }) : new Peer({ debug: 0 });
  type Conn = ReturnType<typeof peer.connect>;
  let conn: Conn | null = null;
  let me: 1 | 2 = mode === 'create' ? 1 : 2;
  let n = 0;
  let wantRematch = false;
  let theyWant = false;
  let firstNext: 1 | 2 = 1;
  const send = (m: Msg) => conn?.open && conn.send(m);

  const begin = (rematch: boolean, opponent: string) => {
    n = 0;
    wantRematch = theyWant = false;
    ev.start({ me, code: room, rematch, opponent });
  };

  const wire = (c: Conn) => {
    conn = c;
    c.on('open', () => {
      if (mode === 'create') {
        send({ t: 'hello', name, first: 1 });
      }
    });
    c.on('data', (raw) => {
      const m = raw as Msg;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        me = m.first === 1 ? 2 : 1;
        if (mode === 'join') send({ t: 'hello', name, first: 2 });
        begin(false, String(m.name).slice(0, 24));
      } else if (m.t === 'move' && Number.isInteger(m.col) && m.n === n) {
        n++;
        ev.move(m.col);
      } else if (m.t === 'chat') ev.chat(String(m.text).slice(0, 80), false);
      else if (m.t === 'rematch') {
        theyWant = true;
        if (wantRematch) swapAndBegin();
        else ev.rematchOffered();
      } else if (m.t === 'bye') ev.opponentLeft();
    });
    c.on('close', () => ev.opponentLeft());
  };

  const swapAndBegin = () => {
    firstNext = firstNext === 1 ? 2 : 1;
    // the host decides who starts: alternate every game
    me = mode === 'create' ? firstNext : ((3 - firstNext) as 1 | 2);
    begin(true, '');
  };

  await new Promise<void>((resolve, reject) => {
    peer.on('open', () => resolve());
    peer.on('error', (e: { type?: string; message?: string }) => {
      if (e.type === 'peer-unavailable') ev.error('No game with that code — check it, or ask your friend for a new link.');
      else if (e.type === 'unavailable-id') reject(new Error('Code collision — try again.'));
      else if (e.type === 'network' || e.type === 'server-error') ev.error('Lost the connection to the matchmaking service.');
      else reject(new Error(e.message ?? 'Connection failed'));
    });
  });

  if (mode === 'create') {
    ev.waiting(room);
    peer.on('connection', (c) => {
      if (conn?.open) return void c.on('open', () => c.close());
      wire(c);
    });
  } else wire(peer.connect(PREFIX + room, { reliable: true }));

  return {
    kind: 'p2p',
    move(col) {
      send({ t: 'move', n, col });
      n++;
    },
    chat(text) {
      send({ t: 'chat', text });
      ev.chat(text, true);
    },
    rematch() {
      wantRematch = true;
      send({ t: 'rematch' });
      if (theyWant) swapAndBegin();
    },
    leave() {
      send({ t: 'bye' });
      setTimeout(() => peer.destroy(), 150);
    },
  };
}
