// Public entry point of the Supermove Chess engine.
import { applyAction as applyBaseAction } from './apply.js';
import { positionKey } from './core.js';

export * from './core.js';
export * from './moves.js';
export * from './abilities.js';

/**
 * Applies one action and counts threefold repetition. The starting position
 * counts as its first appearance; a third appearance ends the game in a draw.
 */
export function applyAction(state, action, rng = Math.random) {
  const next = applyBaseAction(state, action, rng);
  const counts = next.repetition;
  if (state.history.length === 0) {
    const startKey = positionKey(state);
    if (!counts[startKey]) counts[startKey] = 1;
  }
  const key = positionKey(next);
  const count = (counts[key] ?? 0) + 1;
  counts[key] = count;
  if (count >= 3 && !next.outcome) {
    next.outcome = { type: 'threefold-repetition', winner: null };
  }
  return next;
}
