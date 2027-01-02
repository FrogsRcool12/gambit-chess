// Applies one action (normal move, supermove, dismount, pass or info action)
// and returns a new state. History and elixir are updated here.

import {
  ABILITIES,
  COLOR_NAME,
  PIECE_NAME,
  PROMOTION_PIECES,
  fileOf,
  rankOf,
  onBoard,
  idx,
  sqName,
  otherColor,
  unitValue,
  cloneState,
  positionKey,
} from './core.js';
import { generateMoves } from './moves.js';
import {
  abilityStatus,
  getActions,
  mountInfo,
  dismountInfo,
  wrathTargets,
  hookTargets,
  teleportDests,
  phantomTargets,
  exchangeTargets,
  devolutionTargets,
  curseTargets,
  homeRankPawnSquare,
} from './abilities.js';

function pay(next, actor, cost) {
  if (next.elixir[actor] < cost) throw new Error('Not enough elixir');
  next.elixir[actor] -= cost;
}

function destroy(next, sq, actor, destroyed) {
  const piece = next.board[sq];
  if (!piece) return null;
  next.board[sq] = null;
  const value = unitValue(piece);
  if (value > 0) {
    const recipient = piece.color === actor ? otherColor(actor) : actor;
    next.elixir[recipient] += value;
  }
  if (piece.type === 'k') {
    next.outcome = { type: 'king-captured', winner: otherColor(piece.color) };
  }
  destroyed.push({
    square: sq,
    color: piece.color,
    type: piece.type,
    value,
    mounted: Boolean(piece.mounted),
  });
  return piece;
}

function finish(next, actor, kind, label, destroyed, before, beforeOpp, extraDetail = '') {
  const opp = otherColor(actor);
  const delta = next.elixir[actor] - before;
  const oppDelta = next.elixir[opp] - beforeOpp;
  const parts = [];
  if (destroyed.length > 0) {
    parts.push(
      `Destroyed ${destroyed
        .map((d) => `${COLOR_NAME[d.color]} ${PIECE_NAME[d.type]}${d.mounted ? ' + pawn' : ''} (${d.value})`)
        .join(', ')}`,
    );
  }
  if (extraDetail) parts.push(extraDetail);
  if (delta > 0) parts.push(`+${delta} elixir`);
  else if (delta < 0) parts.push(`${delta} elixir`);
  if (oppDelta > 0) parts.push(`opponent +${oppDelta} elixir`);

  const entry = {
    color: actor,
    kind,
    label,
    detail: parts.join(' · '),
    moveNo: next.moveNo,
    elixirDelta: delta,
    destroyed,
  };
  next.history.push(entry);
  next.lastEntry = entry;
  next.turn = opp;
  next.moveNo += 1;
  return next;
}

function applyMove(next, action, destroyed) {
  const actor = next.turn;
  const b = next.board;
  const mv = generateMoves(next).find(
    (m) =>
      m.from === action.from &&
      m.to === action.to &&
      (m.promotion || null) === (action.promotion || null),
  );
  if (!mv) throw new Error('Illegal move');

  const piece = b[mv.from];
  const movedType = piece.type;
  let label;
  let captured = false;

  if (mv.flag === 'castle') {
    const rook = b[mv.rookFrom];
    b[mv.rookFrom] = null;
    b[mv.rookTo] = rook;
    rook.moved = true;
    b[mv.from] = null;
    b[mv.to] = piece;
    piece.moved = true;
    label = fileOf(mv.to) === 6 ? 'O-O' : 'O-O-O';
  } else {
    if (mv.flag === 'ep') {
      destroy(next, mv.capturedSq, actor, destroyed);
      captured = true;
    } else if (b[mv.to] && b[mv.to].color !== actor) {
      destroy(next, mv.to, actor, destroyed);
      captured = true;
    }
    b[mv.from] = null;
    b[mv.to] = piece;
    piece.moved = true;
    if (mv.promotion) {
      piece.type = mv.promotion;
      piece.original = false;
    }
    if (movedType === 'p') {
      label = `${captured ? `${'abcdefgh'[fileOf(mv.from)]}x` : ''}${sqName(mv.to)}${mv.promotion ? `=${mv.promotion.toUpperCase()}` : ''}`;
    } else {
      label = `${movedType.toUpperCase()}${captured ? 'x' : ''}${sqName(mv.to)}`;
    }
  }

  next.epTarget = null;
  if (movedType === 'p' && Math.abs(mv.to - mv.from) === 16) {
    next.epTarget = (mv.from + mv.to) / 2;
  }
  next.lastSquares = [mv.from, mv.to];
  next._label = label;
  return label;
}

function applySuper(next, action, destroyed, rng) {
  const actor = next.turn;
  const b = next.board;
  const id = action.ability;
  const def = ABILITIES[id];
  if (!def) throw new Error('Unknown supermove');
  const piece = b[action.from];
  if (!piece || piece.color !== actor || piece.type !== def.piece) {
    throw new Error('That piece cannot use this supermove');
  }
  const check = abilityStatus(next, action.from, id);
  if (check.status !== 'ready') throw new Error(check.hint || 'Supermove unavailable');
  pay(next, actor, def.cost);
  let label = def.name;
  let extra = '';
  const from = action.from;

  switch (id) {
    case 'royal-detonation': {
      const affected = [];
      const f = fileOf(from);
      const r = rankOf(from);
      for (const [df, dr] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
        const nf = f + df;
        const nr = r + dr;
        if (!onBoard(nf, nr)) continue;
        const sq = idx(nf, nr);
        if (b[sq]) affected.push(sq);
      }
      for (const sq of affected) destroy(next, sq, actor, destroyed);
      next.lastSquares = [from, ...affected];
      break;
    }
    case 'royal-exchange': {
      const target = action.target;
      if (!exchangeTargets(next, from).includes(target)) throw new Error('No queen to swap with');
      const queen = b[target];
      b[from] = queen;
      b[target] = piece;
      queen.moved = true;
      piece.moved = true;
      next.lastSquares = [from, target];
      extra = `${sqName(from)} and ${sqName(target)} swapped`;
      break;
    }
    case 'devolution': {
      const target = action.target;
      if (!devolutionTargets(next, from).includes(target)) {
        throw new Error('No queen can return to its home rank');
      }
      const queen = b[target];
      const gain = queen.original ? 9 : 1;
      const dest = homeRankPawnSquare(actor, fileOf(target));
      next.elixir[actor] += gain;
      b[target] = null;
      queen.type = 'p';
      queen.original = false;
      queen.moved = false;
      b[dest] = queen;
      next.lastSquares = [target, dest];
      extra = `Queen became a pawn on ${sqName(dest)}`;
      break;
    }
    case 'queens-wrath': {
      const targets = wrathTargets(next, from);
      if (targets.length === 0) throw new Error('No enemy piece in reach');
      for (const sq of targets) destroy(next, sq, actor, destroyed);
      next.lastSquares = [from, ...targets];
      break;
    }
    case 'rescue-hook':
    case 'enemy-grapple': {
      const friendly = id === 'rescue-hook';
      const target = action.target;
      if (!hookTargets(next, from, friendly).includes(target)) {
        throw new Error('That piece cannot be pulled');
      }
      const df = Math.sign(fileOf(target) - fileOf(from));
      const dr = Math.sign(rankOf(target) - rankOf(from));
      const dest = idx(fileOf(from) + df, rankOf(from) + dr);
      const pulled = b[target];
      b[target] = null;
      b[dest] = pulled;
      pulled.moved = true;
      next.lastSquares = [from, target, dest];
      extra = `${COLOR_NAME[pulled.color]} ${PIECE_NAME[pulled.type]} pulled to ${sqName(dest)}`;
      break;
    }
    case 'random-teleport': {
      const dests = teleportDests(next, from);
      if (dests.length === 0) throw new Error('No empty square of the same color');
      let dest = action.target;
      if (dest == null) dest = dests[Math.floor(rng() * dests.length)];
      if (!dests.includes(dest)) throw new Error('Invalid teleport square');
      b[from] = null;
      b[dest] = piece;
      piece.moved = true;
      next.lastSquares = [from, dest];
      extra = `Teleported to ${sqName(dest)}`;
      break;
    }
    case 'curse-of-silence': {
      const target = action.target;
      const targetPiece = b[target];
      let part = action.part;
      if (!part) part = targetPiece && targetPiece.type === 'n' && targetPiece.mounted ? 'knight' : 'unit';
      const ok = curseTargets(next, from).some((t) => t.square === target && t.part === part);
      if (!ok) throw new Error('Invalid curse target');
      if (part === 'pawn') targetPiece.mounted.cursed = true;
      else targetPiece.cursed = true;
      next.lastSquares = [from, target];
      extra = `Cursed ${COLOR_NAME[targetPiece.color]} ${PIECE_NAME[targetPiece.type]}${part === 'pawn' ? ' mounted pawn' : ''}`;
      break;
    }
    case 'phantom-knight': {
      const target = action.target;
      if (!phantomTargets(next, from).includes(target)) throw new Error('Invalid jump square');
      b[from] = null;
      b[target] = piece;
      piece.moved = true;
      next.lastSquares = [from, target];
      extra = `Jumped to ${sqName(target)}`;
      break;
    }
    case 'mounted-pawn': {
      const info = mountInfo(next, from);
      if (!info.ok) throw new Error(info.hint);
      const knight = b[info.knightSq];
      knight.mounted = { id: piece.id, cursed: piece.cursed };
      b[from] = null;
      next.lastSquares = [from, info.knightSq];
      extra = `Pawn mounted on the knight on ${sqName(info.knightSq)}`;
      break;
    }
    case 'ascension': {
      if (!PROMOTION_PIECES.includes(action.promotion)) throw new Error('Choose a piece');
      piece.type = action.promotion;
      piece.original = false;
      piece.moved = true;
      next.lastSquares = [from];
      extra = `Pawn became a ${PIECE_NAME[action.promotion]}`;
      break;
    }
    default:
      throw new Error('Unknown supermove');
  }
  return { label, extra };
}

function applyDismount(next, action, destroyed, labelOut) {
  const actor = next.turn;
  const knight = next.board[action.from];
  if (!knight || knight.color !== actor) throw new Error('You can only dismount your own knight');
  const info = dismountInfo(next, action.from);
  if (!info.ok) throw new Error(info.hint);
  if (info.promotion && !PROMOTION_PIECES.includes(action.promotion)) {
    throw new Error('Choose a promotion piece');
  }
  const mounted = knight.mounted;
  const pawnPiece = {
    id: mounted.id,
    color: actor,
    type: info.promotion ? action.promotion : 'p',
    original: false,
    cursed: mounted.cursed,
    moved: true,
    mounted: null,
  };
  knight.mounted = null;
  next.board[info.to] = pawnPiece;
  next.lastSquares = [action.frb20s info.to];
  labelOut.push(
    `Dismount${info.promotion ? `=${action.promotion.toUpperCase()}` : ''}`,
  );
  return `Pawn set down on ${sqName(info.to)}`;
}

/**
 * Counts the position after an action. When the same position with the same
 * side to move appears for the third time, the game ends in a draw.
 */
function trackRepetition(prev, next) {
  const counts = next.repetition;
  // The starting position of the game counts as its first appearance.
  if (prev.history.length === 0) {
    const startKey = positionKey(prev);
    if (!counts[startKey]) counts[startKey] = 1;
  }
  const key = positionKey(next);
  const count = (counts[key] ?? 0) + 1;
  counts[key] = count;
  if (count >= 3 && !next.outcome) {
    next.outcome = { type: 'threefold-repetition', winner: null };
  }
  return next;
}

export function applyAction(state, action, rng = Math.random) {
  if (!state || !action) throw new Error('Missing action');
  if (state.outcome) throw new Error('The game is already over');
  const actor = state.turn;
  const opp = otherColor(actor);
  const next = cloneState(state);
  const before = next.elixir[actor];
  const beforeOpp = next.elixir[opp];
  const destroyed = [];

  if (action.kind === 'info') {
    const piece = next.board[action.from];
    if (!piece || piece.color !== actor || piece.type !== 'b') {
      throw new Error('Divine Intervention needs your bishop');
    }
    if (piece.cursed) throw new Error('A cursed bishop cannot use supermoves');
    if (action.ability !== 'divine-intervention') throw new Error('Unknown info action');
    const last = next.history[next.history.length - 1];
    if (last && last.color === actor && last.label === 'Divine Intervention') {
      throw new Error('Divine Intervention was already used this turn');
    }
    pay(next, actor, ABILITIES['divine-intervention'].cost);
    next.lastSquares = [action.from];
    const entry = {
      color: actor,
      kind: 'super',
      label: 'Divine Intervention',
      detail: 'Asked Stockfish for a move idea · -3 elixir',
      moveNo: next.moveNo,
      elixirDelta: -3,
      destroyed: [],
    };
    next.history.push(entry);
    next.lastEntry = entry;
    return trackRepetition(state, next);
  }

  if (action.kind === 'pass') {
    if (getActions(state).length > 0) throw new Error('You still have actions');
    next.epTarget = null;
    return trackRepetition(
      state,
      finish(next, actor, 'pass', 'Pass', destroyed, before, beforeOpp, 'No action available'),
    );
  }

  if (action.kind === 'dismount') {
    next.epTarget = null;
    const labelOut = [];
    const extra = applyDismount(next, action, destroyed, labelOut);
    return trackRepetition(
      state,
      finish(next, actor, 'dismount', labelOut[0], destroyed, before, beforeOpp, extra),
    );
  }

  if (action.kind === 'super') {
    next.epTarget = null;
    const { label, extra } = applySuper(next, action, destroyed, rng);
    return trackRepetition(
      state,
      finish(next, actor, 'super', label, destroyed, before, beforeOpp, extra),
    );
  }

  const label = applyMove(next, action, destroyed);
  return trackRepetition(
    state,
    finish(next, actor, 'move', label, destroyed, before, beforeOpp),
  );
}
