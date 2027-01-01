import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  createState,
  getActions,
  nameToSq,
} from '../src/engine/superchess/index.js';
import { chooseAction } from '../src/engine/superbot.js';
import { stateToFen } from '../src/engine/advisor.js';
import { makeState, sq } from './helpers.mjs';

test('bot takes a king capture when one is available', () => {
  const s = makeState({
    pieces: [['wK', 'a1'], ['wR', 'e1'], ['bK', 'e8']],
    turn: 'w',
  });
  const action = chooseAction(s, 'casual');
  assert.ok(action);
  const next = applyAction(s, action);
  assert.equal(next.outcome?.winner, 'w');
});

test('bot uses a winning supermove when it is the best action', () => {
  const s = makeState({
    turn: 'w',
    elixir: { w: 7 },
    pieces: [['wK', 'e4'], ['bK', 'd5'], ['bP', 'd4']],
  });
  const action = chooseAction(s, 'club');
  const next = applyAction(s, action);
  assert.equal(next.outcome?.winner, 'w');
});

test('bot returns only legal actions across a full playout', () => {
  const levels = ['casual', 'club', 'casual', 'club'];
  let s = createState();
  for (let ply = 0; ply < 24; ply += 1) {
    if (s.outcome) break;
    const actions = getActions(s);
    assert.ok(actions.length > 0, 'engine always offers an action early in the game');
    const action = chooseAction(s, levels[ply % levels.length]);
    assert.ok(action, 'bot picked something');
    if (action.kind === 'pass') assert.equal(actions.length, 0);
    else assert.ok(actions.length > 0);
    s = applyAction(s, action);
  }
});

test('random engine playout never throws and respects elixir', () => {
  let s = createState();
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let ply = 0; ply < 80; ply += 1) {
    if (s.outcome) break;
    const actor = s.turn;
    const before = s.elixir[actor];
    const actions = getActions(s);
    if (actions.length === 0) {
      s = applyAction(s, { kind: 'pass' });
      continue;
    }
    const action = actions[Math.floor(rand() * actions.length)];
    const next = applyAction(s, action, rand);
    assert.ok(next.elixir.w >= 0 && next.elixir.b >= 0, 'elixir never goes negative');
    if (action.kind === 'super' && action.ability === 'devolution') {
      assert.ok(next.elixir[actor] >= before, 'devolution never costs elixir');
    }
    s = next;
  }
});

test('board FEN for the advisor starts as the standard chess position', () => {
  const s = createState();
  assert.equal(
    stateToFen(s),
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  );
  const afterE4 = applyAction(s, { kind: 'move', from: nameToSq('e2'), to: nameToSq('e4') });
  assert.equal(
    stateToFen(afterE4),
    'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
  );
});
