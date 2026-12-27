// Piece art: the Cburnett set by Colin M. L. Burnett (CC BY-SA 3.0).
import wK from '../assets/pieces/wK.svg';
import wQ from '../assets/pieces/wQ.svg';
import wR from '../assets/pieces/wR.svg';
import wB from '../assets/pieces/wB.svg';
import wN from '../assets/pieces/wN.svg';
import wP from '../assets/pieces/wP.svg';
import bK from '../assets/pieces/bK.svg';
import bQ from '../assets/pieces/bQ.svg';
import bR from '../assets/pieces/bR.svg';
import bB from '../assets/pieces/bB.svg';
import bN from '../assets/pieces/bN.svg';
import bP from '../assets/pieces/bP.svg';

const PIECE_SRC = {
  w: { k: wK, q: wQ, r: wR, b: wB, n: wN, p: wP },
  b: { k: bK, q: bQ, r: bR, b: bB, n: bN, p: bP },
};

export default function Piece({ color, type, className = '' }) {
  return (
    <img
      className={`piece piece--${color} ${className}`.trim()}
      src={PIECE_SRC[color][type]}
      alt=""
      aria-hidden="true"
      draggable="false"
    />
  );
}
