export const PIECE_GLYPH = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export const PIECE_NAME = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

export const CAPTURE_POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const COLOR_NAME = { w: 'White', b: 'Black' };

export function otherColor(color) {
  return color === 'w' ? 'b' : 'w';
}

/**
 * Plain-data view of a Chess instance. React renders from this snapshot,
 * while the engine instance itself stays in a ref.
 */
export function makeSnapshot(game) {
  const history = game.history({ verbose: true });
  const board = game.board();
  const turn = game.turn();

  let outcome = null;
  if (game.isCheckmate()) {
    outcome = { type: 'checkmate', winner: otherColor(turn) };
  } else if (game.isStalemate()) {
    outcome = { type: 'stalemate' };
  } else if (game.isInsufficientMaterial()) {
    outcome = { type: 'draw', reason: 'insufficient' };
  } else if (game.isThreefoldRepetition()) {
    outcome = { type: 'draw', reason: 'repetition' };
  } else if (game.isDrawByFiftyMoves?.()) {
    outcome = { type: 'draw', reason: 'fifty' };
  } else if (game.isDraw()) {
    outcome = { type: 'draw', reason: 'other' };
  }

  const inCheck = game.inCheck();
  let checkSquare = null;
  if (inCheck) {
    for (const row of board) {
      for (const piece of row) {
        if (piece && piece.type === 'k' && piece.color === turn) {
          checkSquare = piece.square;
        }
      }
    }
  }

  const capturedBy = { w: [], b: [] };
  for (const move of history) {
    if (move.captured) capturedBy[move.color].push(move.captured);
  }

  const material = { w: 0, b: 0 };
  for (const color of ['w', 'b']) {
    material[color] = capturedBy[color].reduce(
      (total, type) => total + (CAPTURE_POINTS[type] ?? 0),
      0,
    );
  }

  const last = history.at(-1) ?? null;

  return {
    fen: game.fen(),
    board,
    turn,
    history,
    inCheck,
    checkSquare,
    outcome,
    legalMoves: outcome ? [] : game.moves({ verbose: true }),
    lastMove: last ? { from: last.from, to: last.to } : null,
    capturedBy,
    material,
  };
}
