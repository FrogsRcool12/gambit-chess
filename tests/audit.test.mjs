import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  getActions,
  unitValue,
} from '../src/engine/superchess/index.js';
import { makeState, sq, at } from './helpers.mjs';

const apply = (state, action) => applyAction(state, action, () => 0);

test('a mounted pair is worth exactly 4 elixir even with a promoted knight', () => {
  const s0 = makeState({
    elixir: { w: 7 },
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['bN', 'e2', 'promoted', 'mounted']],
  });
  assert.equal(unitValue(at(s0, 'e2')), 4);
  const s1 = apply(s0, { kind: 'super', ability: 'royal-detonation', from: sq('e1') });
  assert.equal(s1.lastEntry.destroyed[0].value, 4);
  assert.equal(s1.elixir.w, 4);
});

test('Divine Intervention cannot be paid for twice in the same turn', () => {
  const s0 = makeState({
    elixir: { w: 9 },
    pieces: [['wB', 'c1'], ['wK', 'e1'], ['bK', 'e8']],
  });
  const s1 = apply(s0, { kind: 'info', ability: 'divine-intervention', from: sq('c1') });
  assert.equal(s1.elixir.w, 6);
  assert.throws(() =>
    apply(s1, { kind: 'info', ability: 'divine-intervention', from: sq('c1') }),
  );
  assert.equal(s1.elixir.w, 6, 'no elixir was spent on the blocked request');
});

test('engine rejects a pass while actions exist and a dismount of an enemy knight', () => {
  const s0 = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wN', 'e3', 'mounted']] });
  assert.ok(getActions(s0).length > 0);
  assert.throws(() => apply(s0, { kind: 'pass' }));

  const b0 = makeState({
    turn: 'b',
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['wN', 'e3', 'mounted']],
  });
  assert.throws(() => apply(b0, { kind: 'dismount', from: sq('e3') }));
  assert.ok(at(b0, 'e3').mounted, 'the white knight still carries its pawn');
});
