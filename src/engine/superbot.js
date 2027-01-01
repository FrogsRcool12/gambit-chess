// Super Move Bot: a search that plays by Supermove Chess rules.
// It searches real engine actions (normal moves, supermoves, dismounts, pass)
// and scores positions with material, piece squares, elixir and curses.

import {
  ABILITIES,
  applyAction,
  fileOf,
  getActions,
  rankOf,
  teleportDests,
} from './superchess/index.js';
import { LEVELS } from './levels.js';

const MATE = 1000000;
const TIMEOUT = Symbol('search-timeout');
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900 };
const ELIXIR_CP = 16;
const CURSE_CP = 25;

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
    let value = VAL[p.type] + PST[p.type][index];
    if (p.type === 'n' && p.mounted) value += 100;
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
      else score += 10 * VAL[target.type] - (VAL[mover?.type] ?? 0) / 10;
      if (target.mounted) score += 800;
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
  if (state.outcome) return -(MATE - ply);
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

/**
 * Pick an action for the side to move. Returns null when the game is over,
 * {kind:'pass'} when no action exists, otherwise a plain action object.
 */
export function chooseAction(state, levelId = 'club') {
  const config = LEVELS[levelId] ?? LEVELS.club;
  if (!state || state.outcome) return null;
  const raw = getActions(state);
  if (raw.length === 0) return { kind: 'pass' };

  const ctx = { deadline: performance.now() + config.timeMs, nodes: 0, rng: Math.random };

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
  let completedDepth = 0;

  for (let depth = 1; depth <= config.maxDepth; depth += 1) {
    try {
      let alpha = -Infinity;
      let localBest = orderedRoot[0];
      let localScore = -Infinity;
      const scored = [];
      for (const entry of orderedRoot) {
        let score;
        if (entry.chance) {
          let sum = 0;
          for (const act of entry.chance) {
            const next = applyAction(state, act, ctx.rng);
            sum += -negamax(next, depth - 1, -Infinity, Infinity, 1, ctx);
          }
          score = sum / Math.max(1, entry.chance.length);
        } else {
          const next = applyAction(state, entry.action, ctx.rng);
          score = -negamax(next, depth - 1, -Infinity, -alpha, 1, ctx);
        }
        scored.push({ entry, score, priority: entry.priority });
        if (score > localScore) {
          localScore = score;
          localBest = entry;
        }
        if (score > alpha) alpha = score;
      }
      scored.sort((a, b) => b.score - a.score);
      orderedRoot = scored.map((s) => ({ ...s.entry, priority: s.priority }));
      bestEntry = localBest;
      bestScore = localScore;
      completedDepth = depth;
      if (Math.abs(bestScore) > MATE - 200) break;
      if (performance.now() > ctx.deadline) break;
    } catch (error) {
      if (error !== TIMEOUT) throw error;
      break;
    }
  }

  let chosen = bestEntry;
  const canBlunder =
    config.blunderChance > 0 &&
    Math.abs(bestScore) < MATE - 200 &&
    orderedRoot.length > 1 &&
    Math.random() < config.blunderChance;
  if (canBlunder) {
    const pool = orderedRoot.slice(1, Math.min(3, orderedRoot.length));
    chosen = pool[Math.floor(Math.random() * pool.length)];
  }
  if (chosen.chance) return { ...chosen.action };
  void completedDepth;
  return { ...chosen.action };
}

export const BOT_ABILITY_NAMES = ABILITIES;
