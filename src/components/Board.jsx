import { useEffect, useState } from 'react';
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
  positionFen,
  onSquareClick,
  interactive,
}) {
  // Right-click drag draws a plan arrow. Right-click a square clears its arrows.
  const [arrows, setArrows] = useState([]);
  const [arrowFrom, setArrowFrom] = useState(null);

  useEffect(() => {
    setArrows([]);
    setArrowFrom(null);
  }, [positionFen]);

  useEffect(() => {
    if (!arrowFrom) return undefined;
    const clear = () => setArrowFrom(null);
    window.addEventListener('mouseup', clear);
    return () => window.removeEventListener('mouseup', clear);
  }, [arrowFrom]);

  function squareCenter(square) {
    const fileIndex = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    const col = orientation === 'w' ? fileIndex : 7 - fileIndex;
    const row = orientation === 'w' ? 8 - rank : rank - 1;
    return { x: col + 0.5, y: row + 0.5 };
  }

  function arrowLine(arrow) {
    const start = squareCenter(arrow.from);
    const end = squareCenter(arrow.to);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const trim = 0.34;
    return {
      x1: start.x,
      y1: start.y,
      x2: end.x - (dx / length) * trim,
      y2: end.y - (dy / length) * trim,
    };
  }

  function handleArrowDown(event, square) {
    if (event.button !== 2) return;
    event.preventDefault();
    setArrowFrom(square);
  }

  function handleArrowUp(event, square) {
    if (event.button !== 2 || !arrowFrom) return;
    event.preventDefault();

    if (arrowFrom === square) {
      setArrows((list) =>
        list.filter((arrow) => arrow.from !== square && arrow.to !== square),
      );
    } else {
      const from = arrowFrom;
      setArrows((list) => [
        ...list.filter(
          (arrow) => !(arrow.from === from && arrow.to === square),
        ),
        { from, to: square },
      ]);
    }
    setArrowFrom(null);
  }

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
      onContextMenu={(event) => event.preventDefault()}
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
            onMouseDown={(event) => handleArrowDown(event, entry.square)}
            onMouseUp={(event) => handleArrowUp(event, entry.square)}
            onContextMenu={(event) => event.preventDefault()}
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

      {arrows.length > 0 && (
        <svg
          className="board-arrows"
          viewBox="0 0 8 8"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <marker
              id="board-arrow-head"
              viewBox="0 0 4 4"
              refX="3.7"
              refY="2"
              markerWidth="1.7"
              markerHeight="1.7"
              markerUnits="strokeWidth"
              orient="auto"
            >
              <path className="board-arrow-head" d="M0 0 L4 2 L0 4 z" />
            </marker>
          </defs>
          {arrows.map((arrow) => {
            const line = arrowLine(arrow);
            return (
              <line
                key={`${arrow.from}-${arrow.to}`}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                markerEnd="url(#board-arrow-head)"
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
