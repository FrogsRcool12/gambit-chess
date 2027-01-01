import { useEffect, useMemo, useRef, useState } from 'react';
import { startBotMove } from '../engine/botClient.js';
import {
  applyAction,
  createState,
  getAbilityAffected,
  getAbilityCards,
  getAbilityTargets,
  getActions,
} from '../engine/superchess/index.js';

const BOT_DELAY_MS = 380;

/** Game state, bot turn loop, history review and shared derived values. */
export function useGameCore() {
  const [states, setStates] = useState(() => [createState()]);
  const state = states[states.length - 1];
  const [playerColor, setPlayerColor] = useState('w');
  const [level, setLevel] = useState('club');
  const [orientation, setOrientation] = useState('w');
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState(null);
  const [promo, setPromo] = useState(null);
  const [recommendation, setRecommendation] = useState(null);
  const [advisorNote, setAdvisorNote] = useState(null);
  const [diBusy, setDiBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [botError, setBotError] = useState(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [gameId, setGameId] = useState(0);
  const [reviewPly, setReviewPly] = useState(null);

  const botRequestRef = useRef({ id: 0, handle: null });
  const diRequestRef = useRef(0);

  function cancelBot() {
    botRequestRef.current.id += 1;
    botRequestRef.current.handle?.cancel();
    botRequestRef.current.handle = null;
    setThinking(false);
  }

  const outcomeType = state.outcome?.type ?? null;

  // The bot acts whenever it is its turn. Each request has an id so stale
  // replies are ignored after undo, a new game, or a level change.
  useEffect(() => {
    if (outcomeType || state.turn === playerColor || botError) return undefined;
    const reqId = ++botRequestRef.current.id;
    setThinking(true);

    const timer = window.setTimeout(() => {
      if (botRequestRef.current.id !== reqId) return;
      const handle = startBotMove(state, level);
      botRequestRef.current.handle = handle;
      handle.promise
        .then((result) => {
          if (botRequestRef.current.id !== reqId) return;
          botRequestRef.current.handle = null;
          try {
            const action = result?.action;
            if (!action) throw new Error('The bot had no action.');
            const next = applyAction(state, action);
            setStates((prev) => [...prev, next]);
            setSelected(null);
            setMode(null);
            setRecommendation(null);
            setNotice(null);
            setThinking(false);
          } catch (error) {
            console.error('Bot action failed', error);
            setThinking(false);
            setBotError('The bot could not finish its action. Start a new game or undo your last action.');
          }
        })
        .catch((error) => {
          if (botRequestRef.current.id !== reqId) return;
          botRequestRef.current.handle = null;
          console.error('Bot request failed', error);
          setThinking(false);
          setBotError('The bot could not finish its action. Start a new game or undo your last action.');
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
  }, [state, playerColor, level, gameId, botError, outcomeType]);

  useEffect(() => {
    setReviewPly(null);
  }, [state]);

  useEffect(() => {
    if (!promo) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setPromo(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [promo]);

  useEffect(() => {
    function onReviewKey(event) {
      if (promo || setupOpen) return;
      const total = states.length;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setReviewPly((current) => {
          const base = current == null ? total - 1 : current;
          return Math.max(0, base - 1);
        });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setReviewPly((current) => {
          if (current == null) return null;
          const next = current + 1;
          return next >= total - 1 ? null : next;
        });
      } else if (event.key === 'Escape') {
        setReviewPly(null);
        setMode(null);
      }
    }
    window.addEventListener('keydown', onReviewKey);
    return () => window.removeEventListener('keydown', onReviewKey);
  }, [states.length, promo, setupOpen]);

  const displayState = reviewPly != null && states[reviewPly] ? states[reviewPly] : state;
  const reviewing = reviewPly != null && reviewPly !== states.length - 1;

  const actions = useMemo(() => (state.outcome ? [] : getActions(state)), [state]);

  const ownSelected =
    selected != null && state.board[selected]?.color === state.turn && !reviewing
      ? selected
      : null;
  const selectedPiece = ownSelected != null ? state.board[ownSelected] : null;

  const cards = useMemo(
    () => (ownSelected != null ? getAbilityCards(state, ownSelected) : []),
    [state, ownSelected],
  );

  const interactive =
    !reviewing &&
    !state.outcome &&
    state.turn === playerColor &&
    !thinking &&
    !botError &&
    !promo &&
    !diBusy &&
    !setupOpen;

  const canUndo = states.some(
    (snapshot, index) => index > 0 && snapshot.lastEntry?.color === playerColor,
  );
  const canPass = interactive && !state.outcome && actions.length === 0;

  const boardTargets = useMemo(() => {
    const map = new Map();
    if (reviewing || ownSelected == null) return map;
    if (mode && (mode.type === 'ability' || mode.type === 'curse-choose')) {
      for (const target of getAbilityTargets(state, ownSelected, mode.id)) {
        map.set(target.square, mode.id === 'random-teleport' ? 'teleport' : 'super');
      }
      return map;
    }
    if (mode && mode.type === 'confirm') return map;
    for (const action of actions) {
      if (action.kind !== 'move' || action.from !== ownSelected) continue;
      const capture = Boolean(state.board[action.to]) || action.flag === 'ep';
      if (!map.has(action.to) || capture) map.set(action.to, capture ? 'capture' : 'quiet');
    }
    return map;
  }, [state, ownSelected, mode, actions, reviewing]);

  const { affected, affectedKind } = useMemo(() => {
    if (reviewing || !mode || !ownSelected || mode.type !== 'confirm') {
      return { affected: [], affectedKind: null };
    }
    const squares = getAbilityAffected(state, ownSelected, mode.id);
    return {
      affected: squares,
      affectedKind: mode.id === 'random-teleport' ? 'teleport' : 'destroy',
    };
  }, [state, ownSelected, mode, reviewing]);

  function commit(action, { keepSelection = false } = {}) {
    let next;
    try {
      next = applyAction(state, action);
    } catch (error) {
      console.error('Illegal action', error);
      setNotice(error.message || 'That action is not possible.');
      return false;
    }
    setStates((prev) => [...prev, next]);
    setNotice(null);
    setRecommendation(null);
    setAdvisorNote(null);
    setMode(null);
    setPromo(null);
    if (!keepSelection) setSelected(null);
    return true;
  }

  return {
    state,
    states,
    setStates,
    displayState,
    reviewing,
    reviewPly,
    setReviewPly,
    playerColor,
    setPlayerColor,
    level,
    setLevel,
    orientation,
    setOrientation,
    selected,
    setSelected,
    ownSelected,
    selectedPiece,
    mode,
    setMode,
    promo,
    setPromo,
    recommendation,
    setRecommendation,
    advisorNote,
    setAdvisorNote,
    diBusy,
    setDiBusy,
    notice,
    setNotice,
    thinking,
    botError,
    setBotError,
    gameId,
    setupOpen,
    setSetupOpen,
    setGameId,
    cancelBot,
    diRequestRef,
    actions,
    cards,
    interactive,
    canUndo,
    canPass,
    boardTargets,
    affected,
    affectedKind,
    commit,
  };
}
