import { Chess } from 'chess.js';
import { LEVELS } from './levels.js';

const MATE = 100000;
const TIMEOUT = Symbol('search-timeout');
const QUIESCENCE_DEPTH = 4;

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Piece-square tables, written from rank 8 to rank 1 for White.
const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MIDDLE = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const KING_END = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const TABLES = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
};

function tick(ctx) {
  ctx.nodes += 1;
  if ((ctx.nodes & 127) === 0 && performance.now() > ctx.deadline) {
    throw TIMEOUT;
  }
}

/** Static evaluation in centipawns, from White's point of view. */
function evaluate(game) {
  const board = game.board();
  let phaseMaterial = 0;

  for (const row of board) {
    for (const piece of row) {
      if (piece && piece.type !== 'p' && piece.type !== 'k') {
        phaseMaterial += VALUE[piece.type];
      }
    }
  }

  const endgame = phaseMaterial <= 2400;
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;

      const table =
        piece.type === 'k'
          ? endgame
            ? KING_END
            : KING_MIDDLE
          : TABLES[piece.type];
      const index = piece.color === 'w' ? row * 8 + col : (7 - row) * 8 + col;
      const value = VALUE[piece.type] + table[index];

      if (piece.color === 'w') {
        score += value;
        if (piece.type === 'b') whiteBishops += 1;
      } else {
        score -= value;
        if (piece.type === 'b') blackBishops += 1;
      }
    }
  }

  if (whiteBishops >= 2) score += 28;
  if (blackBishops >= 2) score -= 28;

  return score;
}

function sideScore(game) {
  const whiteScore = evaluate(game);
  return game.turn() === 'w' ? whiteScore : -whiteScore;
}

function movePriority(move) {
  let score = 0;
  if (move.captured) {
    score += 10 * (VALUE[move.captured] ?? 0) - (VALUE[move.piece] ?? 0) / 10;
  }
  if (move.promotion) score += VALUE[move.promotion] ?? 0;
  if (move.san.includes('+')) score += 30;
  return score;
}

function ordered(moves) {
  return moves
    .map((move) => ({ move, priority: movePriority(move) }))
    .sort((a, b) => b.priority - a.priority)
    .map((entry) => entry.move);
}

function applyMove(game, move) {
  return game.move({ from: move.from, to: move.to, promotion: move.promotion });
}

function quiescence(game, alpha, beta, ply, qdepth, ctx) {
  tick(ctx);

  const inCheck = game.inCheck();
  if (inCheck && qdepth < -QUIESCENCE_DEPTH) {
    return sideScore(game);
  }

  let best;
  let moves;

  if (inCheck) {
    best = -Infinity;
    moves = ordered(game.moves({ verbose: true }));
    if (moves.length === 0) return -(MATE - ply);
  } else {
    const standPat = sideScore(game);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    best = standPat;

    if (qdepth <= 0) return best;

    moves = ordered(
      game
        .moves({ verbose: true })
        .filter((move) => move.captured || move.promotion),
    );
  }

  for (const move of moves) {
    applyMove(game, move);
    const score = -quiescence(game, -beta, -alpha, ply + 1, qdepth - 1, ctx);
    game.undo();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

function negamax(game, depth, alpha, beta, ply, ctx) {
  tick(ctx);

  const moves = ordered(game.moves({ verbose: true }));
  if (moves.length === 0) {
    return game.inCheck() ? -(MATE - ply) : 0;
  }
  if (depth <= 0) {
    return quiescence(game, alpha, beta, ply, QUIESCENCE_DEPTH, ctx);
  }

  let best = -Infinity;
  for (const move of moves) {
    applyMove(game, move);
    const score = -negamax(game, depth - 1, -beta, -alpha, ply + 1, ctx);
    game.undo();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

/**
 * Pick a move for the side to move in `fen`.
 * Returns null when the game is already over.
 */
export function chooseMove(fen, levelId = 'club') {
  const config = LEVELS[levelId] ?? LEVELS.club;
  const game = new Chess(fen);
  const rootMoves = game.moves({ verbose: true });
  if (rootMoves.length === 0) return null;

  if (rootMoves.length === 1) {
    const only = rootMoves[0];
    return {
      move: { from: only.from, to: only.to, promotion: only.promotion },
      san: only.san,
      score: 0,
      depth: 1,
      nodes: 1,
      elapsedMs: 0,
    };
  }

  const startedAt = performance.now();
  const ctx = { deadline: startedAt + config.timeMs, nodes: 0 };
  let candidates = ordered(rootMoves);
  let bestMove = candidates[0];
  let bestScore = -Infinity;
  let completedDepth = 0;

  for (let depth = 1; depth <= config.maxDepth; depth += 1) {
    try {
      let alpha = -Infinity;
      let localBest = candidates[0];
      let localScore = -Infinity;
      const scored = [];

      for (const move of candidates) {
        applyMove(game, move);
        const score = -negamax(game, depth - 1, -Infinity, -alpha, 1, ctx);
        game.undo();

        scored.push({ move, score });
        if (score > localScore) {
          localScore = score;
          localBest = move;
        }
        if (score > alpha) alpha = score;
      }

      scored.sort((a, b) => b.score - a.score);
      candidates = scored.map((entry) => entry.move);
      bestMove = localBest;
      bestScore = localScore;
      completedDepth = depth;

      if (Math.abs(bestScore) > MATE - 200) break;
      if (performance.now() > ctx.deadline) break;
    } catch (error) {
      if (error !== TIMEOUT) throw error;
      break;
    }
  }

  // Casual players sometimes pick the second or third best move.
  const canBlunder =
    config.blunderChance > 0 &&
    Math.abs(bestScore) < MATE - 200 &&
    candidates.length > 1 &&
    Math.random() < config.blunderChance;

  if (canBlunder) {
    const pool = candidates.slice(1, Math.min(3, candidates.length));
    bestMove = pool[Math.floor(Math.random() * pool.length)];
  }

  return {
    move: {
      from: bestMove.from,
      to: bestMove.to,
      promotion: bestMove.promotion,
    },
    san: bestMove.san,
    score: bestScore,
    depth: completedDepth,
    nodes: ctx.nodes,
    elapsedMs: Math.round(performance.now() - startedAt),
  };
}
