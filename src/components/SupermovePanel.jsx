import { Check, Sparkles, X } from 'lucide-react';
import Piece from './Piece.jsx';
import { COLOR_NAME, PIECE_NAME } from '../lib/chessView.js';
import { sqName } from '../engine/superchess/index.js';

function adviceText(rec) {
  return `${sqName(rec.from)} → ${sqName(rec.to)}${rec.promotion ? `=${rec.promotion.toUpperCase()}` : ''}`;
}

export default function SupermovePanel({
  piece,
  cards,
  elixir,
  mode,
  recommendation,
  advisorNote,
  diBusy,
  interactive,
  canPass,
  turnColor,
  onCardClick,
  onConfirm,
  onCursePart,
  onCancel,
  onPass,
  onPlayAdvice,
  onDismissAdvice,
}) {
  const pieceName = piece
    ? `${COLOR_NAME[piece.color]} ${PIECE_NAME[piece.type]}${
        piece.type === 'n' && piece.mounted ? ' + mounted pawn' : ''
      }`
    : '';
  const character =
    piece?.type === 'n' && piece.mounted
      ? 'Mounted pair · worth 4 elixir'
      : piece?.cursed
        ? 'Cursed · supermoves locked'
        : '';

  const adviceBanner = recommendation && (
    <div className="advice-banner" role="status">
      <div className="advice-text">
        <span className="advice-label">
          <Sparkles size={12} strokeWidth={2.4} aria-hidden="true" />
          Stockfish suggests
        </span>
        <strong>{adviceText(recommendation)}</strong>
        <span className="advice-note">
          It ignores supermoves and elixir. Accept it or play another move.
        </span>
      </div>
      <div className="advice-actions">
        <button type="button" className="advice-btn advice-btn--play" onClick={onPlayAdvice} disabled={!interactive}>
          <Check size={12} strokeWidth={3} aria-hidden="true" />
          Play
        </button>
        <button type="button" className="advice-btn" onClick={onDismissAdvice}>
          <X size={12} strokeWidth={3} aria-hidden="true" />
          Hide
        </button>
      </div>
    </div>
  );

  return (
    <section className="super-card" aria-label="Supermoves">
      <div className="panel-head">
        <h2>Supermoves</h2>
        <span className="panel-meta">
          {piece ? `Elixir ${elixir}` : 'Elixir power'}
        </span>
      </div>

      {adviceBanner}

      {!piece ? (
        <div className="super-empty">
          <p className="super-empty-lead">
            {turnColor === 'b' && !interactive
              ? 'The bot is choosing its action.'
              : 'Select one of your pieces to see its supermoves.'}
          </p>
          <p className="super-tip">
            Destroying a piece earns elixir: pawn 1, knight or bishop 3, rook 5,
            original queen 9, promoted pieces 1. A mounted pair is worth 4.
            Capture the enemy king to win.
          </p>
          {canPass && (
            <button type="button" className="btn btn--accent super-pass" onClick={onPass}>
              No actions available — pass turn
            </button>
          )}
        </div>
      ) : (
        <div className="super-body">
          <div className="super-piece">
            <span className="super-piece-icon">
              <Piece color={piece.color} type={piece.type} />
            </span>
            <div className="super-piece-text">
              <span className="super-piece-name">{pieceName}</span>
              {character && <span className="super-piece-sub">{character}</span>}
            </div>
            <span
              className={`elixir-chip ${elixir > 0 ? 'has-elixir' : ''}`}
              title={`${COLOR_NAME[turnColor]} elixir: ${elixir}`}
            >
              <span className="elixir-orb" aria-hidden="true" />
              <span className="elixir-value">{elixir}</span>
              <span className="elixir-label">Elixir</span>
            </span>
          </div>

          {advisorNote && (
            <p className="advisor-note" role="status">
              {advisorNote}
            </p>
          )}

          <div className="super-list">
            {cards.map((card) => {
              const ready = card.status === 'ready';
              const active = mode?.id === card.id;
              const busy = card.id === 'divine-intervention' && diBusy;
              const advised = card.id === 'divine-intervention' && Boolean(recommendation);
              const gain =
                card.id === 'devolution' && piece.type === 'q'
                  ? piece.original
                    ? 9
                    : 1
                  : 0;
              const classes = ['super-item'];
              if (!ready) classes.push('is-locked');
              if (active) classes.push('is-active');
              if (busy) classes.push('is-busy');
              if (advised) classes.push('is-locked');
              if (card.id === 'dismount') classes.push('is-free');
              return (
                <button
                  type="button"
                  key={card.id}
                  className={classes.join(' ')}
                  onClick={() => onCardClick(card)}
                  disabled={!ready || !interactive || busy || advised}
                  aria-pressed={active}
                >
                  <span className="super-item-top">
                    <span className="super-item-name">{card.name}</span>
                    <span className="super-cost">
                      {gain > 0 ? (
                        <>
                          <span className="super-cost-gain">+{gain}</span>
                          <span className="super-cost-label">gained</span>
                        </>
                      ) : (
                        <>
                          <span className="super-cost-num">{card.cost}</span>
                          <span className="super-cost-label">{card.cost === 0 ? 'free' : 'elixir'}</span>
                        </>
                      )}
                    </span>
                  </span>
                  <span className="super-desc">{card.desc}</span>
                  {(busy || advised || card.hint) && (
                    <span className="super-hint">
                      {busy
                        ? 'Asking Stockfish…'
                        : advised
                          ? 'Advice is showing. Play it or hide it first.'
                          : card.hint}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {mode && mode.type === 'confirm' && (
            <div className="super-confirm">
              <span>
                {mode.id === 'random-teleport'
                  ? 'Teleport to a random highlighted square of the same color.'
                  : mode.id === 'mounted-pawn'
                    ? 'Board the knight in front of this pawn. Costs 2 elixir.'
                    : mode.id === 'queens-wrath'
                      ? 'Capture every highlighted enemy in reach.'
                      : 'Destroy every highlighted piece around the king.'}
              </span>
              <div className="super-confirm-actions">
                <button type="button" className="btn btn--accent super-go" onClick={onConfirm} disabled={!interactive}>
                  Confirm
                </button>
                <button type="button" className="btn btn--ghost super-cancel" onClick={onCancel}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {mode && mode.type === 'ability' && (
            <div className="super-confirm super-confirm--soft">
              <span>
                Pick a highlighted square
                {mode.id === 'curse-of-silence' ? ' with an enemy piece.' : ' to use the supermove.'}
              </span>
              <button type="button" className="btn btn--ghost super-cancel" onClick={onCancel}>
                Cancel
              </button>
            </div>
          )}

          {mode && mode.type === 'curse-choose' && (
            <div className="super-confirm">
              <span>Curse which part of the mounted pair on {sqName(mode.square)}?</span>
              <div className="super-confirm-actions">
                {mode.choices.map((choice) => (
                  <button
                    type="button"
                    key={choice.part}
                    className="btn btn--accent super-go"
                    onClick={() => onCursePart(choice.part)}
                  >
                    {choice.part === 'pawn' ? 'Cursed pawn' : 'Cursed knight'}
                  </button>
                ))}
                <button type="button" className="btn btn--ghost super-cancel" onClick={onCancel}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {canPass && (
            <button type="button" className="btn btn--accent super-pass" onClick={onPass}>
              No actions available — pass turn
            </button>
          )}
        </div>
      )}
    </section>
  );
}
