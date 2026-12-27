import Piece from './Piece.jsx';
import { PIECE_NAME } from '../lib/chessView.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const FORWARD_FILES = [0, 1, 2, 3, 4, 5, 6, 7];
const FORWARD_RANKS = [8, 7, 6, 5, 4, 3, 2, 1];

export default function Board({
  board,
  orientation,
  selected,
  legalMoves,
  lastMove,
  checkSquare,
  onSquareClick,
  interactive,
}) {
  const targets = new Map();
  if (selected) {
    for (const move of legalMoves) {
      if (move.from !== selected) continue;
      const isCapture = Boolean(move.captured) || move.flags.includes('e');
      if (!targets.has(move.to) || isCapture) targets.set(move.to, isCapture);
    }
  }

  const fileOrder = orientation === 'w' ? FORWARD_FILES : [...FORWARD_FILES].reverse();
  const rankOrder = orientation === 'w' ? FORWARD_RANKS : [...FORWARD_RANKS].reverse();
  const squares = [];

  for (const rank of rankOrder) {
    for (const fileIndex of fileOrder) {
      const file = FILES[fileIndex];
      const square = `${file}${rank}`;
      const row = 8 - rank;
      const col = fileIndex;
      const piece = board[row][col];

      squares.push({
        square,
        file,
        rank,
        piece,
        isLight: (row + col) % 2 === 0,
        isTarget: targets.has(square),
        isCapture: Boolean(targets.get(square)),
      });
    }
  }

  return (
    <div
      className={`board ${interactive ? 'is-interactive' : ''}`}
      role="group"
      aria-label="Chess board"
    >
      {squares.map((entry, displayIndex) => {
        const displayRow = Math.floor(displayIndex / 8);
        const displayCol = displayIndex % 8;
        const showFile = displayRow === 7;
        const showRank = displayCol === 0;

        const classes = ['square', entry.isLight ? 'is-light' : 'is-dark'];
        if (lastMove && (lastMove.from === entry.square || lastMove.to === entry.square)) {
          classes.push('is-last');
        }
        if (selected === entry.square) classes.push('is-selected');
        if (checkSquare === entry.square) classes.push('is-check');
        if (entry.isTarget) {
          classes.push('is-target', entry.isCapture ? 'is-capture' : 'is-quiet-target');
        }

        const pieceLabel = entry.piece
          ? `${entry.piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAME[entry.piece.type]}`
          : 'empty square';
        const label = [
          entry.square,
          pieceLabel,
          selected === entry.square ? 'selected' : null,
          entry.isTarget ? 'legal move' : null,
        ]
          .filter(Boolean)
          .join(', ');

        return (
          <button
            type="button"
            key={entry.square}
            className={classes.join(' ')}
            onClick={() => onSquareClick(entry.square)}
            aria-label={label}
            aria-pressed={selected === entry.square}
            data-square={entry.square}
          >
            {checkSquare === entry.square && (
              <span className="check-glow" aria-hidden="true" />
            )}

            {entry.isTarget && (
              <span
                className={`move-hint ${
                  entry.isCapture ? 'move-hint--capture' : 'move-hint--quiet'
                }`}
                aria-hidden="true"
              />
            )}

            {entry.piece && (
              <Piece color={entry.piece.color} type={entry.piece.type} />
            )}

            {showRank && (
              <span className="coord coord--rank" aria-hidden="true">
                {entry.rank}
              </span>
            )}
            {showFile && (
              <span className="coord coord--file" aria-hidden="true">
                {entry.file}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
