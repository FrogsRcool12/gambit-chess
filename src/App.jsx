import {
  CircleAlert,
  FlipVertical2,
  Handshake,
  Plus,
  Sparkles,
  TriangleAlert,
  Trophy,
  Undo2,
} from 'lucide-react';
import Board from './components/Board.jsx';
import GameFx from './components/GameFx.jsx';
import MoveList from './components/MoveList.jsx';
import Piece from './components/Piece.jsx';
import PlayerBar from './components/PlayerBar.jsx';
import SetupModal from './components/SetupModal.jsx';
import SupermovePanel from './components/SupermovePanel.jsx';
import WinOverlay from './components/WinOverlay.jsx';
import { kingDangerSquare } from './engine/superchess/index.js';
import { LEVELS } from './engine/levels.js';
import { useSupermoveGame } from './game/useSupermove.js';
import {
  COLOR_NAME,
  PIECE_NAME,
  capturedByColor,
  materialTotals,
  otherColor,
} from './lib/chessView.js';

const PROMOTION_CHOICES = ['q', 'r', 'b', 'n'];

function describeStatus(state, playerColor, thinking, botError, actionCount) {
  if (botError) {
    return { title: 'The bot hit a snag.', detail: botError, badge: 'error' };
  }
  if (state.outcome?.type === 'king-captured') {
    const youWin = state.outcome.winner === playerColor;
    return {
      title: youWin ? 'King captured. You win.' : 'Your king was captured.',
      detail: youWin
        ? 'The enemy king is gone. Play it back or start again.'
        : 'The bot took your king. Undo or start a new game.',
      badge: 'trophy',
    };
  }
  if (state.outcome?.type === 'threefold-repetition') {
    return {
      title: 'Draw by repetition.',
      detail: 'The same position appeared three times. Undo or start a new game.',
      badge: 'draw',
    };
  }
  if (thinking || state.turn !== playerColor) {
    return {
      title: 'Bot is thinking.',
      detail: 'Super Move Bot is weighing moves, elixir and supermoves.',
      badge: thinking ? 'thinking' : 'turn',
    };
  }
  if (actionCount === 0) {
    return {
      title: 'No actions left.',
      detail: 'You have no move or supermove. Pass the turn to continue.',
      badge: 'turn',
    };
  }
  return {
    title: 'Your move.',
    detail:
      state.history.length === 0
        ? `You play ${COLOR_NAME[playerColor]}. Capture the enemy king to win.`
        : 'Pick a piece, then a square or one of its supermoves.',
    badge: 'turn',
  };
}

function StatusBadge({ badge, turnColor }) {
  return (
    <div className="status-badge" data-badge={badge} aria-hidden="true">
      {badge === 'thinking' && (
        <span className="thinking-dots">
          <i />
          <i />
          <i />
        </span>
      )}
      {badge === 'trophy' && <Trophy size={22} strokeWidth={1.9} />}
      {badge === 'draw' && <Handshake size={22} strokeWidth={1.9} />}
      {badge === 'error' && <CircleAlert size={22} strokeWidth={1.9} />}
      {badge === 'turn' && <Piece color={turnColor} type="k" />}
    </div>
  );
}

export default function App() {
  const game = useSupermoveGame();
  const {
    state,
    states,
    displayState,
    reviewing,
    reviewPly,
    setReviewPly,
    playerColor,
    level,
    orientation,
    selected,
    selectedPiece,
    cards,
    elixir,
    mode,
    promo,
    recommendation,
    advisorNote,
    diBusy,
    notice,
    thinking,
    botError,
    gameId,
    setupOpen,
    setSetupOpen,
    canUndo,
    canPass,
    actions,
    interactive,
    boardTargets,
    affected,
    affectedKind,
  } = game;

  const capturedBy = capturedByColor(displayState);
  const material = materialTotals(capturedBy);
  const status = describeStatus(state, playerColor, thinking, botError, actions.length);
  // A warning like check in regular chess: the player's king is under attack.
  const dangerSquare =
    !reviewing && !state.outcome
      ? kingDangerSquare(displayState, playerColor)
      : null;
  const kingDanger = dangerSquare !== null;

  const topColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor = otherColor(topColor);
  const actionCount = states.length - 1;

  function playerBarProps(color) {
    return {
      color,
      isBot: color !== playerColor,
      levelLabel: LEVELS[level].label,
      active: !state.outcome && state.turn === color && !reviewing,
      thinking: thinking && !reviewing,
      winner: state.outcome?.winner === color,
      inDanger: kingDanger && color === playerColor,
      captured: capturedBy[color],
      lead: material[color] - material[otherColor(color)],
      elixir: displayState.elixir[color],
      liveElixir: state.elixir[color],
    };
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Piece color="w" type="n" className="brand-piece" />
          </span>
          <span className="brand-name">Super Move</span>
          <span className="brand-tag">Chess</span>
        </div>
        <span className="soon-pill">
          <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
          <span>King capture wins</span>
        </span>
      </header>

      <main className="game-layout">
        <section className="board-column" aria-label="Game board">
          <PlayerBar {...playerBarProps(topColor)} />

          <div className="board-frame">
            <Board
              board={displayState.board}
              orientation={orientation}
              selected={reviewing ? null : selected}
              targets={boardTargets}
              affected={affected}
              affectedKind={affectedKind}
              lastSquares={displayState.lastSquares}
              advice={reviewing ? null : recommendation}
              danger={dangerSquare}
              resetKey={gameId}
              positionKey={`${states.length}-${reviewPly ?? 'live'}`}
              onSquareClick={game.handleSquareClick}
              interactive={interactive}
            />

            {!reviewing && state.outcome && (
              <WinOverlay
                key={`${states.length}-${state.outcome.type}`}
                winner={state.outcome.winner}
                draw={state.outcome.type === 'threefold-repetition'}
                playerColor={playerColor}
              />
            )}

            {reviewing && (
              <div className="review-pill">
                <span>
                  {reviewPly === 0 ? 'Start position' : `Action ${reviewPly} of ${actionCount}`}
                </span>
                <button type="button" onClick={() => setReviewPly(null)}>
                  Live
                </button>
              </div>
            )}

            {promo && (
              <div className="promo-backdrop" onMouseDown={game.handlePromoCancel}>
                <div
                  className="promo-card"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="promo-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <span className="eyebrow eyebrow--accent">{promo.eyebrow}</span>
                  <h2 id="promo-title">{promo.title}</h2>
                  <div className="promo-options">
                    {PROMOTION_CHOICES.map((type) => (
                      <button
                        type="button"
                        key={type}
                        className="promo-option"
                        onClick={() => game.handlePromotion(type)}
                        aria-label={`Promote to ${PIECE_NAME[type]}`}
                      >
                        <Piece color={promo.color} type={type} />
                        <span className="promo-name">{PIECE_NAME[type]}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="promo-cancel" onClick={game.handlePromoCancel}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <PlayerBar {...playerBarProps(bottomColor)} />
        </section>

        <aside className="side-panel" aria-label="Game controls and supermoves">
          <section className="status-card" aria-live="polite">
            <div className="status-head">
              <div>
                <span className="eyebrow">Supermove match</span>
                <h1>{status.title}</h1>
                <p>{status.detail}</p>
              </div>
              <StatusBadge badge={status.badge} turnColor={state.turn} />
            </div>

            {kingDanger && (
              <p className="status-warning" role="alert">
                <TriangleAlert size={16} strokeWidth={2.4} aria-hidden="true" />
                <span>
                  <strong>Your king is in danger!</strong> An enemy piece can
                  capture it.
                </span>
              </p>
            )}

            {notice && (
              <p className="status-notice" role="alert">
                {notice}
              </p>
            )}

            <div className="control-row">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={game.handleUndo}
                disabled={!canUndo}
              >
                <Undo2 size={16} strokeWidth={2.1} aria-hidden="true" />
                Undo
              </button>
              <button type="button" className="btn btn--ghost" onClick={game.handleFlip}>
                <FlipVertical2 size={16} strokeWidth={2.1} aria-hidden="true" />
                Flip
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setSetupOpen(true)}
              >
                <Plus size={17} strokeWidth={2.3} aria-hidden="true" />
                New game
              </button>
            </div>
          </section>

          <SupermovePanel
            piece={selectedPiece}
            cards={cards}
            elixir={elixir}
            mode={mode}
            recommendation={recommendation}
            advisorNote={advisorNote}
            diBusy={diBusy}
            interactive={interactive}
            canPass={canPass}
            turnColor={playerColor}
            onCardClick={game.handleCardClick}
            onConfirm={game.handleConfirm}
            onCursePart={game.handleCursePart}
            onCancel={game.handleCancel}
            onPass={game.handlePass}
            onPlayAdvice={game.handlePlayAdvice}
            onDismissAdvice={game.handleDismissAdvice}
          />

          <section className="moves-card" aria-label="Score sheet">
            <div className="panel-head">
              <h2>Score sheet</h2>
              <span className="panel-meta">
                {displayState.history.length === 0
                  ? 'No actions'
                  : `${displayState.history.length} ${
                      displayState.history.length === 1 ? 'action' : 'actions'
                    }`}
              </span>
            </div>
            <MoveList history={displayState.history} />
          </section>
        </aside>
      </main>

      <GameFx entry={state.lastEntry} token={states.length} />

      {setupOpen && (
        <SetupModal
          initialSide={playerColor}
          initialLevel={level}
          onClose={() => setSetupOpen(false)}
          onStart={game.startNewGame}
        />
      )}
    </div>
  );
}
