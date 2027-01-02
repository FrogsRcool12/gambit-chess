import { useEffect, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import Piece from './Piece.jsx';
import { COLOR_NAME } from '../lib/chessView.js';

const GLYPH_ORDER = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };

export default function PlayerBar({
  color,
  isBot,
  levelLabel,
  active,
  thinking,
  winner,
  captured,
  lead,
  elixir,
  liveElixir,
  inDanger,
}) {
  const colorName = COLOR_NAME[color];
  const pieces = captured
    .map((type, index) => ({ type, index }))
    .sort((a, b) => GLYPH_ORDER[a.type] - GLYPH_ORDER[b.type]);
  const [gain, setGain] = useState(null);
  const prevRef = useRef({ color, liveElixir });
  const gainSeqRef = useRef(0);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { color, liveElixir };
    // A bar can switch sides after Flip: do not report a false gain.
    if (prev.color !== color) {
      setGain(null);
      return undefined;
    }
    // Watch the live state, not the review view: stepping through history
    // must not replay the gain popup.
    const delta = liveElixir - prev.liveElixir;
    if (delta <= 0) {
      if (delta < 0) setGain(null);
      return undefined;
    }
    gainSeqRef.current += 1;
    const id = gainSeqRef.current;
    setGain({ id, amount: delta });
    // Remove the popup after its animation so the bar stays clean.
    const timer = window.setTimeout(() => {
      setGain((current) => (current && current.id === id ? null : current));
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [color, liveElixir]);

  let stateText = colorName;
  if (winner) stateText = 'Winner';
  else if (inDanger) stateText = 'King in danger';
  else if (active) stateText = thinking && isBot ? 'Thinking' : 'To move';

  return (
    <div
      className={`player-bar ${active ? 'is-active' : ''} ${
        winner ? 'is-winner' : ''
      }`}
    >
      <div className={`avatar ${isBot ? 'avatar--bot' : 'avatar--human'}`}>
        {isBot ? (
          <Piece color="w" type="n" className="avatar-piece" />
        ) : (
          <span aria-hidden="true">Y</span>
        )}
      </div>

      <div className="player-main">
        <div className="player-name-row">
          <span className="player-name">{isBot ? 'Super Move Bot' : 'You'}</span>
          <span className={`player-tag ${isBot ? '' : 'player-tag--you'}`}>
            {isBot ? levelLabel : 'Player'}
          </span>
        </div>

        <div className="player-sub">
          <span className={`color-dot color-dot--${color}`} aria-hidden="true" />
          <span>{colorName}</span>
          <span className="sub-sep" aria-hidden="true">
            ·
          </span>
          {pieces.length > 0 ? (
            <span
              className="captured-list"
              aria-label={`${colorName} has captured ${pieces.length} ${
                pieces.length === 1 ? 'piece' : 'pieces'
              }`}
            >
              {pieces.map(({ type, index }) => (
                <Piece
                  key={`${type}-${index}`}
                  color={color}
                  type={type}
                  className="captured-piece"
                />
              ))}
            </span>
          ) : (
            <span className="capture-empty">No captures yet</span>
          )}
          {lead > 0 && (
            <span
              className="lead-chip"
              title={`${colorName} is ahead by ${lead} ${
                lead === 1 ? 'point' : 'points'
              } of material`}
            >
              +{lead}
            </span>
          )}
        </div>
      </div>

      <div className="player-right">
        <span
          key={gain ? `gain-${gain.id}` : 'chip'}
          className={`elixir-chip ${elixir > 0 ? 'has-elixir' : ''} ${
            gain ? 'is-gaining' : ''
          }`}
          title={`${colorName} has ${elixir} elixir to spend on supermoves`}
          aria-label={`${colorName} elixir: ${elixir}`}
          data-elixir-color={color}
        >
          <span className="elixir-orb" aria-hidden="true" />
          <span className="elixir-value">{elixir}</span>
          <span className="elixir-label">Elixir</span>
          {gain && (
            <span className="elixir-gain" aria-hidden="true">
              +{gain.amount}
            </span>
          )}
        </span>
        <span
          className={`player-state ${active ? 'is-active' : ''} ${
            inDanger ? 'is-danger' : ''
          }`}
        >
          {inDanger ? (
            <TriangleAlert size={12} strokeWidth={2.6} aria-hidden="true" />
          ) : (
            active && <span className="state-dot" aria-hidden="true" />
          )}
          {stateText}
        </span>
      </div>
    </div>
  );
}
