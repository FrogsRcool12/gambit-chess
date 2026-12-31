import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CircleAlert,
  FlipVertical2,
  Handshake,
  Plus,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import Board from './components/Board.jsx';
import MoveList from './components/MoveList.jsx';
import Piece from './components/Piece.jsx';
import PlayerBar from './components/PlayerBar.jsx';
import SetupModal from './components/SetupModal.jsx';
import { LEVELS } from './engine/levels.js';
import { startBotMove } from './engine/botClient.js';
import {
  COLOR_NAME,
  PIECE_NAME,
  makeSnapshot,
  otherColor,
} from './lib/chessView.js';

const PROMOTION_CHOICES = ['q', 'r', 'b', 'n'];
const NEXT_PIECES = ['p', 'n', 'b', 'r', 'q', 'k'];
const BOT_DELAY_MS = 420;

const DRAW_REASONS = {
  insufficient: 'Not enough pieces remain to force a checkmate.',
  repetition: 'The same position appeared three times.',
  fifty: 'Fifty moves passed without a pawn move or capture.',
  other: 'Neither side can force a win.',
};

function describeStatus(view, playerColor, thinking, botError) {
  if (botError) {
    return {
      title: 'The bot hit a snag.',
      detail: botError,
      tone: 'error',
      badge: 'error',
    };
  }

  if (view.outcome?.type === 'checkmate') {
    const youWin = view.outcome.winner === playerColor;
    return {
      title: youWin ? 'Checkmate. You win.' : 'Checkmate. Bot wins.',
      detail: youWin
        ? 'A clean finish. Play it back or start again.'
        : 'The bot found the finish. Take the move back or start again.',
      tone: youWin ? 'win' : 'loss',
      badge: 'trophy',
    };
  }

  if (view.outcome?.type === 'stalemate') {
    return {
      title: 'Stalemate.',
      detail: 'No legal moves remain, and neither king is in check. This game is a draw.',
      tone: 'draw',
      badge: 'draw',
    };
  }

  if (view.outcome?.type === 'draw') {
    return {
      title: 'A draw.',
      detail: DRAW_REASONS[view.outcome.reason] ?? DRAW_REASONS.other,
      tone: 'draw',
      badge: 'draw',
    };
  }

  if (thinking || view.turn !== playerColor) {
    return {
      title: 'Bot is thinking.',
      detail: 'Super Move Bot is working on a reply.',
      tone: 'thinking',
      badge: thinking ? 'thinking' : 'turn',
    };
  }

  if (view.inCheck) {
    return {
      title: 'Check.',
      detail: 'Your king is under attack. Find a way out.',
      tone: 'check',
      badge: 'turn',
    };
  }

  return {
    title: 'Your move.',
    detail:
      view.history.length === 0
        ? `You play ${COLOR_NAME[playerColor]}. Pick a piece to begin.`
        : `You play ${COLOR_NAME[playerColor]}. Pick a piece, then a highlighted square.`,
    tone: 'turn',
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
      {badge === 'draw' && <Handshake size={22} strokeWidth={1.8} />}
      {badge === 'error' && <CircleAlert size={22} strokeWidth={1.9} />}
      {badge === 'turn' && <Piece color={turnColor} type="k" />}
    </div>
  );
}

export default function App() {
  const gameRef = useRef(null);
  if (!gameRef.current) gameRef.current = new Chess();

  const [view, setView] = useState(() => makeSnapshot(gameRef.current));
  const [playerColor, setPlayerColor] = useState('w');
  const [level, setLevel] = useState('club');
  const [orientation, setOrientation] = useState('w');
  const [selected, setSelected] = useState(null);
  const [promo, setPromo] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [botError, setBotError] = useState(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [gameId, setGameId] = useState(0);

  const botRequestRef = useRef({ id: 0, handle: null });

  function cancelBot() {
    botRequestRef.current.id += 1;
    botRequestRef.current.handle?.cancel();
    botRequestRef.current.handle = null;
    setThinking(false);
  }

  const outcomeType = view.outcome?.type ?? null;

  // The bot moves whenever it is its turn. Each request gets an id so stale
  // replies are ignored after undo, a new game, or a level change.
  useEffect(() => {
    if (outcomeType || view.turn === playerColor || botError) return undefined;

    const reqId = ++botRequestRef.current.id;
    setThinking(true);

    const timer = window.setTimeout(() => {
      if (botRequestRef.current.id !== reqId) return;

      const handle = startBotMove(view.fen, level);
      botRequestRef.current.handle = handle;

      handle.promise
        .then((result) => {
          if (botRequestRef.current.id !== reqId) return;
          botRequestRef.current.handle = null;

          try {
            if (!result?.move) throw new Error('The bot had no move.');
            gameRef.current.move(result.move);
            setThinking(false);
            setView(makeSnapshot(gameRef.current));
          } catch (error) {
            console.error('Bot move failed', error);
            setThinking(false);
            setBotError(
              'The bot could not finish its move. Start a new game or undo your last move.',
            );
          }
        })
        .catch((error) => {
          if (botRequestRef.current.id !== reqId) return;
          botRequestRef.current.handle = null;
          console.error('Bot request failed', error);
          setThinking(false);
          setBotError(
            'The bot could not finish its move. Start a new game or undo your last move.',
          );
        });
    }, BOT_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
      if (botRequestRef.current.id === reqId) {
        botRequestRef.current.id += 1;
        botRequestRef.current.handle?.cancel();
        botRequestRef.current.handle = null;
      }
    };
  }, [view.fen, view.turn, playerColor, level, gameId, botError, outcomeType]);

  useEffect(() => {
    if (!promo) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setPromo(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [promo]);

  // Arrow keys step back and forward through the game. null means "live".
  const [reviewPly, setReviewPly] = useState(null);

  useEffect(() => {
    setReviewPly(null);
  }, [view.fen]);

  const reviewView = useMemo(() => {
    if (reviewPly === null) return null;
    const moves = gameRef.current.history({ verbose: true });
    const replay = new Chess();
    for (let index = 0; index < reviewPly && index < moves.length; index += 1) {
      const move = moves[index];
      replay.move({ from: move.from, to: move.to, promotion: move.promotion });
    }
    return makeSnapshot(replay);
  }, [reviewPly, view.fen]);

  useEffect(() => {
    function onReviewKey(event) {
      if (promo || setupOpen) return;
      const total = view.history.length;
      if (total === 0) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setReviewPly((current) => {
          const base = current === null ? total : current;
          return Math.max(0, base - 1);
        });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setReviewPly((current) => {
          if (current === null) return null;
          const next = current + 1;
          return next >= total ? null : next;
        });
      } else if (event.key === 'Escape') {
        setReviewPly(null);
      }
    }

    window.addEventListener('keydown', onReviewKey);
    return () => window.removeEventListener('keydown', onReviewKey);
  }, [promo, setupOpen, view.history.length]);

  const displayView = reviewView ?? view;
  const reviewing = reviewPly !== null;

  const interactive =
    !reviewing &&
    !view.outcome &&
    view.turn === playerColor &&
    !thinking &&
    !botError &&
    !promo;
  const playerMoveCount = view.history.filter(
    (move) => move.color === playerColor,
  ).length;
  const canUndo = playerMoveCount > 0;

  function commitMove(move) {
    try {
      gameRef.current.move(move);
    } catch (error) {
      console.error('Illegal move', error);
      setSelected(null);
      setPromo(null);
      return;
    }
    setSelected(null);
    setPromo(null);
    setView(makeSnapshot(gameRef.current));
  }

  function handleSquareClick(square) {
    if (!interactive) return;

    if (selected) {
      const options = view.legalMoves.filter(
        (move) => move.from === selected && move.to === square,
      );

      if (options.length > 0) {
        if (options.some((move) => move.promotion)) {
          setPromo({ from: selected, to: square });
          return;
        }
        commitMove({ from: selected, to: square });
        return;
      }
    }

    const piece = gameRef.current.get(square);
    if (piece && piece.color === playerColor) {
      setSelected(selected === square ? null : square);
    } else {
      setSelected(null);
    }
  }

  function handlePromotion(type) {
    if (!promo) return;
    commitMove({ from: promo.from, to: promo.to, promotion: type });
  }

  function handleUndo() {
    if (!canUndo) return;

    cancelBot();
    setBotError(null);

    const game = gameRef.current;
    const total = game.history().length;
    let count;

    if (view.outcome) {
      count = view.turn === playerColor ? 2 : 1;
    } else if (view.turn === playerColor) {
      count = 2;
    } else {
      count = 1;
    }

    count = Math.min(count, total);
    for (let index = 0; index < count; index += 1) game.undo();

    setSelected(null);
    setPromo(null);
    setView(makeSnapshot(game));
  }

  function handleFlip() {
    setOrientation((current) => (current === 'w' ? 'b' : 'w'));
  }

  function startNewGame({ side, level: nextLevel }) {
    cancelBot();

    const resolved =
      side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;

    gameRef.current = new Chess();
    setPlayerColor(resolved);
    setLevel(nextLevel);
    setOrientation(resolved);
    setSelected(null);
    setPromo(null);
    setBotError(null);
    setSetupOpen(false);
    setView(makeSnapshot(gameRef.current));
    setGameId((id) => id + 1);
  }

  const status = describeStatus(view, playerColor, thinking, botError);
  const topColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor = otherColor(topColor);
  const fullMoves =
    Math.floor(view.history.length / 2) + (view.history.length % 2);

  function playerBarProps(color) {
    return {
      color,
      isBot: color !== playerColor,
      levelLabel: LEVELS[level].label,
      active: !view.outcome && view.turn === color && !reviewing,
      thinking: thinking && !reviewing,
      winner: view.outcome?.winner === color,
      captured: displayView.capturedBy[color],
      lead:
        displayView.material[color] - displayView.material[otherColor(color)],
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
          <span>
            Supermoves<span className="soon-long"> coming soon</span>
          </span>
        </span>
      </header>

      <main className="game-layout">
        <section className="board-column" aria-label="Game board">
          <PlayerBar {...playerBarProps(topColor)} />

          <div className="board-frame">
            <Board
              board={displayView.board}
              orientation={orientation}
              selected={reviewing ? null : selected}
              legalMoves={displayView.legalMoves}
              lastMove={displayView.lastMove}
              checkSquare={displayView.checkSquare}
              positionFen={displayView.fen}
              onSquareClick={handleSquareClick}
              interactive={interactive}
            />

            {reviewing && (
              <div className="review-pill">
                <span>
                  Move {reviewPly} of {view.history.length}
                </span>
                <button type="button" onClick={() => setReviewPly(null)}>
                  Live
                </button>
              </div>
            )}

            {promo && (
              <div
                className="promo-backdrop"
                onMouseDown={() => setPromo(null)}
              >
                <div
                  className="promo-card"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="promo-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
                  <span className="eyebrow eyebrow--accent">Pawn promotion</span>
                  <h2 id="promo-title">Choose your piece.</h2>
                  <div className="promo-options">
                    {PROMOTION_CHOICES.map((type) => (
                      <button
                        type="button"
                        key={type}
                        className="promo-option"
                        onClick={() => handlePromotion(type)}
                        aria-label={`Promote to ${PIECE_NAME[type]}`}
                      >
                        <Piece color={playerColor} type={type} />
                        <span className="promo-name">{PIECE_NAME[type]}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="promo-cancel"
                    onClick={() => setPromo(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <PlayerBar {...playerBarProps(bottomColor)} />
        </section>

        <aside className="side-panel" aria-label="Game controls and moves">
          <section className="status-card" aria-live="polite">
            <div className="status-head">
              <div>
                <span className="eyebrow">Classic match</span>
                <h1>{status.title}</h1>
                <p>{status.detail}</p>
              </div>
              <StatusBadge badge={status.badge} turnColor={view.turn} />
            </div>

            <div className="control-row">
              <button
                type="button"
                className="btn btn--ghost"
                onClick={handleUndo}
                disabled={!canUndo}
              >
                <Undo2 size={16} strokeWidth={2.1} aria-hidden="true" />
                Undo
              </button>
              <button type="button" className="btn btn--ghost" onClick={handleFlip}>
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

          <section className="moves-card" aria-label="Score sheet">
            <div className="panel-head">
              <h2>Score sheet</h2>
              <span className="panel-meta">
                {fullMoves === 0
                  ? 'No moves'
                  : `${fullMoves} ${fullMoves === 1 ? 'move' : 'moves'}`}
              </span>
            </div>
            <MoveList history={view.history} />
          </section>

          <section className="next-card" aria-label="Coming next">
            <div className="next-head">
              <span className="next-icon" aria-hidden="true">
                <Sparkles size={15} strokeWidth={2.1} />
              </span>
              <span className="eyebrow eyebrow--accent">Coming next</span>
            </div>
            <h2>Every piece gets a supermove.</h2>
            <p>
              We&apos;re starting with classic chess. The board is ready for
              what comes next.
            </p>
            <div className="next-pieces" aria-hidden="true">
              {NEXT_PIECES.map((type) => (
                <span className="next-piece" key={type}>
                  <Piece color="w" type={type} />
                </span>
              ))}
            </div>
          </section>
        </aside>
      </main>

      {setupOpen && (
        <SetupModal
          initialSide={playerColor}
          initialLevel={level}
          onClose={() => setSetupOpen(false)}
          onStart={startNewGame}
        />
      )}
    </div>
  );
}
