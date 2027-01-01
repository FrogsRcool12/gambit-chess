import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createState,
  kingDangerSquare,
  kingInDanger,
} from '../src/engine/superchess/index.js';
import { makeState, sq } from './helpers.mjs';

test('initial position: neither king is in danger', () => {
  const state = createState();
  assert.equal(kingInDanger(state, 'w'), false);
  assert.equal(kingInDanger(state, 'b'), false);
  assert.equal(kingDangerSquare(state, 'w'), null);
});

test('rook and queen give danger along open lines; blockers stop it', () => {
  const open = makeState({ pieces: [['wK', 'e1'], ['bK', 'h8'], ['bR', 'e8']] });
  assert.equal(kingInDanger(open, 'w'), true);
  assert.equal(kingDangerSquare(open, 'w'), sq('e1'));
  assert.equal(kingInDanger(open, 'b'), false);
  assert.equal(kingDangerSquare(open, 'b'), null);

  const blocked = makeState({
    pieces: [['wK', 'e1'], ['wP', 'e4'], ['bK', 'h8'], ['bR', 'e8']],
  });
  assert.equal(kingInDanger(blocked, 'w'), false);

  const diagonal = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bQ', 'h4']],
  });
  assert.equal(kingInDanger(diagonal, 'w'), true);
});

test('pawn danger follows the pawn direction', () => {
  const blackPawn = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bP', 'd2']],
  });
  assert.equal(kingInDanger(blackPawn, 'w'), true);

  const whitePawn = makeState({
    pieces: [['bK', 'e8'], ['wK', 'h1'], ['wP', 'd7']],
  });
  assert.equal(kingInDanger(whitePawn, 'b'), true);

  const behind = makeState({
    pieces: [['bK', 'e1'], ['wK', 'h8'], ['wP', 'd2']],
  });
  assert.equal(kingInDanger(behind, 'b'), false);
});

test('knights (also mounted), bishops and kings give danger', () => {
  const knight = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bN', 'f3']],
  });
  assert.equal(kingInDanger(knight, 'w'), true);

  const mounted = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bN', 'f3', 'mounted']],
  });
  assert.equal(kingInDanger(mounted, 'w'), true);

  const bishop = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bB', 'h4']],
  });
  assert.equal(kingInDanger(bishop, 'w'), true);

  const adjacent = makeState({
    pieces: [['wK', 'e1'], ['bK', 'e2']],
  });
  assert.equal(kingInDanger(adjacent, 'w'), true);
  assert.equal(kingInDanger(adjacent, 'b'), true);
});

test('cursed pieces still attack, and a missing king is not in danger', () => {
  const cursed = makeState({
    pieces: [['wK', 'e1'], ['bK', 'h8'], ['bR', 'e8', 'cursed']],
  });
  assert.equal(kingInDanger(cursed, 'w'), true);

  const noKing = makeState({ pieces: [['bK', 'e8'], ['wR', 'e1']] });
  assert.equal(kingDangerSquare(noKing, 'w'), null);
  assert.equal(kingDangerSquare(noKing, 'b'), sq('e8'));
  assert.equal(kingInDanger(noKing, 'b'), true, 'white rook on e1 attacks e8');
});
