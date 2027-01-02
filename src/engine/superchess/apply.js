// Applies one action (normal move, supermove, dismount, pass or info action)
// and returns a new state. History and elixir are updated here.

import {
  ABILITIES,
  COLOR_NAME,
  PIECE_NAME,
  PROMOTION_PIECES,
  fileOf,
  rankOf,
  onBoard,
  idx,
  sqName,
  otherColor,
  unitValue,
  cloneState,
  positionKey,
} from './core.js';
import { generateMoves } from './moves.js';
import {
  abilityStatus,
  getActions,
  mountInfo,
  dismountInfo,
  wrathTargets,
  hookTargets,
  teleportDests,
  phantomTargets,
  exchangeTargets,
  devolutionTargets,
  curseTargets,
  homeRankPawnSquare,
} from './abilities.js';

function pay(next, actor, cost) {
  if (next.elixir[actor] < cost) throw new Error('Not enough elixir');
  next.elixir[actor] -= cost;
}

function destroy(next, sq, actor, destroyed) {
  const piece = next.board[sq];
  if (!piece) return null;
  next.board[sq] = null;
  const value = unitValue(piece);
  if (value > 0) {
    const recipient = piece.color === actor ? otherColor(actor) : actor;
    next.elixir[recipient] += value;
  }
  if (piece.type === 'k') {
    next.outcome = { type: 'king-captured', winner: otherColor(piece.color) };
  }
  destroyed.push({
    square: sq,
    color: piece.color,
    type: piece.type,
    value,
    mounted: Boolean(piece.mounted),
  });
  return piece;
}

function finish(next, actor, kind, label, destroyed, before, beforeOpp, extraDetail = '') {
  const opp = otherColor(actor);
  const delta = next.elixir[actor] - before;
  const oppDelta = next.elixir[opp] - beforeOpp;
  const parts = [];
  if (destroyed.length > 0) {
    parts.push(
      `Destroyed ${destroyed
        .map((d) => `${COLOR_NAME[d.color]} ${PIECE_NAME[d.type]}${d.mounted ? ' + pawn' : ''} (${d.value})`)
        .join(', ')}`,
    );
  }
  if (extraDetail) parts.push(extraDetail);
  if (delta > 0) parts.push(`+${delta} elixir`);
  else if (delta < 0) parts.push(`${delta} elixir`);
  if (oppDelta > 0) parts.push(`opponent +${oppDelta} elixir`);

  const entry = {
    color: actor,
    kind,
    label,
    detail: parts.join(' Â· '),
    moveNo: next.moveNo,
    elixirDelta: delta,
    destroyed,
  };
  next.history.push(entry);
  next.lastEntry = entry;
  next.turn = opp;
  next.moveNo += 1;
  return next;
}

function applyMove(next, action, destroyed) {
  const actor = next.turn;
  const b = next.board;
  const mv = generateMoves(next).find(
    (m) =>
      m.from === action.from &&
      m.to === action.to &&
      (m.promotion || null) === (action.promotion || null),
  );
  if (!mv) throw new Error('Illegal move');

  const piece = b[mv.from];
  const movedType = piece.type;
  let label;
  let captured = false;

  if (mv.flag === 'castle') {
    const rook = b[mv.rookFrom];
    b[mv.rookFrom] = null;
    b[mv.rookTo] = rook;
    rook.moved = true;
    b[mv.from] = null;
    b[mv.to] = piece;
    piece.moved = true;
    label = fileOf(mv.to) === 6 ? 'O-O' : 'O-O-O';
  } else {
    if (mv.flag === 'ep') {
      destroy(next, mv.capturedSq, actor, destroyed);
      captured = true;
    } else if (b[mv.to] && b[mv.to].color !== actor) {
      destroy(next, mv.to, actor, destroyed);
      captured = true;
    }
    b[mv.from] = null;
    b[mv.to] = piece;
    piece.moved = true;
    if (mv.promotion) {
      piece.type = mv.promotion;
      piece.original = false;
    }
    if (movedType === 'p') {
      label = `${captured ? `${'abcdefgh'[fileOf(mv.from)]}x` : ''}${sqName(mv.to)}${mv.promotion ? `=${mv.promotion.toUpperCase()}` : ''}`;
    } else {
      label = `${movedType.toUpperCase()}${captured ? 'x' : ''}${sqName(mv.to)}`;
    }
  }

  next.epTarget = null;
  if (movedType === 'p' && Math.abs(mv.to - mv.from) === 16) {
    next.epTarget = (mv.from + mv.to) / 2;
  }
  next.lastSquares = [mv.from, mv.to];
  next._label = label;
  return label;
}

function applySuper(next, action, destroyed, rng) {
  const actor = next.turn;
  const b = next.board;
  const id = action.ability;
  const def = ABILITIES[id];
  if (!def) throw new Error('Unknown supermove');
  const piece = b[action.from];
  if (!piece || piece.color !== actor || piece.type !== def.piece) {
    throw new Error('That piece cannot use this supermove');
  }
  const check = abilityStatus(next, action.from, id);
  if (check.status !== 'ready') throw new Error(check.hint || 'Supermove unavailable');
  pay(next, actor, def.cost);
  let label = def.name;
  let extra = '';
  const from = action.from;

  switch (id) {
    case 'royal-detonation': {
      const affected = [];
      const f = fileOf(from);
      const r = rankOf(from);
      for (const [df, dr] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
        const nf = f + df;
        const nr = r + dr;
        if (!onBoard(nf, nr)) continue;
        const sq = idx(nf, nr);
        if (b[sq]) affected.push(sq);
      }
      for (const sq of affected) destroy(next, sq, actor, destroyed);
      next.lastSquares = [from, ...affected];
      break;
    }
    case 'royal-exchange': {
      const target = action.target;
      if (!exchangeTargets(next, from).includes(target)) throw new Error('No queen to swap with');
      const queen = b[target];
      b[from] = queen;
      b[target] = piece;
      queen.moved = true;
      piece.moved = true;
      next.lastSquares = [from, target];
      extra = `${sqName(from)} and ${sqName(target)} swapped`;
      break;
    }
    case 'devolution': {
      const target = action.target;
      if (!devolutionTargets(next, from).includes(target)) {
        throw new Error('No queen can return to its home rank');
      }
      const queen = b[target];
      const gain = queen.original ? 9 : 1;
      const dest = homeRankPawnSquare(actor, fileOf(target));
      next.elixir[actor] += gain;
      b[target] = null;
      queen.type = 'p';
      queen.original = false;
      queen.moved = false;
      b[dest] = queen;
      next.lastSquares = [target, dest];
      extra = `Queen became a pawn on ${sqName(dest)}`;
      break;
    }
    case 'queens-wrath': {
      const targets = wrathTargets(next, from);
      if (targets.length === 0) throw new Error('No enemy piece in reach');
      for (const sq of targets) destroy(next, sq, actor, destroyed);
      next.lastSquares = [from, ...targets];
      break;
    }
    case 'rescue-hook':
    case 'enemy-grapple': {
      const friendly = id === 'rescue-hook';
      const target = action.target;
      if (!hookTargets(next, from, friendly).includes(target)) {
        throw new Error('That piece cannot be pulled');
      }
      const df = Math.sign(fileOf(target) - fileOf(from));
      const dr = Math.sign(rankOf(target) - rankOf(from));
      const dest = idx(fileOf(from) + df, rankOf(from) + dr);
      const pulled = b[target];
      b[target] = null;
      b[dest] = pulled;
      pulled.moved = true;
      next.lastSquares = [from, target, dest];
      extra = `${COLOR_NAME[pulled.color]} ${PIECE_NAME[pulled.type]} pulled to ${sqName(dest)}`;
      break°¢Ğ¢66Rw&æFöÒ×FVÆW÷'Bs¢°¢6öç7BFW7G2ÒFVÆW÷'DFW7G2†æW‡BÂg&öÒ“°¢–b†FW7G2æÆVæwF‚ÓÓÒ’F‡&÷ræWrW'&÷"‚tæòV×G’7V&RöbF†R6ÖR6öÆ÷"r“°¢ÆWBFW7BÒ7F–öâçF&vWC°¢–b†FW7BÓÒçVÆÂ’FW7BÒFW7G5´ÖF‚æfÆö÷"‡&ær‚’¢FW7G2æÆVæwF‚•Ó°¢–b‚FW7G2æ–æ6ÇVFW2†FW7B’’F‡&÷ræWrW'&÷"‚t–çfÆ–BFVÆW÷'B7V&Rr“°¢%¶g&öÕÒÒçVÆÃ°¢%¶FW7EÒÒ–V6S°¢–V6RæÖ÷fVBÒG'VS°¢æW‡BæÆ7E7V&W2Ò¶g&öÒÂFW7EÓ°¢W‡G&ÒFVÆW÷'FVBFòG·7æÖR†FW7B—Ö°¢'&V³°¢Ğ¢66Rv7W'6RÖöb×6–ÆVæ6Rs¢°¢6öç7BF&vWBÒ7F–öâçF&vWC°¢6öç7BF&vWE–V6RÒ%·F&vWEÓ°¢ÆWB'BÒ7F–öâç'C°¢–b‚'B’'BÒF&vWE–V6RbbF&vWE–V6RçG—RÓÓÒvârbbF&vWE–V6RæÖ÷VçFVBòv¶æ–v‡Br¢wVæ—Bs°¢6öç7Bö²Ò7W'6UF&vWG2†æW‡BÂg&öÒ’ç6öÖR‚‡B’ÓâBç7V&RÓÓÒF&vWBbbBç'BÓÓÒ'B“°¢–b‚ö²’F‡&÷ræWrW'&÷"‚t–çfÆ–B7W'6RF&vWBr“°¢–b‡'BÓÓÒwvâr’F&vWE–V6RæÖ÷VçFVBæ7W'6VBÒG'VS°¢VÇ6RF&vWE–V6Ræ7W'6VBÒG'VS°¢æW‡BæÆ7E7V&W2Ò¶g&öÒÂF&vWEÓ°¢W‡G&Ò7W'6VBG´4ôÄõ%ôäÔU·F&vWE–V6Ræ6öÆ÷%×ÒGµ”T4UôäÔU·F&vWE–V6RçG—U×ÒG·'BÓÓÒwvâròrÖ÷VçFVBvâr¢rwÖ°¢'&V³°¢Ğ¢66Rw†çFöÒÖ¶æ–v‡Bs¢°¢6öç7BF&vWBÒ7F–öâçF&vWC°¢–b‚†çFöÕF&vWG2†æW‡BÂg&öÒ’æ–æ6ÇVFW2‡F&vWB’’F‡&÷ræWrW'&÷"‚t–çfÆ–B§V×7V&Rr“°¢%¶g&öÕÒÒçVÆÃ°¢%·F&vWEÒÒ–V6S°¢–V6RæÖ÷fVBÒG'VS°¢æW‡BæÆ7E7V&W2Ò¶g&öÒÂF&vWEÓ°¢W‡G&Ò§V×VBFòG·7æÖR‡F&vWB—Ö°¢'&V³°¢Ğ¢66RvÖ÷VçFVB×vâs¢°¢6öç7B–æfòÒÖ÷VçD–æfò†æW‡BÂg&öÒ“°¢–b‚–æfòæö²’F‡&÷ræWrW'&÷"†–æfòæ†–çB“°¢6öç7B¶æ–v‡BÒ%¶–æfòæ¶æ–v‡E7Ó°¢¶æ–v‡BæÖ÷VçFVBÒ²–C¢–V6Ræ–BÂ7W'6VC¢–V6Ræ7W'6VBÓ°¢%¶g&öÕÒÒçVÆÃ°¢æW‡BæÆ7E7V&W2Ò¶g&öÒÂ–æfòæ¶æ–v‡E7Ó°¢W‡G&ÒvâÖ÷VçFVBöâF†R¶æ–v‡BöâG·7æÖR†–æfòæ¶æ–v‡E7—Ö°¢'&V³°¢Ğ¢66Rv66Vç6–öâs¢°¢–b‚$ôÔõD”ôåõ”T4U2æ–æ6ÇVFW2†7F–öâç&öÖ÷F–öâ’’F‡&÷ræWrW'&÷"‚t6†ö÷6R–V6Rr“°¢–V6RçG—RÒ7F–öâç&öÖ÷F–öã°¢–V6Ræ÷&–v–æÂÒfÇ6S°¢–V6RæÖ÷fVBÒG'VS°¢æW‡BæÆ7E7V&W2Ò¶g&öÕÓ°¢W‡G&Òvâ&V6ÖRGµ”T4UôäÔU¶7F–öâç&öÖ÷F–öå×Ö°¢'&V³°¢Ğ¢FVfVÇC ¢F‡&÷ræWrW'&÷"‚uVæ¶æ÷vâ7WW&Ö÷fRr“°¢Ğ¢&WGW&â²Æ&VÂÂW‡G&Ó°§Ğ ¦gVæ7F–öâÇ”F—6Ö÷VçB†æW‡BÂ7F–öâÂFW7G&÷–VBÂÆ&VÄ÷WB’°¢6öç7B7F÷"ÒæW‡BçGW&ã°¢6öç7B¶æ–v‡BÒæW‡Bæ&ö&E¶7F–öâæg&öÕÓ°¢–b‚¶æ–v‡BÇÂ¶æ–v‡Bæ6öÆ÷"ÓÒ7F÷"’F‡&÷ræWrW'&÷"‚u–÷R6âöæÇ’F—6Ö÷VçB–÷W"÷vâ¶æ–v‡Br“°¢6öç7B–æfòÒF—6Ö÷VçD–æfò†æW‡BÂ7F–öâæg&öÒ“°¢–b‚–æfòæö²’F‡&÷ræWrW'&÷"†–æfòæ†–çB“°¢–b†–æfòç&öÖ÷F–öâbb$ôÔõD”ôåõ”T4U2æ–æ6ÇVFW2†7F–öâç&öÖ÷F–öâ’’°¢F‡&÷ræWrW'&÷"‚t6†ö÷6R&öÖ÷F–öâ–V6Rr“°¢Ğ¢6öç7BÖ÷VçFVBÒ¶æ–v‡BæÖ÷VçFVC°¢6öç7Bvå–V6RÒ°¢–C¢Ö÷VçFVBæ–BÀ¢6öÆ÷#¢7F÷"À¢G—S¢–æfòç&öÖ÷F–öâò7F–öâç&öÖ÷F–öâ¢wrÀ¢÷&–v–æÃ¢fÇ6RÀ¢7W'6VC¢Ö÷VçFVBæ7W'6VBÀ¢Ö÷fVC¢G'VRÀ¢Ö÷VçFVC¢çVÆÂÀ¢Ó°¢¶æ–v‡BæÖ÷VçFVBÒçVÆÃ°¢æW‡Bæ&ö&E¶–æfòçFõÒÒvå–V6S°¢æW‡BæÆ7E7V&W2Ò¶7F–öâæg&öÒÂ–æfòçFõÓ°¢Æ&VÄ÷WBçW6‚€¢F—6Ö÷VçBG¶–æfòç&öÖ÷F–öâòÒG¶7F–öâç&öÖ÷F–öâçFõWW$66R‚—Ö¢rwÖÀ¢“°¢&WGW&âvâ6WBF÷vâöâG·7æÖR†–æfòçFò—Ö°§Ğ ¢ò¢ ¢¢6÷VçG2F†R÷6—F–öâgFW"â7F–öââv†VâF†R6ÖR÷6—F–öâv—F‚F†R6ÖP¢¢6–FRFòÖ÷fRV'2f÷"F†RF†—&BF–ÖRÂF†RvÖRVæG2–âG&rà¢¢ğ¦gVæ7F–öâG&6µ&WWF—F–öâ‡&WbÂæW‡B’°¢6öç7B6÷VçG2ÒæW‡Bç&WWF—F–öã°¢òòF†R7F'F–ær÷6—F–öâöbF†RvÖR6÷VçG22—G2f—'7BV&æ6Rà¢–b‡&Wbæ†—7F÷'’æÆVæwF‚ÓÓÒ’°¢6öç7B7F'D¶W’Ò÷6—F–öä¶W’‡&Wb“°¢–b‚6÷VçG5·7F'D¶W•Ò’6÷VçG5·7F'D¶W•ÒÒ°¢Ğ¢6öç7B¶W’Ò÷6—F–öä¶W’†æW‡B“°¢6öç7B6÷VçBÒ†6÷VçG5¶¶W•Òóâ’²°¢6÷VçG5¶¶W•ÒÒ6÷VçC°¢–b†6÷VçBãÒ2bbæW‡Bæ÷WF6öÖR’°¢æW‡Bæ÷WF6öÖRÒ²G—S¢wF‡&VVföÆB×&WWF—F–öârÂv–ææW#¢çVÆÂÓ°¢Ğ¢&WGW&âæW‡C°§Ğ ¦W‡÷'BgVæ7F–öâÇ”7F–öâ‡7FFRÂ7F–öâÂ&ærÒÖF‚ç&æFöÒ’°¢–b‚7FFRÇÂ7F–öâ’F‡&÷ræWrW'&÷"‚tÖ—76–ær7F–öâr“°¢–b‡7FFRæ÷WF6öÖR’F‡&÷ræWrW'&÷"‚uF†RvÖR—2Ç&VG’÷fW"r“°¢6öç7B7F÷"Ò7FFRçGW&ã°¢6öç7B÷Ò÷F†W$6öÆ÷"†7F÷"“°¢6öç7BæW‡BÒ6ÆöæU7FFR‡7FFR“°¢6öç7B&Vf÷&RÒæW‡BæVÆ—†—%¶7F÷%Ó°¢6öç7B&Vf÷&T÷ÒæW‡BæVÆ—†—%¶÷Ó°¢6öç7BFW7G&÷–VBÒµÓ° ¢–b†7F–öâæ¶–æBÓÓÒv–æfòr’°¢6öç7B–V6RÒæW‡Bæ&ö&E¶7F–öâæg&öÕÓ°¢–b‚–V6RÇÂ–V6Ræ6öÆ÷"ÓÒ7F÷"ÇÂ–V6RçG—RÓÒv"r’°¢F‡&÷ræWrW'&÷"‚tF—f–æR–çFW'fVçF–öâæVVG2–÷W"&—6†÷r“°¢Ğ¢–b‡–V6Ræ7W'6VB’F‡&÷ræWrW'&÷"‚t7W'6VB&—6†÷6ææ÷BW6R7WW&Ö÷fW2r“°¢–b†7F–öâæ&–Æ—G’ÓÒvF—f–æRÖ–çFW'fVçF–öâr’F‡&÷ræWrW'&÷"‚uVæ¶æ÷vâ–æfò7F–öâr“°¢6öç7BÆ7BÒæW‡Bæ†—7F÷'•¶æW‡Bæ†—7F÷'’æÆVæwF‚ÒÓ°¢–b†Æ7BbbÆ7Bæ6öÆ÷"ÓÓÒ7F÷"bbÆ7BæÆ&VÂÓÓÒtF—f–æR–çFW'fVçF–öâr’°¢F‡&÷ræWrW'&÷"‚tF—f–æR–çFW'fVçF–öâv2Ç&VG’W6VBF†—2GW&âr“°¢Ğ¢’†æW‡BÂ7F÷"Â$”Ä•D”U5²vF—f–æRÖ–çFW'fVçF–öâuÒæ6÷7B“°¢æW‡BæÆ7E7V&W2Ò¶7F–öâæg&öÕÓ°¢6öç7BVçG'’Ò°¢6öÆ÷#¢7F÷"À¢¶–æC¢w7WW"rÀ¢Æ&VÃ¢tF—f–æR–çFW'fVçF–öârÀ¢FWF–Ã¢t6¶VB7Fö6¶f—6‚f÷"Ö÷fR–FV+rÓ2VÆ—†—"rÀ¢Ö÷fTæó¢æW‡BæÖ÷fTæòÀ¢VÆ—†—$FVÇF¢Ó2À¢FW7G&÷–VC¢µÒÀ¢Ó°¢æW‡Bæ†—7F÷'’çW6‚†VçG'’“°¢æW‡BæÆ7DVçG'’ÒVçG'“°¢&WGW&âG&6µ&WWF—F–öâ‡7FFRÂæW‡B“°¢Ğ ¢–b†7F–öâæ¶–æBÓÓÒw72r’°¢–b†vWD7F–öç2‡7FFR’æÆVæwF‚â’F‡&÷ræWrW'&÷"‚u–÷R7F–ÆÂ†fR7F–öç2r“°¢æW‡BæWF&vWBÒçVÆÃ°¢&WGW&âG&6µ&WWF—F–öâ€¢7FFRÀ¢f–æ—6‚†æW‡BÂ7F÷"Âw72rÂu72rÂFW7G&÷–VBÂ&Vf÷&RÂ&Vf÷&T÷Âtæò7F–öâf–Æ&ÆRr’À¢“°¢Ğ ¢–b†7F–öâæ¶–æBÓÓÒvF—6Ö÷VçBr’°¢æW‡BæWF&vWBÒçVÆÃ°¢6öç7BÆ&VÄ÷WBÒµÓ°¢6öç7BW‡G&ÒÇ”F—6Ö÷VçB†æW‡BÂ7F–öâÂFW7G&÷–VBÂÆ&VÄ÷WB“°¢&WGW&âG&6µ&WWF—F–öâ€¢7FFRÀ¢f–æ—6‚†æW‡BÂ7F÷"ÂvF—6Ö÷VçBrÂÆ&VÄ÷WE³ÒÂFW7G&÷–VBÂ&Vf÷&RÂ&Vf÷&T÷ÂW‡G&’À¢“°¢Ğ ¢–b†7F–öâæ¶–æBÓÓÒw7WW"r’°¢æW‡BæWF&vWBÒçVÆÃ°¢6öç7B²Æ&VÂÂW‡G&ÒÒÇ•7WW"†æW‡BÂ7F–öâÂFW7G&÷–VBÂ&ær“°¢&WGW&âG&6µ&WWF—F–öâ€¢7FFRÀ¢f–æ—6‚†æW‡BÂ7F÷"Âw7WW"rÂÆ&VÂÂFW7G&÷–VBÂ&Vf÷&RÂ&Vf÷&T÷ÂW‡G&’À¢“°¢Ğ ¢6öç7BÆ&VÂÒÇ”Ö÷fR†æW‡BÂ7F–öâÂFW7G&÷–VB“°¢&WGW&âG&6µ&WWF—F–öâ€¢7FFRÀ¢f–æ—6‚†æW‡BÂ7F÷"ÂvÖ÷fRrÂÆ&VÂÂFW7G&÷–VBÂ&Vf÷&RÂ&Vf÷&T÷’À¢“°§Ğ 