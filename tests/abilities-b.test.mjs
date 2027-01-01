import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  getAbilityCards,
  getAbilityTargets,
  getActions,
  sqName,
  teleportDests,
  unitValue,
} from '../src/engine/superchess/index.js';
import { makeState, sq, at } from './helpers.mjs';

const apply = (state, action, rng = () => 0) => applyAction(state, action, rng);

test('15. Phantom Knight cannot capture and carries a mounted pawn', () => {
  const s0 = makeState({
    elixir: { w: 3 },
    pieces: [['wN', 'd4'], ['wK', 'e1'], ['bK', 'a8'], ['bP', 'e5']],
  });
  const targets = getAbilityTargets(s0, sq('d4'), 'phantom-knight').map((t) => sqName(t.square));
  assert.equal(targets.length, 7, 'the occupied square is excluded');
  assert.ok(!targets.includes('e5'));
  assert.throws(
    () => apply(s0, { kind: 'super', ability: 'phantom-knight', from: sq('d4'), target: sq('e5') }),
    'an occupied square is not a valid jump',
  );
  const s1 = apply(s0, { kind: 'super', ability: 'phantom-knight', from: sq('d4'), target: sq('c5') });
  assert.equal(at(s1, 'c5').type, 'n');
  assert.equal(at(s1, 'e5').type, 'p', 'the enemy pawn was not captured');
  assert.equal(s1.elixir.w, 0);
  assert.throws(() => apply(s0, { kind: 'super', ability: 'phantom-knight', from: sq('d4'), target: sq('b6') }));
  assert.throws(() => apply(s0, { kind: 'super', ability: 'phantom-knight', from: sq('d4'), target: sq('d4') }));

  const m0 = makeState({
    elixir: { w: 3 },
    pieces: [['wN', 'd4', 'mounted'], ['wK', 'e1'], ['bK', 'a8']],
  });
  const m1 = apply(m0, { kind: 'super', ability: 'phantom-knight', from: sq('d4'), target: sq('c5') });
  assert.equal(at(m1, 'c5').type, 'n');
  assert.ok(at(m1, 'c5').mounted.id > 0, 'the mounted pawn travels along');
  assert.equal(at(m1, 'd4'), null);
});

test('16. Mounted Pawn boards, travels, and dismounts', () => {
  const s0 = makeState({
    elixir: { w: 2 },
    pieces: [['wP', 'e2'], ['wN', 'e3'], ['wK', 'a1'], ['bK', 'h8']],
  });
  const mountAction = getActions(s0).find((a) => a.ability === 'mounted-pawn');
  assert.deepEqual(mountAction, { kind: 'super', ability: 'mounted-pawn', from: sq('e2') });
  const s1 = apply(s0, mountAction);
  assert.equal(at(s1, 'e2'), null);
  assert.equal(at(s1, 'e3').mounted.id > 0, true);
  assert.equal(s1.elixir.w, 0);
  assert.equal(s1.turn, 'b');

  const wrong = makeState({
    elixir: { w: 2 },
    pieces: [['wP', 'e2'], ['wN', 'f3'], ['wK', 'a1'], ['bK', 'h8']],
  });
  assert.equal(getAbilityCards(wrong, sq('e2')).find((c) => c.id === 'mounted-pawn').status, 'unavailable');
  const taken = makeState({
    elixir: { w: 2 },
    pieces: [['wP', 'e2'], ['wN', 'e3', 'mounted'], ['wK', 'a1'], ['bK', 'h8']],
  });
  assert.equal(getAbilityCards(taken, sq('e2')).find((c) => c.id === 'mounted-pawn').status, 'unavailable');

  // The knight moves and captures; the pawn rides along.
  const t0 = makeState({
    turn: 'w',
    pieces: [['wN', 'e3', 'mounted'], ['wK', 'a1'], ['bK', 'h8'], ['bP', 'g4']],
  });
  const t1 = apply(t0, { kind: 'move', from: sq('e3'), to: sq('g4') });
  assert.equal(at(t1, 'g4').mounted.id > 0, true);
  assert.equal(at(t1, 'g4').type, 'n');
  assert.equal(t1.elixir.w, 1);

  // Dismount: front square empty. Cost 0, action used.
  const d0 = makeState({
    pieces: [['wN', 'e3', 'mounted'], ['wK', 'a1'], ['bK', 'h8']],
  });
  const d1 = apply(d0, { kind: 'dismount', from: sq('e3') });
  assert.equal(at(d1, 'e4').type, 'p');
  assert.equal(at(d1, 'e4').color, 'w');
  assert.equal(at(d1, 'e4').original, false);
  assert.equal(at(d1, 'e3').mounted, null);
  assert.equal(d1.elixir.w, 0);
  assert.equal(d1.turn, 'b');

  const blocked = makeState({
    pieces: [['wN', 'e3', 'mounted'], ['wK', 'a1'], ['bK', 'h8'], ['wP', 'e4']],
  });
  assert.equal(getActions(blocked).some((a) => a.kind === 'dismount'), false);
  assert.equal(
    getAbilityCards(blocked, sq('e3')).find((c) => c.id === 'dismount').status,
    'unavailable',
  );

  // Dismount on the promotion rank promotes.
  const p0 = makeState({
    pieces: [['wN', 'e7', 'mounted'], ['wK', 'a1'], ['bK', 'h8']],
  });
  assert.equal(getAbilityCards(p0, sq('e7')).find((c) => c.id === 'dismount').status, 'ready');
  assert.throws(() => apply(p0, { kind: 'dismount', from: sq('e7') }));
  const p1 = apply(p0, { kind: 'dismount', from: sq('e7'), promotion: 'q' });
  assert.equal(at(p1, 'e8').type, 'q');
  assert.equal(at(p1, 'e8').original, false);
  assert.equal(unitValue(at(p1, 'e8')), 1);

  // A cursed pawn can still mount and dismount.
  const c0 = makeState({
    elixir: { w: 2 },
    pieces: [['wP', 'e2', 'cursed'], ['wN', 'e3'], ['wK', 'a1'], ['bK', 'h8']],
  });
  assert.equal(getAbilityCards(c0, sq('e2')).find((c) => c.id === 'mounted-pawn').status, 'ready');
  const c1 = apply(c0, { kind: 'super', ability: 'mounted-pawn', from: sq('e2') });
  assert.equal(at(c1, 'e3').mounted.cursed, true);
  assert.equal(
    getActions({ ...c1, turn: 'w' }).some((a) => a.kind === 'dismount' && a.from === sq('e3')),
    true,
  );
});

test('17. Ascension promotes any pawn and uses the whole turn', () => {
  const s0 = makeState({
    elixir: { w: 12 },
    pieces: [['wP', 'a4'], ['wK', 'e1'], ['bK', 'e8']],
  });
  const options = getActions(s0).filter((a) => a.ability === 'ascension');
  assert.deepEqual(options.map((a) => a.promotion).sort(), ['b', 'n', 'q', 'r']);
  const s1 = apply(s0, { kind: 'super', ability: 'ascension', from: sq('a4'), promotion: 'q' });
  assert.equal(at(s1, 'a4').type, 'q');
  assert.equal(at(s1, 'a4').original, false);
  assert.equal(unitValue(at(s1, 'a4')), 1);
  assert.equal(s1.elixir.w, 0);
  assert.equal(s1.turn, 'b', 'the new queen cannot act this turn');
  assert.throws(() => apply(s0, { kind: 'super', ability: 'ascension', from: sq('a4'), promotion: 'k' }));

  const poor = makeState({ elixir: { w: 11 }, pieces: [['wP', 'a4'], ['wK', 'e1'], ['bK', 'e8']] });
  assert.equal(getAbilityCards(poor, sq('a4')).find((c) => c.id === 'ascension').status, 'need-elixir');
  const cursed = makeState({ elixir: { w: 12 }, pieces: [['wP', 'a4', 'cursed'], ['wK', 'e1'], ['bK', 'e8']] });
  assert.equal(getAbilityCards(cursed, sq('a4')).find((c) => c.id === 'ascension').status, 'cursed');

  // Black ascension works the same way.
  const b0 = makeState({ turn: 'b', elixir: { b: 12 }, pieces: [['bP', 'h5'], ['bK', 'e8'], ['wK', 'e1']] });
  const b1 = apply(b0, { kind: 'super', ability: 'ascension', from: sq('h5'), promotion: 'n' });
  assert.equal(at(b1, 'h5').type, 'n');
  assert.equal(at(b1, 'h5').original, false);
  assert.equal(b1.turn, 'w');
});

test('unit values: original and promoted pieces follow the table', () => {
  const s = makeState({
    pieces: [
      ['wP', 'a2'], ['wN', 'b1'], ['bN', 'b8', 'mounted'], ['wB', 'c1'],
      ['bB', 'c8', 'promoted'], ['wR', 'h1'], ['bR', 'a8', 'promoted'],
      ['wQ', 'd1'], ['bQ', 'd8', 'promoted'], ['wK', 'e1'], ['bK', 'e8'],
      ['wN', 'g1', 'promoted'], ['wB', 'f1', 'promoted'], ['wP', 'h2'],
    ],
  });
  assert.equal(unitValue(at(s, 'a2')), 1);
  assert.equal(unitValue(at(s, 'b1')), 3);
  assert.equal(unitValue(at(s, 'b8')), 4, 'mounted knight unit');
  assert.equal(unitValue(at(s, 'c1')), 3);
  assert.equal(unitValue(at(s, 'c8')), 1, 'ascended bishop');
  assert.equal(unitValue(at(s, 'h1')), 5);
  assert.equal(unitValue(at(s, 'a8')), 1, 'ascended rook');
  assert.equal(unitValue(at(s, 'd1')), 9);
  assert.equal(unitValue(at(s, 'd8')), 1, 'promoted queen');
  assert.equal(unitValue(at(s, 'e1')), 0);
  assert.equal(unitValue(at(s, 'g1')), 1);
  assert.equal(unitValue(at(s, 'f1')), 1);
  assert.equal(unitValue(at(s, 'h2')), 1);
});
