import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  createState,
  getAbilityCards,
  getAbilityTargets,
  getActions,
  sqName,
} from '../src/engine/superchess/index.js';
import { makeState, sq, at } from './helpers.mjs';

const apply = (state, action) => applyAction(state, action, () => 0);

test('1. both players start with 0 elixir', () => {
  const state = createState();
  assert.deepEqual(state.elixir, { w: 0, b: 0 });
  assert.equal(getActions(state).length, 20);
  assert.equal(at(state, 'e1').type, 'k');
  assert.equal(at(state, 'e1').original, true);
});

test('2. capturing an enemy pawn awards 1 elixir', () => {
  const s0 = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wR', 'd1'], ['bP', 'd7']] });
  const s1 = apply(s0, { kind: 'move', from: sq('d1'), to: sq('d7') });
  assert.equal(s1.elixir.w, 1);
  assert.equal(s1.elixir.b, 0);
  assert.equal(at(s1, 'd7').type, 'r');
  assert.equal(s1.lastEntry.destroyed[0].type, 'p');
});

test('3. capturing an original queen awards 9 elixir', () => {
  const s0 = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wR', 'd1'], ['bQ', 'd7']] });
  const s1 = apply(s0, { kind: 'move', from: sq('d1'), to: sq('d7') });
  assert.equal(s1.elixir.w, 9);
  assert.equal(s1.elixir.b, 0);
});

test('4. capturing a promoted queen awards 1 elixir', () => {
  const s0 = makeState({
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['wR', 'd1'], ['bQ', 'd7', 'promoted']],
  });
  const s1 = apply(s0, { kind: 'move', from: sq('d1'), to: sq('d7') });
  assert.equal(s1.elixir.w, 1);
});

test('5. destroying your own piece awards its value to the opponent', () => {
  const s0 = makeState({
    elixir: { w: 7 },
    pieces: [['wK', 'e1'], ['wR', 'e2'], ['bK', 'e8']],
  });
  const s1 = apply(s0, { kind: 'super', ability: 'royal-detonation', from: sq('e1') });
  assert.equal(at(s1, 'e2'), null);
  assert.equal(s1.elixir.w, 0, 'white pays 7 and gains nothing');
  assert.equal(s1.elixir.b, 5, 'black gets the rook value');
  assert.equal(s1.lastEntry.destroyed[0].value, 5);
});

test('6. destroying a mounted knight and pawn awards 4 elixir total', () => {
  const s0 = makeState({
    elixir: { w: 7 },
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['bN', 'e2', 'mounted']],
  });
  const s1 = apply(s0, { kind: 'super', ability: 'royal-detonation', from: sq('e1') });
  assert.equal(s1.lastEntry.destroyed.length, 1, 'one destruction event');
  assert.equal(s1.lastEntry.destroyed[0].value, 4);
  assert.equal(s1.elixir.w, 4);
  assert.equal(s1.elixir.b, 0);
  assert.equal(at(s1, 'e2'), null);

  const c0 = makeState({
    pieces: [['wK', 'a1'], ['bK', 'h8'], ['wR', 'e4'], ['bN', 'e5', 'mounted']],
  });
  const c1 = apply(c0, { kind: 'move', from: sq('e4'), to: sq('e5') });
  assert.equal(c1.elixir.w, 4);
  assert.equal(c1.lastEntry.destroyed.length, 1);
});

test('7. Royal Detonation destroys every occupied adjacent square', () => {
  const s0 = makeState({
    elixir: { w: 7 },
    pieces: [
      ['wK', 'e4'], ['bK', 'h8'],
      ['bP', 'd3'], ['wP', 'd4'], ['bR', 'e5'],
    ],
  });
  const s1 = apply(s0, { kind: 'super', ability: 'royal-detonation', from: sq('e4') });
  assert.equal(at(s1, 'd3'), null);
  assert.equal(at(s1, 'd4'), null);
  assert.equal(at(s1, 'e5'), null);
  assert.equal(at(s1, 'e4').type, 'k', 'king is unaffected');
  assert.equal(s1.lastEntry.destroyed.length, 3);
  assert.equal(s1.elixir.w, 6, '7 - 7 + 1 (pawn) + 5 (rook)');
  assert.equal(s1.elixir.b, 1, 'own pawn goes to the opponent');
  assert.equal(s1.turn, 'b');

  const win = makeState({
    elixir: { w: 7 },
    pieces: [['wK', 'e4'], ['bK', 'd5']],
  });
  const w1 = apply(win, { kind: 'super', ability: 'royal-detonation', from: sq('e4') });
  assert.deepEqual(w1.outcome, { type: 'king-captured', winner: 'w' });

  const none = makeState({ elixir: { w: 7 }, pieces: [['wK', 'e1'], ['bK', 'e8']] });
  const card = getAbilityCards(none, sq('e1')).find((c) => c.id === 'royal-detonation');
  assert.equal(card.status, 'unavailable');
  assert.equal(getActions(none).some((a) => a.ability === 'royal-detonation'), false);
  const poor = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['bP', 'e2']] });
  assert.equal(
    getAbilityCards(poor, sq('e1')).find((c) => c.id === 'royal-detonation').status,
    'need-elixir',
  );
});

test('8. Royal Exchange swaps the king with a friendly queen', () => {
  const s0 = makeState({
    elixir: { w: 6 },
    pieces: [['wK', 'e1'], ['wQ', 'a1'], ['wQ', 'h1'], ['bK', 'e8']],
  });
  const targets = getAbilityTargets(s0, sq('e1'), 'royal-exchange').map((t) => sqName(t.square));
  assert.deepEqual(targets.sort(), ['a1', 'h1']);
  const s1 = apply(s0, { kind: 'super', ability: 'royal-exchange', from: sq('e1'), target: sq('h1') });
  assert.equal(at(s1, 'h1').type, 'k');
  assert.equal(at(s1, 'e1').type, 'q');
  assert.equal(at(s1, 'a1').type, 'q');
  assert.equal(s1.elixir.w, 0);
  assert.equal(s1.turn, 'b');

  const none = makeState({ elixir: { w: 6 }, pieces: [['wK', 'e1'], ['bK', 'e8']] });
  assert.equal(
    getAbilityCards(none, sq('e1')).find((c) => c.id === 'royal-exchange').status,
    'unavailable',
  );
});

test('9. Devolution returns a queen to a pawn and generates elixir', () => {
  const s0 = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wQ', 'd4']] });
  const s1 = apply(s0, { kind: 'super', ability: 'devolution', from: sq('d4'), target: sq('d4') });
  assert.equal(at(s1, 'd4'), null);
  assert.equal(at(s1, 'd2').type, 'p');
  assert.equal(at(s1, 'd2').color, 'w');
  assert.equal(at(s1, 'd2').original, false);
  assert.equal(s1.elixir.w, 9);
  assert.equal(s1.turn, 'b');

  const p0 = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wQ', 'd4', 'promoted']] });
  const p1 = apply(p0, { kind: 'super', ability: 'devolution', from: sq('d4'), target: sq('d4') });
  assert.equal(p1.elixir.w, 1);

  const blocked = makeState({
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['wQ', 'd4'], ['wP', 'd2']],
  });
  assert.equal(
    getAbilityCards(blocked, sq('d4')).find((c) => c.id === 'devolution').status,
    'unavailable',
  );
  const onHome = makeState({ pieces: [['wK', 'e1'], ['bK', 'e8'], ['wQ', 'd2']] });
  assert.equal(
    getAbilityCards(onHome, sq('d2')).find((c) => c.id === 'devolution').status,
    'unavailable',
  );
  const blackQ = makeState({
    turn: 'b',
    pieces: [['bK', 'e8'], ['wK', 'e1'], ['bQ', 'd5']],
  });
  const b1 = apply(blackQ, { kind: 'super', ability: 'devolution', from: sq('d5'), target: sq('d5') });
  assert.equal(at(b1, 'd7').type, 'p');
  assert.equal(b1.elixir.b, 9);
});

test("10. Queen's Wrath respects blockers and captures all eligible enemies", () => {
  const s0 = makeState({
    turn: 'w',
    elixir: { w: 10 },
    pieces: [
      ['wQ', 'd4'], ['wK', 'a1'], ['bK', 'h8'],
      ['bP', 'd6'], ['bN', 'd7'],
      ['bR', 'd2'],
      ['bP', 'f4'], ['bP', 'g4'],
      ['bB', 'f6'],
      ['wP', 'c5'], ['bP', 'b6'],
      ['bN', 'b2'],
      ['wP', 'e3'], ['bP', 'f2'],
    ],
  });
  const actions = getActions(s0).filter((a) => a.ability === 'queens-wrath');
  assert.equal(actions.length, 1);
  const s1 = apply(s0, actions[0]);
  assert.equal(at(s1, 'd4').type, 'q', 'queen stays');
  for (const empty of ['d6', 'd2', 'f4', 'f6', 'b2']) assert.equal(at(s1, empty), null, empty);
  for (const kept of ['d7', 'g4', 'b6', 'f2']) assert.ok(at(s1, kept), `${kept} is blocked`);
  assert.ok(at(s1, 'c5') && at(s1, 'e3'), 'own blockers stay');
  assert.equal(s1.lastEntry.destroyed.length, 5);
  assert.equal(s1.elixir.w, 13, '10 - 10 + 1 + 5 + 1 + 3 + 3');
  assert.equal(s1.outcome, null);

  const win = makeState({
    elixir: { w: 10 },
    pieces: [['wQ', 'd4'], ['wK', 'a1'], ['bK', 'd6'], ['bP', 'f4']],
  });
  const w1 = apply(win, { kind: 'super', ability: 'queens-wrath', from: sq('d4') });
  assert.equal(w1.outcome.winner, 'w');
  assert.equal(at(w1, 'd6'), null);
  assert.equal(at(w1, 'f4'), null);
  assert.equal(w1.lastEntry.destroyed.length, 2);
  assert.equal(w1.elixir.w, 1);

  const idle = makeState({ elixir: { w: 10 }, pieces: [['wQ', 'd4'], ['wK', 'a1'], ['bK', 'b8']] });
  assert.equal(
    getAbilityCards(idle, sq('d4')).find((c) => c.id === 'queens-wrath').status,
    'unavailable',
  );
});

test('19. a supermove can be used while the king is attacked', () => {
  // Black rook on e8 attacks the white king on e1 along the open e-file.
  const s0 = makeState({
    elixir: { w: 7 },
    pieces: [['wK', 'e1'], ['wP', 'd2'], ['bR', 'e8'], ['bK', 'h8']],
  });
  const acts = getActions(s0).filter((a) => a.ability === 'royal-detonation');
  assert.equal(acts.length, 1, 'detonation is offered even with the king attacked');
  const s1 = apply(s0, acts[0]);
  assert.equal(at(s1, 'd2'), null);
  assert.equal(s1.outcome, null);
  assert.equal(s1.turn, 'b');

  // A king may also step onto an attacked square.
  const k0 = makeState({
    pieces: [['wK', 'e1'], ['bK', 'e8'], ['bR', 'a2']],
  });
  assert.ok(getActions(k0).some((a) => a.kind === 'move' && a.from === sq('e1') && a.to === sq('e2')));
  const k1 = apply(k0, { kind: 'move', from: sq('e1'), to: sq('e2') });
  assert.equal(at(k1, 'e2').type, 'k');
  assert.equal(k1.outcome, null);
});

test('18. checkmate and stalemate are not game endings; forced pass works', () => {
  let s = createState();
  for (const [from, to] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) {
    s = apply(s, { kind: 'move', from: sq(from), to: sq(to) });
  }
  // Standard chess calls this checkmate. Here the game goes on.
  assert.equal(s.outcome, null);
  assert.ok(getActions(s).length > 0);

  const bare = makeState({ pieces: [['wK', 'a1'], ['bK', 'h8']] });
  assert.equal(bare.outcome, null, 'insufficient material is not a draw');
  assert.ok(getActions(bare).length > 0);

  // Black king a1 boxed in by own pawns a2, b1, b2: no action at all.
  const stuck = makeState({
    turn: 'b',
    pieces: [['bK', 'a1'], ['bP', 'a2'], ['bP', 'b1'], ['bP', 'b2'], ['wK', 'h8']],
  });
  assert.equal(getActions(stuck).length, 0);
  const passed = apply(stuck, { kind: 'pass' });
  assert.equal(passed.turn, 'w');
  assert.equal(passed.outcome, null);
  assert.equal(passed.lastEntry.label, 'Pass');
});

test('20. capturing the enemy king ends the game immediately', () => {
  const s0 = makeState({
    pieces: [['wK', 'a1'], ['bK', 'e8'], ['wR', 'e1']],
  });
  const s1 = apply(s0, { kind: 'move', from: sq('e1'), to: sq('e8') });
  assert.deepEqual(s1.outcome, { type: 'king-captured', winner: 'w' });
  assert.equal(getActions(s1).length, 0);
  assert.throws(() => apply(s1, { kind: 'pass' }));

  const kings = makeState({ pieces: [['wK', 'e1'], ['bK', 'e2']] });
  const k1 = apply(kings, { kind: 'move', from: sq('e1'), to: sq('e2') });
  assert.equal(k1.outcome.winner, 'w');
});
