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

const actionKey = (action) =>
  action.kind === 'move'
    ? `move:${action.from}-${action.to}`
    : `${action.kind}:${action.ability ?? ''}@${action.from ?? ''}>${action.target ?? ''}`;

test('bot plays a variety of first moves and replies to 1.e4', () => {
  let seed = 2027;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const start = createState();
  const afterE4 = applyAction(start, { kind: 'move', from: sq('e2'), to: sq('e4') });
  const firstMoves = new Set();
  const replies = new Set();
  for (let i = 0; i < 30; i += 1) {
    const first = chooseAction(start, 'club', random);
    assert.doesNotThrow(() => applyAction(start, first));
    firstMoves.add(actionKey(first));
    const reply = chooseAction(afterE4, 'club', random);
    assert.doesNotThrow(() => applyAction(afterE4, reply));
    replies.add(actionKey(reply));
  }
  assert.ok(firstMoves.size >= 5, `expected several first moves, got ${firstMoves.size}`);
  assert.ok(replies.size >= 5, `expected several replies to 1.e4, got ${replies.size}`);
});

test('bot chooses different good moves in the same position', () => {
  const afterE4 = applyAction(createState(), { kind: 'move', from: sq('e2'), to: sq('e4') });
  const s = applyAction(afterE4, { kind: 'move', from: sq('e7'), to: sq('e5') });
  const first = chooseAction(s, 'club', () => 0);
  const second = chooseAction(s, 'club', () => 0.99);
  assert.notEqual(actionKey(first), actionKey(second));
  assert.equal(applyAction(s, first).outcome, null);
  assert.equal(applyAction(s, second).outcome, null);
});

test('bot varies its reply after 1.e4 d6 2.Nf3 even when one move scores best', () => {
  let s = createState();
  for (const [from, to] of [['e2', 'e4'], ['d7', 'd6'], ['g1', 'f3']]) {
    s = applyAction(s, { kind: 'move', from: sq(from), to: sq(to) });
  }
  const first = chooseAction(s, 'club', () => 0);
  const second = chooseAction(s, 'club', () => 0.99);
  assert.notEqual(actionKey(first), actionKey(second));
  assert.equal(applyAction(s, first).outcome, null);
  assert.equal(applyAction(s, second).outcome, null);
});

test('bot stops when a threefold repetition ends the game', () => {
  const cycle = [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']];
  let s = createState();
  for (let round = 0; round < 2; round += 1) {
    for (const [from, to] of cycle) {
      s = applyAction(s, { kind: 'move', from: sq(from), to: sq(to) });
    }
  }
  assert.equal(s.outcome?.type, 'threefold-repetition');
  assert.equal(chooseAction(s, 'club'), null);
});

test('bot takes a king capture on every random roll', () => {
  const s = makeState({ turn: 'w', pieces: [['wK', 'a1'], ['wR', 'e1'], ['bK', 'e8']] });
  for (const roll of [0, 0.4, 0.99]) {
    const action = chooseAction(s, 'casual', () => roll);
    assert.ok(action);
    const next = applyAction(s, action);
    assert.equal(next.outcome?.winner, 'w');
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
