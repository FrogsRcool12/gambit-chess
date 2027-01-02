import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  cloneState,
  createState,
  getActions,
  positionKey,
} from '../src/engine/superchess/index.js';
import { makeState, sq } from './helpers.mjs';

const apply = (state, action) => applyAction(state, action, () => 0);

test('21. threefold repetition ends the game in a draw', () => {
  const cycle = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
  const shuffle = (state) =>
    cycle.reduce(
      (cur, [from, to]) => apply(cur, { kind: 'move', from: sq(from), to: sq(to) }),
      state,
    );
  let s = createState();
  const startKey = positionKey(s);
  s = shuffle(s);
  assert.equal(positionKey(s), startKey, 'knights are back on their home squares');
  assert.equal(s.outcome, null, 'the second appearance is not a draw yet');
  s = shuffle(s);
  assert.deepEqual(s.outcome, { type: 'threefold-repetition', winner: null });
  assert.equal(getActions(s).length, 0);
  assert.throws(() => apply(s, { kind: 'move', from: sq('g1'), to: sq('f3') }));
});

test('22. position identity follows the rules that change future moves', () => {
  const base = createState();
  assert.equal(positionKey(base), positionKey(cloneState(base)));

  const rich = cloneState(base);
  rich.elixir.w = 3;
  assert.notEqual(positionKey(base), positionKey(rich), 'elixir is part of the position');

  const cursed = cloneState(base);
  cursed.board[sq('b8')].cursed = true;
  assert.notEqual(positionKey(base), positionKey(cursed), 'a curse is part of the position');

  const lostCastling = cloneState(base);
  lostCastling.board[sq('a1')].moved = true;
  assert.notEqual(
    positionKey(base),
    positionKey(lostCastling),
    'castling rights are part of the position',
  );

  const knightMoved = cloneState(base);
  knightMoved.board[sq('b1')].moved = true;
  assert.equal(
    positionKey(base),
    positionKey(knightMoved),
    'a knight that moved does not change castling rights',
  );

  const otherTurn = cloneState(base);
  otherTurn.turn = 'b';
  assert.notEqual(positionKey(base), positionKey(otherTurn), 'side to move is part of the position');
});

test('23. forced passes count toward threefold repetition', () => {
  const stuck = makeState({
    turn: 'b',
    pieces: [
      ['bK', 'a1'], ['bP', 'a2'], ['bP', 'b1'], ['bP', 'b2'],
      ['wK', 'h8'], ['wP', 'g8'], ['wP', 'h7'], ['wP', 'g7'],
    ],
  });
  let s = stuck;
  for (let i = 0; i < 3; i += 1) {
    assert.equal(getActions(s).length, 0);
    s = apply(s, { kind: 'pass' });
    assert.equal(s.outcome, null, `pass ${i + 1} is not a draw yet`);
  }
  s = apply(s, { kind: 'pass' });
  assert.deepEqual(s.outcome, { type: 'threefold-repetition', winner: null });
});
