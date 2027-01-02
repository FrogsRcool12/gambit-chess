// Supermove Chess core: board model, square helpers and shared constants.
// Board is a flat array of 64 squares: index = rank * 8 + file, a1 = 0, h8 = 63.

export const FILES = 'abcdefgh';
export const PIECE_NAME = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};
export const COLOR_NAME = { w: 'White', b: 'Black' };
export const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

// The 12 supermoves. Cost is in elixir.
export const ABILITIES = {
  'royal-detonation': {
    name: 'Royal Detonation',
    cost: 7,
    piece: 'k',
    desc: 'Destroy every piece on the eight squares around your king.',
  },
  'royal-exchange': {
    name: 'Royal Exchange',
    cost: 6,
    piece: 'k',
    desc: 'Swap your king with any friendly queen on the board.',
  },
  devolution: {
    name: 'Devolution',
    cost: 0,
    piece: 'q',
    desc: 'Turn a friendly queen back into a pawn on its home rank. Gains 9 elixir (1 for a promoted queen).',
  },
  'queens-wrath': {
    name: "Queen's Wrath",
    cost: 10,
    piece: 'q',
    desc: 'Your queen captures every enemy piece she can normally reach.',
  },
  'rescue-hook': {
    name: 'Rescue Hook',
    cost: 5,
    piece: 'r',
    desc: 'Pull a friendly piece along an open rank or file to the square next to your rook.',
  },
  'enemy-grapple': {
    name: 'Enemy Grapple',
    cost: 7,
    piece: 'r',
    desc: 'Pull an enemy piece along an open rank or file to the square next to your rook.',
  },
  'random-teleport': {
    name: 'Random Teleport',
    cost: 2,
    piece: 'b',
    desc: 'Teleport to a random empty square of the same color.',
  },
  'curse-of-silence': {
    name: 'Curse of Silence',
    cost: 9,
    piece: 'b',
    desc: 'Permanently lock the supermoves of one enemy piece on a same-colored square.',
  },
  'divine-intervention': {
    name: 'Divine Intervention',
    cost: 3,
    piece: 'b',
    desc: 'Ask Stockfish for a move idea. You still make one action this turn.',
  },
  'phantom-knight': {
    name: 'Phantom Knight',
    cost: 3,
    piece: 'n',
    desc: 'Jump to any empty square next to your knight.',
  },
  'mounted-pawn': {
    name: 'Mounted Pawn',
    cost: 2,
    piece: 'p',
    desc: 'Ride the friendly knight directly in front of this pawn.',
  },
  ascension: {
    name: 'Ascension',
    cost: 12,
    piece: 'p',
    desc: 'Promote this pawn into a queen, rook, bishop or knight.',
  },
};

export const ABILITY_IDS = {
  k: ['royal-detonation', 'royal-exchange'],
  q: ['devolution', 'queens-wrath'],
  r: ['rescue-hook', 'enemy-grapple'],
  b: ['random-teleport', 'curse-of-silence', 'divine-intervention'],
  n: ['phantom-knight'],
  p: ['mounted-pawn', 'ascension'],
};

export const KNIGHT_STEPS = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];
export const KING_STEPS = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];
export const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export const fileOf = (sq) => sq % 8;
export const rankOf = (sq) => Math.floor(sq / 8);
export const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
export const idx = (f, r) => r * 8 + f;
export const sqName = (sq) => FILES[fileOf(sq)] + (rankOf(sq) + 1);
export const nameToSq = (name) => idx(FILES.indexOf(name[0]), Number(name[1]) - 1);
export const otherColor = (c) => (c === 'w' ? 'b' : 'w');
export const sameSquareColor = (a, b) =>
  (fileOf(a) + rankOf(a)) % 2 === (fileOf(b) + rankOf(b)) % 2;

export function createPiece(id, color, type, original = true) {
  return { id, color, type, original, cursed: false, moved: false, mounted: null };
}

export function createState() {
  const board = new Array(64).fill(null);
  let id = 1;
  const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let f = 0; f < 8; f += 1) {
    board[idx(f, 0)] = createPiece(id++, 'w', back[f]);
    board[idx(f, 1)] = createPiece(id++, 'w', 'p');
    board[idx(f, 6)] = createPiece(id++, 'b', 'p');
    board[idx(f, 7)] = createPiece(id++, 'b', back[f]);
  }
  return {
    board,
    turn: 'w',
    elixir: { w: 0, b: 0 },
    epTarget: null,
    outcome: null,
    moveNo: 1,
    nextId: id,
    history: [],
    lastEntry: null,
    lastSquares: [],
    repetition: {},
  };
}

function clonePiece(p) {
  return {
    id: p.id,
    color: p.color,
    type: p.type,
    original: p.original,
    cursed: p.cursed,
    moved: p.moved,
    mounted: p.mounted ? { id: p.mounted.id, cursed: p.mounted.cursed } : null,
  };
}

export function cloneState(s) {
  return {
    board: s.board.map((p) => (p ? clonePiece(p) : null)),
    turn: s.turn,
    elixir: { ...s.elixir },
    epTarget: s.epTarget,
    outcome: s.outcome ? { ...s.outcome } : null,
    moveNo: s.moveNo,
    nextId: s.nextId,
    history: s.history.slice(),
    lastEntry: s.lastEntry,
    lastSquares: s.lastSquares.slice(),
    repetition: { ...(s.repetition ?? {}) },
  };
}

/** Castling rights (KQkq) that still exist on the board. */
export function castlingRights(state) {
  let rights = '';
  const wk = state.board[idx(4, 0)];
  if (wk && wk.color === 'w' && wk.type === 'k' && !wk.moved) {
    const rk = state.board[idx(7, 0)];
    const rq = state.board[idx(0, 0)];
    if (rk && rk.color === 'w' && rk.type === 'r' && !rk.moved) rights += 'K';
    if (rq && rq.color === 'w' && rq.type === 'r' && !rq.moved) rights += 'Q';
  }
  const bk = state.board[idx(4, 7)];
  if (bk && bk.color === 'b' && bk.type === 'k' && !bk.moved) {
    const rk = state.board[idx(7, 7)];
    const rq = state.board[idx(0, 7)];
    if (rk && rk.color === 'b' && rk.type === 'r' && !rk.moved) rights += 'k';
    if (rq && rq.color === 'b' && rq.type === 'r' && !rq.moved) rights += 'q';
  }
  return rights || '-';
}

/**
 * Identity of a position for repetition rules. Two positions count as the
 * same when the pieces, side to move, castling rights, en passant target,
 * elixir, curses, mounted pawns and promotion origins all match.
 */
export function positionKey(state) {
  let board = '';
  for (let sq = 0; sq < 64; sq += 1) {
    const p = state.board[sq];
    if (!p) {
      board += '.';
      continue;
    }
    board += p.color + p.type;
    if (!p.original) board += '~';
    if (p.cursed) board += '!';
    if (p.mounted) board += p.mounted.cursed ? 'M!' : 'M';
    board += ' ';
  }
  return `${board}|${state.turn}|${castlingRights(state)}|${state.epTarget ?? '-'}|${state.elixir.w},${state.elixir.b}`;
}

/** Elixir value of one unit (a mounted knight and its pawn count as one unit). */
export function unitValue(piece) {
  if (!piece) return 0;
  switch (piece.type) {
    case 'p':
      return 1;
    case 'n':
      // A mounted knight and its pawn are one unit worth exactly 4 elixir.
      return piece.mounted ? 4 : piece.original ? 3 : 1;
    case 'b':
      return piece.original ? 3 : 1;
    case 'r':
      return piece.original ? 5 : 1;
    case 'q':
      return piece.original ? 9 : 1;
    default:
      return 0;
  }
}

export function describePiece(piece) {
  if (!piece) return '';
  const name = PIECE_NAME[piece.type];
  return `${COLOR_NAME[piece.color]} ${name}`;
}

export function findKing(state, color) {
  for (let sq = 0; sq < 64; sq += 1) {
    const p = state.board[sq];
    if (p && p.type === 'k' && p.color === color) return sq;
  }
  return -1;
}
