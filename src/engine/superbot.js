// Super Move Bot: a search that plays by Supermove Chess rules.
// It searches real engine actions (normal moves, supermoves, dismounts, pass)
// and scores positions with material, piece squares, elixir and curses.

import {
  applyAction,
  fileOf,
  getActions,
  nameToSq,
  rankOf,
  teleportDests,
  unitValue,
} from './superchess/index.js';
import { LEVELS } from './levels.js';

const MATE = 1000000;
const TIMEOUT = Symbol('search-timeout');
const OPENING_PLIES = 8;
const OPENING_CHOICES = 3;
const OPENING_WEIGHTS = [3, 2, 1];
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900 };
const ELIXIR_CP = 16;
const CURSE_CP = 25;

// Opening book for the bot's first move as White and its first reply as Black.
// Squares are written as from+to, e.g. 'e2e4'.
const FIRST_MOVES = ['e2e4', 'd2d4', 'g1f3', 'c2c4', 'g2g3', 'b2b3', 'b1c3', 'e2e3', 'd2d3'];
const FIRST_REPLIES = {
  e4: ['e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5', 'd7d6', 'g8f6', 'b8c6'],
  d4: ['d7d5', 'g8f6', 'e7e6', 'c7c6', 'g7g6', 'd7d6', 'c7c5'],
  Nf3: ['d7d5', 'g8f6', 'c7c5', 'e7e6', 'd7d6', 'g7g6'],
  c4: ['e7e5', 'g8f6', 'e7e6', 'c7c5', 'g7g6', 'd7d5'],
  g3: ['d7d5', 'e7e5', 'g8f6', 'c7c5', 'e7e6'],
  b3: ['e7e5', 'd7d5', 'g8f6', 'c7c5', 'e7e6'],
  Nc3: ['d7d5', 'e7e5', 'g8f6', 'c7c5', 'e7e6'],
  e3: ['e7e5', 'd7d5', 'g8f6', 'c7c5'],
  d3: ['e7e5', 'd7d5', 'g8f6', 'c7c5'],
};
const GENERIC_REPLIES = ['e7e5', 'd7d5', 'g8f6', 'c7c5', 'e7e6', 'd7d6', 'b8c6'];

// Piece-square tables from White's side, rank 8 first.
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

/** Static evaluation in centipawns from White's point of view. */
export function evaluate(state) {
  let score = 0;
  let whiteKing = false;
  let blackKing = false;
  let cursedW = 0;
  let cursedB = 0;
  for (let sq = 0; sq < 64; sq += 1) {
    const p = state.board[sq];
    if (!p) continue;
    if (p.type === 'k') {
      if (p.color === 'w') whiteKing = true;
      else blackKing = true;
      continue;
    }
    const r = rankOf(sq);
    const f = fileOf(sq);
    const index = p.color === 'w' ? (7 - r) * 8 + f : r * 8 + f;
    // Combat strength comes from the piece type; the elixir worth follows the
    // real value table (promoted pieces are worth 1, a mounted pair 4).
    const value =
      VAL[p.type] + PST[p.type][index] + unitValue(p) * ELIXIR_CP;
    if (p.cursed) {
      if (p.color === 'w') cursedW += 1;
      else cursedB += 1;
    }
    if (p.mounted && p.mounted.cursed) {
      if (p.color === 'w') cursedW += 1;
      else cursedB += 1;
    }
    if (p.color === 'w') score += value;
    else score -= value;
  }
  if (!whiteKing) return -MATE;
  if (!blackKing) return MATE;
  score += (state.elixir.w - state.elixir.b) * ELIXIR_CP;
  score += (cursedB - cursedW) * CURSE_CP;
  return score;
}

const sideScore = (state) => (state.turn === 'w' ? evaluate(state) : -evaluate(state));

function actionPriority(state, action) {
  if (action.kind === 'move') {
    const mover = state.board[action.from];
    const target = state.board[action.to];
    let score = 0;
    if (target) {
      if (target.type === 'k') score += 1000000;
      else score += 10 * VAL[target.type] + 40 * unitValue(target) - (VAL[mover?.type] ?? 0) / 10;
    }
    if (action.promotion) score += 800;
    return score;
  }
  if (action.kind === 'dismount') return action.promotion ? 700 : 15;
  if (action.kind === 'pass') return -100;
  if (action.ability === 'queens-wrath') return 420;
  if (action.ability === 'royal-detonation') return 320;
  if (action.ability === 'ascension') return 340;
  if (action.ability === 'enemy-grapple') return 40;
  if (action.ability === 'curse-of-silence') return 30;
  return 12;
}

function ordered(state, actions) {
  return actions
    .map((action) => ({ action, priority: actionPriority(state, action) }))
    .sort((a, b) => b.priority - a.priority)
    .map((entry) => entry.action);
}

function negamax(state, depth, alpha, beta, ply, ctx) {
  ctx.nodes += 1;
  if ((ctx.nodes & 31) === 0 && performance.now() > ctx.deadline) throw TIMEOUT;
  if (state.outcome) {
    // A repetition draw is worth nothing; a captured king is the worst loss.
    return state.outcome.type === 'king-captured' ? -(MATE - ply) : 0;
  }
  if (depth <= 0) return sideScore(state);

  let actions = getActions(state).filter(
    (action) => !(action.ability === 'random-teleport' && action.target == null),
  );
  if (actions.length === 0) {
    const next = applyAction(state, { kind: 'pass' });
    return -negamax(next, depth - 1, -beta, -alpha, ply + 1, ctx);
  }
  actions = ordered(state, actions);

  let best = -Infinity;
  for (const action of actions) {
    const next = applyAction(state, action, ctx.rng);
    const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

/** First move from the opening book, or null when the game is past the book. */
function openingBook(state, raw, random) {
  if (state.elixir.w !== 0 || state.elixir.b !== 0) return null;
  let specs;
  if (state.history.length === 0 && state.moveNo === 1 && state.turn === 'w') {
    specs = FIRST_MOVES;
  } else if (state.history.length === 1 && state.moveNo === 2) {
    const first = state.history[0];
    if (first.kind !== 'move') return null;
    specs = FIRST_REPLIES[first.label] ?? GENERIC_REPLIES;
  } else {
    return null;
  }
  const legal = [];
  for (const spec of specs) {
    const from = nameToSq(spec.slice(0, 2));
    const to = nameToSq(spec.slice(2, 4));
    const action = raw.find(
      (item) => item.kind === 'move' && item.from === from && item.to === to && !item.promotion,
    );
    if (action) legal.push(action);
  }
  if (legal.length === 0) return null;
  return legal[Math.floor(random() * legal.length)];
}

/** Score of one root entry. With alpha = -Infinity the score is exact. */
function rootScore(state, entry, depth, alpha, ctx) {
  if (entry.chance) {
    let sum = 0;
    for (const act of entry.chance) {
      const next = applyAction(state, act, ctx.rng);
      sum += -negamax(next, depth - 1, -Infinity, -alpha, 1, ctx);
    }
    return sum / Math.max(1, entry.chance.length);
  }
  const next = applyAction(state, entry.action, ctx.rng);
  return -negamax(next, depth - 1, -Infinity, -alpha, 1, ctx);
}

/** Pick among the best opening moves: the top move gets weight 3, then 2, then 1. */
function chooseOpening(pool, random) {
  let total = 0;
  for (let i = 0; i < pool.length; i += 1) total += OPENING_WEIGHTS[i];
  let roll = random() * total;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= OPENING_WEIGHTS[i];
    if (roll < 0) return pool[i].entry;
  }
  return pool[0].entry;
}

/** Weighted pick among close moves: the best move has the most weight. */
function chooseFromPool(pool, bestScore, margin, random) {
  if (pool.length === 1) return pool[0].entry;
  let total = 0;
  for (const item of pool) total += margin - (bestScore - item.score) + 1;
  let roll = random() * total;
  for (const item of pool) {
    roll -= margin - (bestScore - item.score) + 1;
    if (roll < 0) return item.entry;
  }
  return pool[0].entry;
}

/**
 * Pick an action for the side to move. Returns null when the game is over,
 * {kind:'pass'} when no action exists, otherwise a plain action object.
 * `random` can be supplied for repeatable tests.
 */
export function chooseAction(state, levelId = 'club', random = Math.random) {
  const config = LEVELS[levelId] ?? LEVELS.club;
  if (!state || state.outcome) return null;
  const raw = getActions(state);
  if (raw.length === 0) return { kind: 'pass' };

  const booked = openingBook(state, raw, random);
  if (booked) return booked;

  const ctx = { deadline: performance.now() + config.timeMs, nodes: 0, rng: random };

  // Random Teleport is a chance move: its value is the average over squares.
  let orderedRoot = ordered(state, raw).map((action) => {
    if (action.ability === 'random-teleport' && action.target == null) {
      return {
        action,
        priority: 60,
        chance: teleportDests(state, action.from).map((d) => ({ ...action, target: d })),
      };
    }
    return { action, priority: actionPriority(state, action) };
  });
  orderedRoot.sort((a, b) => b.priority - a.priority);
  if (orderedRoot.length === 1) return orderedRoot[0].action;

  let bestEntry = orderedRoot[0];
  let bestScore = -Infinity;
  let ranked = null;
  const opening = state.history.length < OPENING_PLIES;
  const margin = Math.max(0, (opening ? config.openingMargin : config.moveMargin) ?? 0);

  // Root search with alpha cutoffs. A move that cannot beat the best one only
  // gets a quick bound; when that bound is within `margin` the move is searched
  // again with a full window so close moves get exact, fair scores.
  for (let depth = 1; depth <= config.maxDepth; depth += 1) {
    try {
      let alpha = -Infinity;
      let localBest = orderedRoot[0];
      const scored = [];
      for (const entry of orderedRoot) {
        let score;
        if (entry.chance) {
          score = rootScore(state, entry, depth, -Infinity, ctx);
        } else {
          score = rootScore(state, entry, depth, alpha, ctx);
          if (score <= alpha && score >= alpha - margin) {
            score = rootScore(state, entry, depth, -Infinity, ctx);
          }
        }
        scored.push({ entry, score });
        if (score > alpha) {
          alpha = score;
          localBest = entry;
        }
      }
      scored.sort((a, b) => b.score - a.score);
      orderedRoot = scored.map((item) => item.entry);
      ranked = scored;
      bestEntry = localBest;
      bestScore = alpha;
      if (Math.abs(bestScore) > MATE - 200) break;
      if (performance.now() > ctx.deadline) break;
    } catch (error) {
      if (error !== TIMEOUT) throw error;
      break;
    }
  }

  let chosen = bestEntry;
  const forced = Math.abs(bestScore) > MATE - 200;

  if (forced) {
    // Take a forced win or the longest defence. When several moves force the
    // same result, any of them is fine.
    const top = ranked ? ranked.filter((item) => item.score === bestScore) : [];
    if (top.length > 1) chosen = top[Math.floor(random() * top.length)].entry;
  } else if (ranked && ranked.length > 1) {
    if (opening) {
      // In the opening, give the top moves a fair chance as long as none of
      // them is far behind. This keeps the bot from repeating one line.
      const pool = ranked
        .slice(0, OPENING_CHOICES)
        .filter((item) => item.score >= bestScore - margin);
      if (pool.length > 1) chosen = chooseOpening(pool, random);
    } else if (margin > 0) {
      // Moves that score almost the same are all good. Pick one at random so
      // the bot does not repeat the same game every time.
      const pool = ranked.filter((item) => item.score >= bestScore - margin);
      chosen = chooseFromPool(pool, bestScore, margin, random);
    }
  }

  // Casual players sometimes pick the second or third best move.
  const canBlunder =
    config.blunderChance > 0 &&
    !forced &&
    ranked &&
    ranked.length > 1 &&
    random() < config.blunderChance;
  if (canBlunder) {
    const pool = ranked.slice(1, Math.min(3, ranked.length));
    chosen = pool[Math.floor(random() * pool.length)].entry;
  }
  return { ...chosen.action };
}
