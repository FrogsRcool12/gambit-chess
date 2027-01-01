// Piece art: pixel sprite set drawn for this project with the Agent Sprite Forge
// skill (generate2dsprite), original art owned by this project.
import wK from '../assets/pieces/wK.png';
import wQ from '../assets/pieces/wQ.png';
import wR from '../assets/pieces/wR.png';
import wB from '../assets/pieces/wB.png';
import wN from '../assets/pieces/wN.png';
import wP from '../assets/pieces/wP.png';
import bK from '../assets/pieces/bK.png';
import bQ from '../assets/pieces/bQ.png';
import bR from '../assets/pieces/bR.png';
import bB from '../assets/pieces/bB.png';
import bN from '../assets/pieces/bN.png';
import bP from '../assets/pieces/bP.png';

const PIECE_SRC = {
  w: { k: wK, q: wQ, r: wR, b: wB, n: wN, p: wP },
  b: { k: bK, q: bQ, r: bR, b: bB, n: bN, p: bP },
};

export default function Piece({ color, type, className = '', ...rest }) {
  return (
    <img
      className={`piece piece--${color} piece--${type} ${className}`.trim()}
      src={PIECE_SRC[color][type]}
      alt=""
      aria-hidden="true"
      draggable="false"
      {...rest}
    />
  );
}
