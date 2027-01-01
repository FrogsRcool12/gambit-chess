import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import Piece from './Piece.jsx';
import {
  fileOf,
  idx,
  rankOf,
  sqName,
  unitValue,
} from '../engine/superchess/index.js';
import { PIECE_NAME } from '../lib/chessView.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export default function Board({
  board,
  orientation,
  selected,
  targets,
  affected,
  affectedKind,
  lastSquares,
  advice,
  danger,
  positionKey,
  onSquareClick,
  interactive,
}) {
  // Right-click drag draws a plan arrow. Right-click a square clears its arrows.
  const [arrows, setArrows] = useState([]);
  const [arrowFrom, setArrowFrom] = useState(null);

  useEffect(() => {
    setArrows([]);
    setArrowFrom(null);
  }, [positionKey]);

  useEffect(() => {
    if (arrowFrom == null) return undefined;
    const clear = () => setArrowFrom(null);
    window.addEventListener('mouseup', clear);
    return () => window.removeEventListener('mouseup', clear);
  }, [arrowFrom]);

  function squareCenter(square) {
    const f = fileOf(square);
    const r = rankOf(square);
    const col = orientation === 'w' ? f : 7 - f;
    const row = orientation === 'w' ? 7 - r : r;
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
    if (event.button !== 2 || arrowFrom == null) return;
    event.preventDefault();
    if (arrowFrom === square) {
      setArrows((list) =>
        list.filter((arrow) => arrow.from !== square && arrow.to !== square),
      );
    } else {
      const from = arrowFrom;
      setArrows((list) => [
        ...list.filter((arrow) => !(arrow.from === from && arrow.to === square)),
        { from, to: square },
      ]);
    }
    setArrowFrom(null);
  }

  const affectedSet = new Set(affected ?? []);
  const lastSet = new Set(lastSquares ?? []);
  const fileOrder = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const rankOrder = orientation === 'w' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const squares = [];

  for (const rankIndex of rankOrder) {
    for (const fileIndex of fileOrder) {
      const square = idx(fileIndex, rankIndex);
      const piece = board[square];
      squares.push({
        square,
        fileIndex,
        rankIndex,
        piece,
        isLight: (fileIndex + rankIndex) % 2 === 1,
        target: targets?.get(square) ?? null,
      });
    }
  }

  return (
    <div
      className={`board ${interactive ? 'is-interactive' : ''}`}
      role="group"
      aria-label="Supermove Chess board"
      onContextMenu={(event) => event.preventDefault()}
    >
      {squares.map((entry, displayIndex) => {
        const displayRow = Math.floor(displayIndex / 8);
        const displayCol = displayIndex % 8;
        const showFile = displayRow === 7;
        const showRank = displayCol === 0;
        const name = sqName(entry.square);
        const { piece, target } = entry;

        const classes = ['square', entry.isLight ? 'is-light' : 'is-dark'];
        if (lastSet.has(entry.square)) classes.push('is-last');
        if (selected === entry.square) classes.push('is-selected');
        if (affectedSet.has(entry.square)) {
          classes.push(affectedKind === 'teleport' ? 'is-teleport-zone' : 'is-affected');
        }
        if (advice && (advice.from === entry.square || advice.to === entry.square)) {
          classes.push(entry.square === advice.to ? 'is-advice-to' : 'is-advice-from');
        }
        if (danger === entry.square) classes.push('is-in-danger');
        if (target) {
          classes.push('is-target');
          if (target === 'capture') classes.push('is-capture');
          else if (target === 'quiet') classes.push('is-quiet-target');
          else if (target === 'teleport') classes.push('is-teleport-target');
          else classes.push('is-super-target');
        }

        const pieceLabel = piece
          ? `${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAME[piece.type]}${
              piece.mounted ? ' carrying a pawn' : ''
            }${piece.cursed ? ', cursed' : ''}`
          : 'empty square';
        const label = [
          name,
          pieceLabel,
          danger === entry.square ? 'in danger' : null,
          selected === entry.square ? 'selected' : null,
          target ? 'highlighted target' : null,
        ]
          .filter(Boolean)
          .join(', ');

        const worth = piece ? unitValue(piece) : 0;
        const mountedCursed = Boolean(piece?.mounted?.cursed);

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
            data-square={name}
          >
            {danger === entry.square && (
              <span className="check-glow" aria-hidden="true" />
            )}
            {target === 'quiet' && (
              <span className="move-hint move-hint--quiet" aria-hidden="true" />
            )}
            {target === 'capture' && (
              <span className="move-hint move-hint--capture" aria-hidden="true" />
            )}
            {target === 'super' && (
              <span className="move-hint move-hint--super" aria-hidden="true" />
            )}
            {target === 'teleport' && (
              <span className="move-hint move-hint--teleport" aria-hidden="true" />
            )}

            {piece && (
              <>
                <Piece color={piece.color} type={piece.type} />
                {worth === 1 && (
                  <span className="value-badge" title="Worth 1 elixir">
                    1
                  </span>
                )}
                {piece.mounted && (
                  <span
                    className={`mount-badge ${mountedCursed ? 'is-cursed' : ''}`}
                    title={
                      mountedCursed
                        ? 'Carrying a cursed pawn (supermoves locked)'
                        : 'Carrying a pawn (worth 1 elixir)'
                    }
                  >
                    <Piece color={piece.color} type="p" />
                  </span>
                )}
                {piece.cursed && (
                  <span className="curse-badge" title="Cursed: supermoves locked">
                    <Lock size={9} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </>
            )}

            {showRank && (
              <span className="coord coord--rank" aria-hidden="true">
                {entry.rankIndex + 1}
              </span>
            )}
            {showFile && (
              <span className="coord coord--file" aria-hidden="true">
                {FILES[entry.fileIndex]}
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
