// Supermove rules: targets, availability and the full action list.

import {
  ABILITIES,
  ABILITY_IDS,
  PROMOTION_PIECES,
  KING_STEPS,
  QUEEN_DIRS,
  ROOK_DIRS,
  fileOf,
  rankOf,
  onBoard,
  idx,
  sameSquareColor,
  PIECE_NAME,
} from './core.js';
import { generateMoves } from './moves.js';

const step = (sq, df, dr) => {
  const nf = fileOf(sq) + df;
  const nr = rankOf(sq) + dr;
  return onBoard(nf, nr) ? idx(nf, nr) : -1;
};

export function adjacentOccupied(state, sq) {
  const out = [];
  for (const [df, dr] of KING_STEPS) {
    const n = step(sq, df, dr);
    if (n >= 0 && state.board[n]) out.push(n);
  }
  return out;
}

/** Enemy pieces a queen would capture with Queen's Wrath (first piece per line). */
export function wrathTargets(state, sq) {
  const piece = state.board[sq];
  if (!piece || piece.type !== 'q') return [];
  const out = [];
  for (const [df, dr] of QUEEN_DIRS) {
    let f = fileOf(sq) + df;
    let r = rankOf(sq) + dr;
    while (onBoard(f, r)) {
      const at = idx(f, r);
      const target = state.board[at];
      if (target) {
        if (target.color !== piece.color) out.push(at);
        break;
      }
      f += df;
      r += dr;
    }
  }
  return out;
}

/** Closest piece in each rook direction that is at least two squares away. */
export function hookTargets(state, sq, friendly) {
  const rook = state.board[sq];
  if (!rook || rook.type !== 'r') return [];
  const out = [];
  for (const [df, dr] of ROOK_DIRS) {
    let f = fileOf(sq) + df;
    let r = rankOf(sq) + dr;
    let dist = 1;
    while (onBoard(f, r)) {
      const at = idx(f, r);
      const target = state.board[at];
      if (target) {
        const isFriendly = target.color === rook.color;
        if (dist >= 2 && isFriendly === friendly) out.push(at);
        break;
      }
      f += df;
      r += dr;
      dist += 1;
    }
  }
  return out;
}

export function teleportDests(state, sq) {
  const bishop = state.board[sq];
  if (!bishop || bishop.type !== 'b') return [];
  const out = [];
  for (let at = 0; at < 64; at += 1) {
    if (at === sq || state.board[at]) continue;
    if (sameSquareColor(at, sq)) out.push(at);
  }
  return out;
}

export function phantomTargets(state, sq) {
  const knight = state.board[sq];
  if (!knight || knight.type !== 'n') return [];
  const out = [];
  for (const [df, dr] of KING_STEPS) {
    const n = step(sq, df, dr);
    if (n >= 0 && !state.board[n]) out.push(n);
  }
  return out;
}

export function exchangeTargets(state, sq) {
  const king = state.board[sq];
  if (!king || king.type !== 'k') return [];
  const out = [];
  for (let at = 0; at < 64; at += 1) {
    const p = state.board[at];
    if (p && p.color === king.color && p.type === 'q') out.push(at);
  }
  return out;
}

export function homeRankPawnSquare(color, file) {
  return idx(file, color === 'w' ? 1 : 6);
}

export function devolutionTargets(state, sq) {
  const piece = state.board[sq];
  if (!piece || piece.type !== 'q') return [];
  const out = [];
  for (let at = 0; at < 64; at += 1) {
    const q = state.board[at];
    if (!q || q.color !== piece.color || q.type !== 'q') continue;
    const dest = homeRankPawnSquare(piece.color, fileOf(at));
    if (dest !== at && !state.board[dest]) out.push(at);
  }
  return out;
}

export function curseTargets(state, sq) {
  const bishop = state.board[sq];
  if (!bishop || bishop.type !== 'b') return [];
  const out = [];
  for (let at = 0; at < 64; at += 1) {
    const p = state.board[at];
    if (!p || p.color === bishop.color) continue;
    if (!sameSquareColor(at, sq)) continue;
    if (p.type === 'n' && p.mounted) {
      if (!p.cursed) {
        out.push({ square: at, part: 'knight', label: `Knight (riding with a pawn)` });
      }
      if (!p.mounted.cursed) {
        out.push({ square: at, part: 'pawn', label: `Mounted pawn` });
      }
    } else if (!p.cursed) {
      out.push({ square: at, part: 'unit', label: PIECE_NAME[p.type] });
    }
  }
  return out;
}

export function mountInfo(state, sq) {
  const pawn = state.board[sq];
  if (!pawn || pawn.type !== 'p') return { ok: false, hint: 'Not a pawn.' };
  const dir = pawn.color === 'w' ? 1 : -1;
  const nf = fileOf(sq);
  const nr = rankOf(sq) + dir;
  if (!onBoard(nf, nr)) return { ok: false, hint: 'No square in front of this pawn.' };
  const knightSq = idx(nf, nr);
  const knight = state.board[knightSq];
  if (!knight || knight.color !== pawn.color || knight.type !== 'n') {
    return { ok: false, hint: 'No friendly knight directly in front of this pawn.' };
  }
  if (knight.mounted) return { ok: false, hint: 'That knight already carries a pawn.' };
  return { ok: true, knightSq };
}

export function dismountInfo(state, sq) {
  const knight = state.board[sq];
  if (!knight || knight.type !== 'n' || !knight.mounted) {
    return { ok: false, hint: 'This knight carries no pawn.' };
  }
  const dir = knight.color === 'w' ? 1 : -1;
  const nf = fileOf(sq);
  const nr = rankOf(sq) + dir;
  if (!onBoard(nf, nr)) return { ok: false, hint: 'The pawn would land off the board.' };
  const to = idx(nf, nr);
  if (state.board[to]) return { ok: false, hint: 'The square in front of the knight is occupied.' };
  const promotion = rankOf(to) === (knight.color === 'w' ? 7 : 0);
  return { ok: true, to, promotion };
}

export function conditionHint(state, sq, abilityId) {
  const piece = state.board[sq];
  if (!piece) return 'No piece here.';
  switch (abilityId) {
    case 'royal-detonation':
      return adjacentOccupied(state, sq).length > 0
        ? null
        : 'No piece stands next to your king.';
    case 'royal-exchange':
      return exchangeTargets(state, sq).length > 0
        ? null
        : 'You have no queen to swap with.';
    case 'devolution':
      return devolutionTargets(state, sq).length > 0
        ? null
        : 'No friendly queen can return to its home rank.';
    case 'queens-wrath':
      return wrathTargets(state, sq).length > 0
        ? null
        : "No enemy piece is in your queen's reach.";
    case 'rescue-hook':
      return hookTargets(state, sq, true).length > 0
        ? null
        : 'No friendly piece can be pulled from a distance.';
    case 'enemy-grapple':
      return hookTargets(state, sq, false).length > 0
        ? null
        : 'No enemy piece can be pulled from a distance.';
    case 'random-teleport':
      return teleportDests(state, sq).length > 0
        ? null
        : 'No empty square of the same color exists.';
    case 'curse-of-silence':
      return curseTargets(state, sq).length > 0
        ? null
        : 'No enemy piece to curse on a same-colored square.';
    case 'phantom-knight':
      return phantomTargets(state, sq).length > 0
        ? null
        : 'No empty square next to the knight.';
    default:
      return null;
  }
}

/** Availability of one supermove for the piece on `sq`. */
export function abilityStatus(state, sq, abilityId) {
  const piece = state.board[sq];
  const def = ABILITIES[abilityId];
  if (!piece || !def || def.piece !== piece.type) {
    return { status: 'unavailable', hint: 'This piece has no such supermove.' };
  }
  const cost = def.cost;

  // Mounting is an action, not a supermove, so a curse never blocks it.
  if (abilityId === 'mounted-pawn') {
    const info = mountInfo(state, sq);
    if (!info.ok) return { status: 'unavailable', hint: info.hint };
    if (state.elixir[piece.color] < cost) {
      return { status: 'need-elixir', hint: `Need ${cost - state.elixir[piece.color]} more elixir.` };
    }
    return { status: 'ready', hint: '' };
  }

  if (piece.cursed) {
    return { status: 'cursed', hint: 'Cursed. Its supermoves are locked.' };
  }
  if (state.elixir[piece.color] < cost) {
    return { status: 'need-elixir', hint: `Need ${cost - state.elixir[piece.color]} more elixir.` };
  }
  const hint = conditionHint(state, sq, abilityId);
  if (hint) return { status: 'unavailable', hint };
  return { status: 'ready', hint: '' };
}

/** Cards shown in the supermove panel for the piece on `sq`. */
export function getAbilityCards(state, sq) {
  const piece = state.board[sq];
  if (!piece) return [];
  const cards = [];
  if (piece.type === 'n' && piece.mounted) {
    const info = dismountInfo(state, sq);
    cards.push({
      id: 'dismount',
      type: 'dismount',
      name: 'Dismount',
      cost: 0,
      isSupermove: false,
      desc: 'Set the carried pawn down on the square in front of the knight.',
      status: info.ok ? 'ready' : 'unavailable',
      hint: info.ok ? (info.promotion ? 'The pawn promotes on arrival.' : '') : info.hint,
    });
  }
  for (const id of ABILITY_IDS[piece.type]) {
    const def = ABILITIES[id];
    const { status, hint } = abilityStatus(state, sq, id);
    cards.push({
      id,
      type: 'super',
      name: def.name,
      cost: def.cost,
      isSupermove: true,
      desc: def.desc,
      status,
      hint,
    });
  }
  return cards;
}

/** Possible board targets for a targeting supermove. */
export function getAbilityTargets(state, sq, abilityId) {
  switch (abilityId) {
    case 'royal-exchange':
      return exchangeTargets(state, sq).map((square) => ({ square }));
    case 'devolution':
      return devolutionTargets(state, sq).map((square) => ({ square }));
    case 'rescue-hook':
      return hookTargets(state, sq, true).map((square) => ({ square }));
    case 'enemy-grapple':
      return hookTargets(state, sq, false).map((square) => ({ square }));
    case 'curse-of-silence':
      return curseTargets(state, sq);
    case 'phantom-knight':
      return phantomTargets(state, sq).map((square) => ({ square }));
    default:
      return [];
  }
}

/** Squares to highlight while previewing a supermove before it is used. */
export function getAbilityAffected(state, sq, abilityId) {
  switch (abilityId) {
    case 'royal-detonation':
      return adjacentOccupied(state, sq);
    case 'queens-wrath':
      return wrathTargets(state, sq);
    case 'random-teleport':
      return teleportDests(state, sq);
    default:
      return [];
  }
}

const TARGET_ONLY = new Set([
  'royal-exchange', 'devolution', 'rescue-hook', 'enemy-grapple', 'curse-of-silence', 'phantom-knight',
]);
const CONFIRM_ONLY = new Set(['royal-detonation', 'queens-wrath', 'random-teleport', 'mounted-pawn']);

export function isConfirmOnly(abilityId) {
  return CONFIRM_ONLY.has(abilityId);
}

/** Every action that ends the current turn, for the side to move. */
export function getActions(state) {
  if (state.outcome) return [];
  const actor = state.turn;
  const actions = generateMoves(state);

  for (let sq = 0; sq < 64; sq += 1) {
    const piece = state.board[sq];
    if (!piece || piece.color !== actor) continue;

    if (piece.type === 'n' && piece.mounted) {
      const info = dismountInfo(state, sq);
      if (info.ok) {
        if (info.promotion) {
          for (const promotion of PROMOTION_PIECES) actions.push({ kind: 'dismount', from: sq, promotion });
        } else {
          actions.push({ kind: 'dismount', from: sq });
        }
      }
    }

    for (const id of ABILITY_IDS[piece.type]) {
      if (id === 'divine-intervention') continue;
      if (abilityStatus(state, sq, id).status !== 'ready') continue;
      const base = { kind: 'super', ability: id, from: sq };
      if (CONFIRM_ONLY.has(id)) {
        actions.push(base);
      } else if (id === 'ascension') {
        for (const promotion of PROMOTION_PIECES) actions.push({ ...base, promotion });
      } else if (TARGET_ONLY.has(id)) {
        for (const t of getAbilityTargets(state, sq, id)) {
          actions.push({ ...base, target: t.square, part: t.part });
        }
      }
    }
  }

  return actions;
}
