import { useEffect, useState } from 'react';
import {
  applyAction,
  createState,
  dismountInfo,
  getAbilityTargets,
  isConfirmOnly,
} from '../engine/superchess/index.js';
import { getRecommendation } from '../engine/advisor.js';
import { useGameCore } from './useGameCore.js';

/** All Supermove Chess game state and input handling for the App component. */
export function useSupermoveGame() {
  const core = useGameCore();
  const {
    state,
    setStates,
    playerColor,
    setPlayerColor,
    level,
    setLevel,
    setOrientation,
    setSelected,
    ownSelected,
    mode,
    setMode,
    setPromo,
    promo,
    setRecommendation,
    setAdvisorNote,
    setDiBusy,
    setNotice,
    setBotError,
    setSetupOpen,
    setGameId,
    setReviewPly,
    cancelBot,
    diRequestRef,
    actions,
    cards,
    interactive,
    canUndo,
    canPass,
    commit,
  } = core;
  const [diBlocked, setDiBlocked] = useState(false);

  // A failed Stockfish answer disables Divine Intervention until the player
  // changes the position or picks another piece.
  useEffect(() => {
    setDiBlocked(false);
  }, [state, ownSelected]);

  function handleSquareClick(square) {
    if (!interactive) return;
    const piece = state.board[square];

    if (mode && (mode.type === 'ability' || mode.type === 'curse-choose')) {
      const options = getAbilityTargets(state, ownSelected, mode.id).filter(
        (target) => target.square === square,
      );
      if (options.length > 0) {
        if (options.length > 1) {
          setMode({ type: 'curse-choose', id: mode.id, square, choices: options });
          return;
        }
        commit({
          kind: 'super',
          ability: mode.id,
          from: ownSelected,
          target: options[0].square,
          part: options[0].part,
        });
        return;
      }
      if (square === ownSelected) {
        setMode(null);
        return;
      }
      setMode(null);
      if (piece && piece.color === playerColor) setSelected(square === ownSelected ? null : square);
      return;
    }

    if (mode && mode.type === 'confirm') setMode(null);

    if (ownSelected != null) {
      const moves = actions.filter(
        (action) => action.kind === 'move' && action.from === ownSelected && action.to === square,
      );
      if (moves.length > 0) {
        if (moves.some((move) => move.promotion)) {
          setPromo({
            kind: 'move',
            base: { kind: 'move', from: ownSelected, to: square },
            color: playerColor,
            eyebrow: 'Pawn promotion',
            title: 'Choose your piece.',
          });
          return;
        }
        commit({ kind: 'move', from: ownSelected, to: square });
        return;
      }
    }

    if (piece && piece.color === playerColor) {
      setSelected(square === ownSelected ? null : square);
      setMode(null);
    } else {
      setSelected(null);
      setMode(null);
    }
  }

  async function askStockfish() {
    if (core.diBusy || ownSelected == null || !interactive) return;
    const requestId = ++diRequestRef.current;
    const from = ownSelected;
    setDiBusy(true);
    setDiBlocked(false);
    setAdvisorNote('Asking Stockfish for a move idea…');
    setRecommendation(null);
    const rec = await getRecommendation(state);
    if (diRequestRef.current !== requestId) return;
    setDiBusy(false);
    if (!rec) {
      setDiBlocked(true);
      setAdvisorNote('Stockfish could not suggest a move for this position. No elixir was spent.');
      return;
    }
    try {
      const next = applyAction(state, { kind: 'info', ability: 'divine-intervention', from });
      setStates((prev) => [...prev, next]);
      setAdvisorNote(null);
      setNotice(null);
      setMode(null);
      setRecommendation(rec);
      setDiBlocked(false);
    } catch (error) {
      setAdvisorNote(error.message || 'Divine Intervention is not available.');
    }
  }

  function handleCardClick(card) {
    if (!interactive || ownSelected == null || card.status !== 'ready') return;
    const id = card.id;
    if (id === 'divine-intervention') {
      askStockfish();
      return;
    }
    if (id === 'dismount') {
      const info = dismountInfo(state, ownSelected);
      if (!info.ok) return;
      if (info.promotion) {
        setPromo({
          kind: 'dismount',
          base: { kind: 'dismount', from: ownSelected },
          color: playerColor,
          eyebrow: 'Dismount promotion',
          title: 'Choose your piece.',
        });
        return;
      }
      commit({ kind: 'dismount', from: ownSelected });
      return;
    }
    if (id === 'ascension') {
      setPromo({
        kind: 'ascension',
        base: { kind: 'super', ability: 'ascension', from: ownSelected },
        color: playerColor,
        eyebrow: 'Ascension',
        title: 'Promote your pawn.',
      });
      return;
    }
    if (isConfirmOnly(id)) {
      setMode({ type: 'confirm', id });
      return;
    }
    setMode({ type: 'ability', id });
  }

  function handleConfirm() {
    if (!interactive || !mode || mode.type !== 'confirm' || ownSelected == null) return;
    commit({ kind: 'super', ability: mode.id, from: ownSelected });
  }

  function handleCursePart(part) {
    if (ownSelected == null || mode?.type !== 'curse-choose') return;
    commit({
      kind: 'super',
      ability: 'curse-of-silence',
      from: ownSelected,
      target: mode.square,
      part,
    });
  }

  function handlePromotion(type) {
    if (!promo) return;
    if (promo.kind === 'move') {
      commit({ kind: 'move', from: promo.base.from, to: promo.base.to, promotion: type });
    } else {
      commit({ ...promo.base, promotion: type });
    }
  }

  function handlePass() {
    if (!canPass) return;
    commit({ kind: 'pass' });
  }

  function handleUndo() {
    if (!canUndo) return;
    cancelBot();
    diRequestRef.current += 1;
    setDiBusy(false);
    setBotError(null);
    setSelected(null);
    setMode(null);
    setPromo(null);
    setRecommendation(null);
    setAdvisorNote(null);
    setNotice(null);
    setReviewPly(null);
    setStates((prev) => {
      const arr = prev.slice();
      arr.pop();
      while (arr.length > 1 && (arr[arr.length - 1].turn !== playerColor || arr[arr.length - 1].outcome)) {
        arr.pop();
      }
      return arr;
    });
  }

  function handlePlayAdvice() {
    if (!core.recommendation || !interactive) return;
    const { from, to, promotion } = core.recommendation;
    const moves = actions.filter(
      (action) => action.kind === 'move' && action.from === from && action.to === to,
    );
    if (moves.length === 0) {
      setAdvisorNote('That Stockfish move is not legal in this position.');
      return;
    }
    if (moves.some((move) => move.promotion)) {
      if (!promotion) {
        setPromo({
          kind: 'move',
          base: { kind: 'move', from, to },
          color: playerColor,
          eyebrow: 'Pawn promotion',
          title: 'Choose your piece.',
        });
        return;
      }
      const picked = moves.find((move) => move.promotion === promotion);
      if (!picked) {
        setAdvisorNote('That Stockfish promotion is not legal here.');
        return;
      }
      commit(picked);
      return;
    }
    commit(moves[0]);
  }

  function handleFlip() {
    setOrientation((current) => (current === 'w' ? 'b' : 'w'));
  }

  function startNewGame({ side, level: nextLevel }) {
    cancelBot();
    diRequestRef.current += 1;
    setDiBusy(false);
    const resolved = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    setStates([createState()]);
    setPlayerColor(resolved);
    setLevel(nextLevel);
    setOrientation(resolved);
    setSelected(null);
    setMode(null);
    setPromo(null);
    setRecommendation(null);
    setAdvisorNote(null);
    setNotice(null);
    setBotError(null);
    setSetupOpen(false);
    setReviewPly(null);
    setGameId((id) => id + 1);
  }

  const visibleCards = cards.map((card) =>
    card.id === 'divine-intervention' && diBlocked
      ? {
          ...card,
          status: 'unavailable',
          hint: advisorNote || 'Stockfish could not suggest a move for this position.',
        }
      : card,
  );

  return {
    ...core,
    cards: visibleCards,
    elixir: state.elixir[state.turn],
    handleSquareClick,
    handleCardClick,
    handleConfirm,
    handleCursePart,
    handleCancel: () => setMode(null),
    handlePromoCancel: () => setPromo(null),
    handlePass,
    handlePromotion,
    handleUndo,
    handlePlayAdvice,
    handleDismissAdvice: () => setRecommendation(null),
    handleFlip,
    startNewGame,
  };
}
