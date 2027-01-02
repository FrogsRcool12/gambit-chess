import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Shuffle, X } from 'lucide-react';
import Piece from './Piece.jsx';
import { LEVELS, LEVEL_IDS } from '../engine/levels.js';

const SIDE_OPTIONS = [
  { id: 'w', label: 'White', hint: 'You move first' },
  { id: 'random', label: 'Random', hint: 'Coin toss' },
  { id: 'b', label: 'Black', hint: 'Bot moves first' },
];

export default function SetupModal({ initialSide, initialLevel, onClose, onStart }) {
  const [side, setSide] = useState(initialSide);
  const [level, setLevel] = useState(initialLevel);
  const startRef = useRef(null);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Layout effect: the scrollbar returns before the board measures its new game.
  useLayoutEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    startRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const levelMeta = LEVELS[level];
  const summary =
    side === 'random'
      ? `You get a random color against the ${levelMeta.label} bot.`
      : `You play ${side === 'w' ? 'White' : 'Black'} against the ${
          levelMeta.label
        } bot.`;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="setup-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="icon-button setup-close"
          onClick={onClose}
          aria-label="Close new game setup"
        >
          <X size={20} strokeWidth={2} />
        </button>

        <div className="setup-heading">
          <span className="eyebrow eyebrow--accent">New game</span>
          <h2 id="setup-title">Set up your next game.</h2>
          <p>Pick a side and a bot strength. You can change both again anytime.</p>
        </div>

        <fieldset className="setup-group">
          <legend>Play as</legend>
          <div className="side-options">
            {SIDE_OPTIONS.map((option) => {
              const selected = side === option.id;
              return (
                <button
                  type="button"
                  key={option.id}
                  className={`side-option ${selected ? 'is-selected' : ''}`}
                  onClick={() => setSide(option.id)}
                  aria-pressed={selected}
                >
                  <span className="side-option-icon">
                    {option.id === 'random' ? (
                      <Shuffle size={25} strokeWidth={1.8} />
                    ) : (
                      <Piece color={option.id} type="k" />
                    )}
                  </span>
                  <span className="side-option-label">{option.label}</span>
                  <span className="side-option-hint">{option.hint}</span>
                  {selected && (
                    <span className="option-check" aria-hidden="true">
                      <Check size={13} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="setup-group">
          <legend>Bot strength</legend>
          <div className="level-options">
            {LEVEL_IDS.map((id) => {
              const selected = level === id;
              const option = LEVELS[id];
              return (
                <button
                  type="button"
                  key={id}
                  className={`level-option ${selected ? 'is-selected' : ''}`}
                  onClick={() => setLevel(id)}
                  aria-pressed={selected}
                >
                  <span className="level-radio" aria-hidden="true">
                    {selected && <span />}
                  </span>
                  <span className="level-copy">
                    <span className="level-name">{option.label}</span>
                    <span className="level-blurb">{option.blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="setup-footer">
          <p className="setup-summary">{summary}</p>
          <button
            type="button"
            className="btn btn--accent setup-start"
            onClick={() => onStart({ side, level })}
            ref={startRef}
          >
            Start game
            <ArrowRight size={17} strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </div>
  );
}
