// Divine Intervention helper: asks a real Stockfish build (UCI over a web
// worker loaded from a public CDN) for a standard-chess move idea.
// If Stockfish cannot be loaded or cannot answer, callers get null and the
// ability stays disabled without spending elixir.

import { FILES, fileOf, rankOf, idx, sqName } from './superchess/core.js';

const STOCKFISH_URLS = [
  'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
  'https://unpkg.com/stockfish.js@10.0.2/stockfish.js',
];

let session = null;
let loading = null;
let chain = Promise.resolve();

/** Standard chess FEN for the current board. Extra rules are ignored. */
export function stateToFen(state) {
  const rows = [];
  for (let r = 7; r >= 0; r -= 1) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f += 1) {
      const p = state.board[idx(f, r)];
      if (!p) {
        empty += 1;
        continue;
      }
      if (empty) {
        row += empty;
        empty = 0;
      }
      row += p.color === 'w' ? p.type.toUpperCase() : p.type;
    }
    if (empty) row += empty;
    rows.push(row);
  }
  let castling = '';
  const kingE1 = state.board[idx(4, 0)];
  if (kingE1 && kingE1.color === 'w' && kingE1.type === 'k' && !kingE1.moved) {
    const rk = state.board[idx(7, 0)];
    const rq = state.board[idx(0, 0)];
    if (rk && rk.color === 'w' && rk.type === 'r' && !rk.moved) castling += 'K';
    if (rq && rq.color === 'w' && rq.type === 'r' && !rq.moved) castling += 'Q';
  }
  const kingE8 = state.board[idx(4, 7)];
  if (kingE8 && kingE8.color === 'b' && kingE8.type === 'k' && !kingE8.moved) {
    const rk = state.board[idx(7, 7)];
    const rq = state.board[idx(0, 7)];
    if (rk && rk.color === 'b' && rk.type === 'r' && !rk.moved) castling += 'k';
    if (rq && rq.color === 'b' && rq.type === 'r' && !rq.moved) castling += 'q';
  }
  const ep = state.epTarget != null ? sqName(state.epTarget) : '-';
  const fullmove = Math.max(1, Math.ceil(state.moveNo / 2));
  return `${rows.join('/')} ${state.turn} ${castling || '-'} ${ep} 0 ${fullmove}`;
}

function resetSession() {
  try {
    session?.worker?.terminate();
  } catch {
    /* ignore */
  }
  session = null;
  loading = null;
}

function spawnSession(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/javascript' }));
  const worker = new Worker(url);
  let waiters = [];
  worker.onmessage = (event) => {
    const raw = event.data;
    const textOut = typeof raw === 'string' ? raw : String(raw?.line ?? raw ?? '');
    for (const line of textOut.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      for (let i = waiters.length - 1; i >= 0; i -= 1) {
        if (waiters[i].test(trimmed)) {
          const waiter = waiters[i];
          waiters.splice(i, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(trimmed);
        }
      }
    }
  };
  worker.onerror = () => resetSession();
  return {
    worker,
    send(cmd) {
      worker.postMessage(cmd);
    },
    wait(test, ms) {
      return new Promise((resolve, reject) => {
        const waiter = { test, resolve, timer: null };
        waiter.timer = setTimeout(() => {
          waiters = waiters.filter((w) => w !== waiter);
          reject(new Error('Stockfish timed out'));
        }, ms);
        waiters.push(waiter);
      });
    },
  };
}

async function ensureSession() {
  if (session) return session;
  if (loading) return loading;
  loading = (async () => {
    let code = null;
    for (const url of STOCKFISH_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const text = await res.text();
        if (text && text.length > 100000) {
          code = text;
          break;
        }
      } catch {
        /* try the next mirror */
      }
    }
    if (!code) throw new Error('Stockfish is not reachable');
    const created = spawnSession(code);
    created.send('uci');
    await created.wait((line) => line.includes('uciok'), 9000);
    created.send('setoption name Hash value 8');
    created.send('isready');
    await created.wait((line) => line === 'readyok', 9000);
    session = created;
    loading = null;
    return session;
  })().catch((error) => {
    loading = null;
    session = null;
    throw error;
  });
  return loading;
}

/** True when Stockfish is loaded and ready. */
export async function probeAdvisor() {
  try {
    await ensureSession();
    return true;
  } catch {
    return false;
  }
}

function enqueue(task) {
  const run = chain.then(task, task);
  chain = run.catch(() => null);
  return run;
}

/**
 * Ask Stockfish for a move in the standard-chess reading of this position.
 * Resolves to {from, to, promotion?, uci} or null.
 */
export function getRecommendation(state, { depth = 8, movetime = 400 } = {}) {
  const fen = stateToFen(state);
  return enqueue(async () => {
    try {
      const active = await ensureSession();
      active.send(`position fen ${fen}`);
      active.send(`go depth ${depth} movetime ${movetime}`);
      const line = await active.wait((l) => l.startsWith('bestmove'), 7000);
      const best = line.split(/\s+/)[1];
      if (!best || best === '(none)' || best === '0000' || best.length < 4) return null;
      const fromFile = FILES.indexOf(best[0]);
      const fromRank = Number(best[1]) - 1;
      const toFile = FILES.indexOf(best[2]);
      const toRank = Number(best[3]) - 1;
      if (fromFile < 0 || toFile < 0 || !(fromRank >= 0 && fromRank < 8) || !(toRank >= 0 && toRank < 8)) {
        return null;
      }
      return {
        from: idx(fromFile, fromRank),
        to: idx(toFile, toRank),
        promotion: best[4] || undefined,
        uci: best,
      };
    } catch {
      resetSession();
      return null;
    }
  }).catch(() => null);
}

export { fileOf, rankOf };
