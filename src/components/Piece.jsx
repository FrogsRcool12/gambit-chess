import { PIECE_GLYPH } from '../lib/chessView.js';

export default function Piece({ color, type, className = '' }) {
  return (
    <span
      className={`piece piece--${color} ${className}`.trim()}
      aria-hidden="true"
    >
      {PIECE_GLYPH[type]}
    </span>
  );
}
