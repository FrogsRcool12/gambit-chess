// Normal chess moves for Supermove Chess.
// There is no check rule here: kings may move into attack and stay in check.
// Castling and en passant work as in standard chess, minus the check limits.

import {
  BISHOP_DIRS,
  KNIGHT_STEPS,
  KING_STEPS,
  QUEEN_DIRS,
  ROOK_DIRS,
  fileOf,
  rankOf,
  onBoard,
  idx,
  findKing,
  otherColor,
} from './core.js';

export function generateMoves(state) {
  const actor = state.turn;
  const b = state.board;
  const moves = [];

  const addPawnMove = (from, to, extra = {}) => {
    const promoRank = actor === 'w' ? 7 : 0;
    if (rankOf(to) === promoRank) {
      for (const promotion of ['q', 'r', 'b', 'n']) {
        moves.push({ kind: 'move', from, to, promotion, ...extra });
      }
    } else {
      moves.push({ kind: 'move', from, to, ...extra });
    }
  };

  for (let from = 0; from < 64; from += 1) {
    const piece = b[from];
    if (!piece || piece.color !== actor) continue;
    const f = fileOf(from);
    const r = rankOf(from);

    if (piece.type === 'p') {
      const dir = actor === 'w' ? 1 : -1;
      const startRank = actor === 'w' ? 1 : 6;
      if (onBoard(f, r + dir) && !b[idx(f, r + dir)]) {
        addPawnMove(from, idx(f, r + dir));
        if (r === startRank && onBoard(f, r + 2 * dir) && !b[idx(f, r + 2 * dir)]) {
          moves.push({ kind: 'move', from, to: idx(f, r + 2 * dir), flag: 'double' });
        }
      }
      for (const df of [-1, 1]) {
        const nf = f + df;
        const nr = r + dir;
        if (!onBoard(nf, nr)) continue;
        const to = idx(nf, nr);
        const target = b[to];
        if (target && target.color !== actor) {
          addPawnMove(from, to, { flag: 'capture' });
        } else if (!target && state.epTarget === to) {
          moves.push({ kind: 'move', from, to, flag: 'ep', capturedSq: idx(nf, r) });
        }
      }
      continue;
    }

    if (piece.type === 'n' || piece.type === 'k') {
      const steps = piece.type === 'n' ? KNIGHT_STEPS : KING_STEPS;
      for (const [df, dr] of steps) {
        const nf = f + df;
        const nr = r + dr;
        if (!onBoard(nf, nr)) continue;
        const to = idx(nf, nr);
        const target = b[to];
        if (!target || target.color !== actor) moves.push({ kind: 'move', from, to });
      }
      if (piece.type === 'k' && !piece.moved && f === 4) {
        const home = actor === 'w' ? 0 : 7;
        if (r === home) {
          const rookK = b[idx(7, home)];
          if (
            rookK && rookK.type === 'r' && rookK.color === actor && !rookK.moved &&
            !b[idx(5, home)] && !b[idx(6, home)]
          ) {
            moves.push({
              kind: 'move', from, to: idx(6, home), flag: 'castle',
              rookFrom: idx(7, home), rookTo: idx(5, home),
            });
          }
          const rookQ = b[idx(0, home)];
          if (
            rookQ && rookQ.type === 'r' && rookQ.color === actor && !rookQ.moved &&
            !b[idx(1, home)] && !b[idx(2, home)] && !b[idx(3, home)]
          ) {
            moves.push({
              kind: 'move', from, to: idx(2, home), flag: 'castle',
              rookFrom: idx(0, home), rookTo: idx(3, home),
            });
          }
        }
      }
      continue;
    }

    const dirs =
      piece.type === 'b' ? BISHOP_DIRS : piece.type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
    for (const [df, dr] of dirs) {
      let nf = f + df;
      let nr = r + dr;
      while (onBoard(nf, nr)) {
        const to = idx(nf, nr);
        const target = b[to];
        if (target) {
          if (target.color !== actor) moves.push({ kind: 'move', from, to });
          break;
        }
        moves.push({ kind: 'move', from, to });
        nf += df;
        nr += dr;
      }
    }
  }

  return moves;
}

/** True when any piece of color `by` attacks `target` like in regular chess. */
export function isSquareAttacked(state, target, by) {
  const b = state.board;
  const tf = fileOf(target);
  const tr = rankOf(target);

  // Pawns: a white pawn stands one rank below the target, a black pawn above.
  const pawnRank = tr + (by === 'w' ? -1 : 1);
  for (const df of [-1, 1]) {
    const f = tf + df;
    if (!onBoard(f, pawnRank)) continue;
    const p = b[idx(f, pawnRank)];
    if (p && p.color === by && p.type === 'p') return true;
  }

  // Knights, including mounted knights. The carried pawn does not attack.
  for (const [df, dr] of KNIGHT_STEPS) {
    const f = tf + df;
    const r = tr + dr;
    if (!onBoard(f, r)) continue;
    const p = b[idx(f, r)];
    if (p && p.color === by && p.type === 'n') return true;
  }

  // The enemy king.
  for (const [df, dr] of KING_STEPS) {
    const f = tf + df;
    const r = tr + dr;
    if (!onBoard(f, r)) continue;
    const p = b[idx(f, r)];
    if (p && p.color === by && p.type === 'k') return true;
  }

  // Rooks and queens along ranks and files.
  for (const [df, dr] of ROOK_DIRS) {
    let f = tf + df;
    let r = tr + dr;
    while (onBoard(f, r)) {
      const p = b[idx(f, r)];
      if (p) {
        if (p.color === by && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      f += df;
      r += dr;
    }
  }

  // Bishops and queens along diagonals.
  for (const [df, dr] of BISHOP_DIRS) {
    let f = tf + df;
    let r = tr + dr;
    while (onBoard(f, r)) {
      const p = b[idx(f, r)];
      if (p) {
        if (p.color === by && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      f += df;
      r += dr;
    }
  }

  return false;
}

/** Square of the king of `color` when it is attacked, otherwise null. */
export function kingDangerSquare(state, color) {
  const kingSquare = findKing(state, color);
  if (kingSquare < 0) return null;
  return isSquareAttacked(state, kingSquare, otherColor(color)) ? kingSquare : null;
}

/** True when the king of `color` is attacked (in check, in regular chess terms). */
export function kingInDanger(state, color) {
  return kingDangerSquare(state, color) !== null;
}
