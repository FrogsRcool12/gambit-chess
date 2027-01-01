import {
  createState,
  createPiece,
  nameToSq,
} from '../src/engine/superchess/index.js';

/** Build a position for tests: pieces = [['wK','e1'], ['bQ','d7','promoted','cursed','mounted']] */
export function makeState({ turn = 'w', elixir = {}, pieces = [] }) {
  const state = createState();
  state.board = new Array(64).fill(null);
  let id = 100;
  for (const spec of pieces) {
    const [code, squareName, ...opts] = spec;
    const color = code[0];
    const type = code[1].toLowerCase();
    const piece = createPiece(id, color, type, true);
    id += 1;
    if (opts.includes('promoted')) piece.original = false;
    if (opts.includes('cursed')) piece.cursed = true;
    if (opts.includes('mounted')) {
      piece.mounted = { id, cursed: opts.includes('pawn-cursed') };
      id += 1;
    }
    state.board[nameToSq(squareName)] = piece;
  }
  state.turn = turn;
  state.elixir = { w: elixir.w ?? 0, b: elixir.b ?? 0 };
  state.nextId = id + 1;
  return state;
}

export const sq = nameToSq;
export const at = (state, name) => state.board[nameToSq(name)];
