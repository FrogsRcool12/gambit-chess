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

test('normal chess specials: castling, en passant and promotion origin', () => {
  let s = createState();
  const seq = [['e2', 'e4'], ['e7', 'e5'], ['g1', 'f3'], ['b8', 'c6'], ['f1', 'e2'], ['g8', 'f6']];
  for (const [from, to] of seq) s = apply(s, { kind: 'move', from: sq(from), to: sq(to) });
  const castle = getActions(s).find(
    (a) => a.kind === 'move' && a.from === sq('e1') && a.to === sq('g1'),
  );
  assert.ok(castle, 'white can castle kingside');
  const s2 = apply(s, castle);
  assert.equal(at(s2, 'g1').type, 'k');
  assert.equal(at(s2, 'f1').type, 'r');
  assert.equal(s2.lastEntry.label, 'O-O');

  let e = createState();
  for (const [from, to] of [['e2', 'e4'], ['a7', 'a6'], ['e4', 'e5'], ['d7', 'd5']]) {
    e = apply(e, { kind: 'move', from: sq(from), to: sq(to) });
  }
  assert.equal(e.epTarget, sq('d6'));
  const ep = getActions(e).find((a) => a.kind === 'move' && a.to === sq('d6'));
  assert.ok(ep, 'en passant is offered');
  const e2 = apply(e, ep);
  assert.equal(at(e2, 'd5'), null, 'captured pawn removed');
  assert.equal(at(e2, 'd6').type, 'p');
  assert.equal(e2.elixir.w, 1);

  const pp2 = makeState({ pieces: [['wK', 'e1'], ['bK', 'h8'], ['wP', 'a7']] });
  const opts = getActions(pp2).filter((a) => a.from === sq('a7') && a.to === sq('a8'));
  assert.deepEqual(opts.map((a) => a.promotion).sort(), ['b', 'n', 'q', 'r']);
  const p2 = apply(pp2, { kind: 'move', from: sq('a7'), to: sq('a8'), promotion: 'q' });
  assert.equal(at(p2, 'a8').type, 'q');
  assert.equal(at(p2, 'a8').original, false);
  assert.equal(p2.outcome, null);
  assert.equal(getActions(p2).some((a) => a.ability === 'ascension'), false, 'queen is no pawn');

  // A promoted rook, bishop or knight is also worth 1 elixir.
  const pr = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['wR', 'a1'], ['bR', 'a8', 'promoted']],
  });
  const pr1 = apply(pr, { kind: 'move', from: sq('a1'), to: sq('a8') });
  assert.equal(pr1.elixir.w, 1, 'a promoted rook is worth 1');
  const b0 = makeState({ pieces: [['wK', 'e2'], ['bK', 'h8'], ['wR', 'a1'], ['bR', 'a8']] });
  const b1 = apply(b0, { kind: 'move', from: sq('a1'), to: sq('a8') });
  assert.equal(b1.elixir.w, 5, 'an original rook is worth 5');
});
