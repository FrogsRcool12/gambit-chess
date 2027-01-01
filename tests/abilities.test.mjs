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

test('11. both rook hooks pull one eligible target and never through blockers', () => {
  const s0 = makeState({
    elixir: { w: 12 },
    pieces: [
      ['wR', 'a1'], ['wK', 'e1'], ['bK', 'e8'],
      ['wN', 'a4'], ['wP', 'a6'], ['wP', 'b1'],
    ],
  });
  const rescue = getAbilityTargets(s0, sq('a1'), 'rescue-hook').map((t) => sqName(t.square));
  assert.deepEqual(rescue, ['a4'], 'only the closest friendly piece, not adjacent, not behind');
  assert.deepEqual(getAbilityTargets(s0, sq('a1'), 'enemy-grapple'), []);
  const r1 = apply(s0, { kind: 'super', ability: 'rescue-hook', from: sq('a1'), target: sq('a4') });
  assert.equal(at(r1, 'a1').type, 'r', 'rook stays');
  assert.equal(at(r1, 'a2').type, 'n');
  assert.equal(at(r1, 'a4'), null);
  assert.equal(at(r1, 'a6').type, 'p', 'piece behind the target stays');
  assert.equal(at(r1, 'b1').type, 'p', 'adjacent piece stays');
  assert.equal(r1.elixir.w, 7);
  assert.throws(() => apply(s0, { kind: 'super', ability: 'rescue-hook', from: sq('a1'), target: sq('b1') }));
  assert.throws(() => apply(s0, { kind: 'super', ability: 'rescue-hook', from: sq('a1'), target: sq('a6') }));

  // Enemy Grapple can pull a king without capturing it.
  const g0 = makeState({
    elixir: { w: 7 },
    pieces: [['wR', 'a1'], ['wK', 'e1'], ['bK', 'a5'], ['wP', 'a7']],
  });
  const grapple = getAbilityTargets(g0, sq('a1'), 'enemy-grapple').map((t) => sqName(t.square));
  assert.deepEqual(grapple, ['a5']);
  const g1 = apply(g0, { kind: 'super', ability: 'enemy-grapple', from: sq('a1'), target: sq('a5') });
  assert.equal(at(g1, 'a2').type, 'k');
  assert.equal(at(g1, 'a2').color, 'b');
  assert.equal(at(g1, 'a5'), null);
  assert.equal(g1.outcome, null, 'pulled king is not captured');
  assert.equal(at(g1, 'a7').color, 'w', 'a piece behind the king is untouched');

  // A blocker hides an enemy behind it; a mounted knight travels with its pawn.
  const b0 = makeState({
    elixir: { w: 7 },
    pieces: [['wR', 'a1'], ['wK', 'e1'], ['bK', 'e8'], ['wN', 'a3'], ['bR', 'a5']],
  });
  assert.deepEqual(getAbilityTargets(b0, sq('a1'), 'enemy-grapple'), []);
  const m0 = makeState({
    elixir: { w: 7 },
    pieces: [['wR', 'a1'], ['wK', 'e1'], ['bK', 'e8'], ['bN', 'a4', 'mounted']],
  });
  const m1 = apply(m0, { kind: 'super', ability: 'enemy-grapple', from: sq('a1'), target: sq('a4') });
  assert.equal(at(m1, 'a2').type, 'n');
  assert.ok(at(m1, 'a2').mounted, 'mounted pawn moved with the knight');
  assert.equal(m1.outcome, null);
});

test('12. Random Teleport picks only empty squares of the same color', () => {
  const s0 = makeState({
    elixir: { w: 2 },
    pieces: [['wB', 'c1'], ['wK', 'a1'], ['bK', 'h8']],
  });
  const dests = teleportDests(s0, sq('c1'));
  assert.equal(dests.length, 29);
  for (const d of dests) {
    assert.equal(s0.board[d], null, 'destination is empty');
    assert.equal((d % 8 + Math.floor(d / 8)) % 2, (sq('c1') % 8 + Math.floor(sq('c1') / 8)) % 2);
    assert.notEqual(d, sq('c1'));
  }
  const s1 = apply(s0, { kind: 'super', ability: 'random-teleport', from: sq('c1') });
  assert.equal(at(s1, 'c1'), null);
  assert.equal(s1.board[dests[0]].type, 'b', 'rng 0 picks the first valid square');
  assert.equal(s1.elixir.w, 0);
  assert.throws(() => apply(s0, { kind: 'super', ability: 'random-teleport', from: sq('c1'), target: sq('c2') }));
  assert.throws(() => apply(s0, { kind: 'super', ability: 'random-teleport', from: sq('c1'), target: sq('a1') }));

  // Fill every same-colored square so no destination exists.
  const full = makeState({ elixir: { w: 2 }, pieces: [['wB', 'c1'], ['wK', 'a1'], ['bK', 'h8']] });
  for (let i = 0; i < 64; i += 1) {
    const same = (i % 8 + Math.floor(i / 8)) % 2 === (sq('c1') % 8 + Math.floor(sq('c1') / 8)) % 2;
    if (same && i !== sq('c1') && !full.board[i]) {
      full.board[i] = { id: 500 + i, color: 'w', type: 'p', original: true, cursed: false, moved: false, mounted: null };
    }
  }
  assert.equal(teleportDests(full, sq('c1')).length, 0);
  const card = getAbilityCards(full, sq('c1')).find((c) => c.id === 'random-teleport');
  assert.equal(card.status, 'unavailable');
  assert.equal(getActions(full).some((a) => a.ability === 'random-teleport'), false);
});

test('13. Curse of Silence persists and locks only supermoves', () => {
  const s0 = makeState({
    elixir: { w: 9 },
    pieces: [['wB', 'c1'], ['wK', 'a1'], ['bK', 'h8'], ['bN', 'f6'], ['bR', 'c8']],
  });
  const targets0 = getAbilityTargets(s0, sq('c1'), 'curse-of-silence').map(
    (t) => `${sqName(t.square)}:${t.part}`,
  );
  assert.ok(targets0.includes('f6:unit'));
  assert.ok(targets0.includes('h8:unit'), 'the enemy king is a valid target');
  assert.ok(!targets0.some((t) => t.startsWith('c8')), 'the rook on a different color is not');
  const s1 = apply(s0, { kind: 'super', ability: 'curse-of-silence', from: sq('c1'), target: sq('f6') });
  assert.equal(at(s1, 'f6').cursed, true);
  assert.equal(s1.elixir.w, 0);
  assert.equal(s1.turn, 'b');
  assert.equal(s1.outcome, null);

  // The cursed knight still moves normally.
  assert.ok(getActions(s1).some((a) => a.kind === 'move' && a.from === sq('f6')));

  // Black rook takes the bishop. The curse stays.
  const s2 = apply(s1, { kind: 'move', from: sq('c8'), to: sq('c1') });
  assert.equal(at(s2, 'c1').type, 'r', 'the bishop is gone and the rook sits on c1');
  assert.equal(at(s2, 'f6').cursed, true, 'curse remains after the bishop is captured');

  // Give black elixir: the cursed knight still cannot use Phantom Knight.
  const rich = { ...s2, elixir: { ...s2.elixir, b: 20 } };
  assert.equal(
    getActions(rich).some((a) => a.ability === 'phantom-knight' && a.from === sq('f6')),
    false,
  );
  assert.equal(
    getAbilityCards(rich, sq('f6')).find((c) => c.id === 'phantom-knight').status,
    'cursed',
  );

  // Already cursed pieces are not offered again.
  const s3 = { ...s0, board: s0.board.map((p) => (p ? { ...p, mounted: p.mounted ? { ...p.mounted } : null } : p)) };
  s3.board[sq('f6')].cursed = true;
  assert.deepEqual(
    getAbilityTargets(s3, sq('c1'), 'curse-of-silence').map((t) => `${sqName(t.square)}:${t.part}`),
    ['h8:unit'],
    'the cursed knight is no longer offered, the king still is',
  );

  // The enemy king can be cursed: both royal supermoves lock.
  const k0 = makeState({
    turn: 'w',
    elixir: { w: 9 },
    pieces: [['wB', 'd1'], ['wK', 'a1'], ['bK', 'e8'], ['bP', 'd7', 'promoted']],
  });
  const targets = getAbilityTargets(k0, sq('d1'), 'curse-of-silence').map((t) => sqName(t.square));
  assert.ok(targets.includes('e8'), 'king is a valid curse target');
  const k1 = apply(k0, { kind: 'super', ability: 'curse-of-silence', from: sq('d1'), target: sq('e8') });
  assert.equal(at(k1, 'e8').cursed, true);
  const richB = { ...k1, elixir: { ...k1.elixir, b: 20 } };
  const blackSupers = getActions(richB).filter((a) => a.kind === 'super' && a.from === sq('e8'));
  assert.equal(blackSupers.length, 0, 'cursed king has no supermoves');
  assert.ok(getActions(richB).some((a) => a.kind === 'move' && a.from === sq('e8')));

  // A mounted pair can be cursed part by part.
  const m0 = makeState({
    elixir: { w: 18 },
    pieces: [['wB', 'c1'], ['wK', 'a1'], ['bK', 'h8'], ['bN', 'f6', 'mounted']],
  });
  const both = getAbilityTargets(m0, sq('c1'), 'curse-of-silence')
    .filter((t) => t.square === sq('f6'))
    .map((t) => t.part)
    .sort();
  assert.deepEqual(both, ['knight', 'pawn']);
  const m1 = apply(m0, { kind: 'super', ability: 'curse-of-silence', from: sq('c1'), target: sq('f6'), part: 'pawn' });
  assert.equal(at(m1, 'f6').cursed, false);
  assert.equal(at(m1, 'f6').mounted.cursed, true);
  const m2 = apply(
    { ...m1, turn: 'w' },
    { kind: 'super', ability: 'curse-of-silence', from: sq('c1'), target: sq('f6'), part: 'knight' },
  );
  assert.equal(at(m2, 'f6').cursed, true);
  assert.equal(
    getAbilityTargets(m2, sq('c1'), 'curse-of-silence').filter((t) => t.square === sq('f6')).length,
    0,
    'a fully cursed mounted pair cannot be targeted again',
  );
});

test('14. Divine Intervention costs 3 and does not move a piece or end the turn', () => {
  const s0 = makeState({ elixir: { w: 3 }, pieces: [['wB', 'c1'], ['wK', 'e1'], ['bK', 'e8'], ['bP', 'd7']] });
  assert.equal(getActions(s0).some((a) => a.ability === 'divine-intervention'), false);
  const s1 = apply(s0, { kind: 'info', ability: 'divine-intervention', from: sq('c1') });
  assert.equal(s1.turn, 'w', 'turn does not pass');
  assert.equal(s1.elixir.w, 0);
  assert.equal(at(s1, 'c1').type, 'b', 'bishop stays');
  assert.equal(at(s1, 'd7').type, 'p', 'no move was executed');
  assert.equal(s1.lastEntry.label, 'Divine Intervention');
  assert.ok(getActions(s1).length > 0, 'player still has an action');

  const poor = makeState({ elixir: { w: 2 }, pieces: [['wB', 'c1'], ['wK', 'e1'], ['bK', 'e8']] });
  assert.throws(() => apply(poor, { kind: 'info', ability: 'divine-intervention', from: sq('c1') }));
  const cursed = makeState({ elixir: { w: 3 }, pieces: [['wB', 'c1', 'cursed'], ['wK', 'e1'], ['bK', 'e8']] });
  assert.throws(() => apply(cursed, { kind: 'info', ability: 'divine-intervention', from: sq('c1') }));
});
