import { Handshake, Trophy } from 'lucide-react';
import Piece from './Piece.jsx';

const CONFETTI_COLORS = ['#ff4fa3', '#7c4dff', '#5ff0ff', '#ffd166', '#f4efff'];

const CONFETTI = Array.from({ length: 44 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  delay: ((index * 7) % 12) * 0.1,
  duration: 2.1 + (((index * 5) % 9) * 0.16),
  drift: ((index % 5) - 2) * 26,
  spin: (index % 2 === 0 ? 1 : -1) * (200 + ((index * 53) % 420)),
  color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  size: 7 + (index % 4) * 2,
  round: index % 3 === 0,
}));

const EMBERS = Array.from({ length: 26 }, (_, index) => ({
  left: (index * 41 + 7) % 100,
  delay: ((index * 5) % 10) * 0.12,
  duration: 1.8 + (((index * 3) % 8) * 0.18),
  drift: ((index % 5) - 2) * 20,
  size: 4 + (index % 3) * 2,
}));

/** Victory, defeat or draw animation shown over the board when a game ends. */
export default function WinOverlay({ winner, playerColor, draw = false }) {
  const youWin = !draw && winner === playerColor;
  const kind = draw ? 'is-draw' : youWin ? 'is-win' : 'is-loss';
  return (
    <div className={`win-overlay ${kind}`} aria-hidden="true">
      <span className="win-rays" />
      <span className="win-glow" />
      {!draw &&
        (youWin ? (
          <div className="win-confetti">
            {CONFETTI.map((piece, index) => (
              <i
                key={index}
                className={piece.round ? 'is-round' : ''}
                style={{
                  '--left': `${piece.left}%`,
                  '--delay': `${piece.delay}s`,
                  '--duration': `${piece.duration}s`,
                  '--drift': `${piece.drift}px`,
                  '--spin': `${piece.spin}deg`,
                  '--color': piece.color,
                  '--size': `${piece.size}px`,
                }}
              />
            ))}
          </div>
        ) : (
          <div className="win-embers">
            {EMBERS.map((ember, index) => (
              <i
                key={index}
                style={{
                  '--left': `${ember.left}%`,
                  '--delay': `${ember.delay}s`,
                  '--duration': `${ember.duration}s`,
                  '--drift': `${ember.drift}px`,
                  '--size': `${ember.size}px`,
                }}
              />
            ))}
          </div>
        ))}
      <div className="win-card">
        <span className="win-badge">
          {draw ? (
            <Handshake size={32} strokeWidth={2} />
          ) : youWin ? (
            <Trophy size={34} strokeWidth={2} />
          ) : (
            <Piece color={winner} type="k" />
          )}
        </span>
        <span className="win-eyebrow">{draw ? 'Draw' : youWin ? 'Victory' : 'Defeat'}</span>
        <h2 className="win-title">{draw ? 'Threefold draw' : youWin ? 'You win!' : 'Bot wins'}</h2>
        <p className="win-sub">
          {draw
            ? 'The same position appeared three times.'
            : youWin
              ? 'You captured the enemy king.'
              : 'Super Move Bot captured your king.'}
        </p>
      </div>
    </div>
  );
}
