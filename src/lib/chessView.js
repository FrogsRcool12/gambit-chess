// Display helpers shared by the Supermove Chess interface.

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

/** Pieces each side has destroyed, taken from the full game history. */
export function capturedByColor(state) {
  const capturedBy = { w: [], b: [] };
  for (const entry of state.history) {
    for (const destroyed of entry.destroyed ?? []) {
      const capturer = otherColor(destroyed.color);
      capturedBy[capturer].push(destroyed.type);
      if (destroyed.mounted) capturedBy[capturer].push('p');
    }
  }
  return capturedBy;
}

export function materialTotals(capturedBy) {
  const material = { w: 0, b: 0 };
  for (const color of ['w', 'b']) {
    material[color] = capturedBy[color].reduce(
      (total, type) => total + (CAPTURE_POINTS[type] ?? 0),
      0,
    );
  }
  return material;
}

/** Short elixir note for the score sheet, e.g. "+9" or "-7". */
export function elixirNote(entry) {
  if (!entry.elixirDelta) return '';
  return entry.elixirDelta > 0 ? `+${entry.elixirDelta}` : `${entry.elixirDelta}`;
}
