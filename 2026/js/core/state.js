// Chaos 2026 - core game state: board, pieces, players, alignment, dice and
// geometry. Ported from web/js/state.js (faithful to the 1985 original);
// rendering-agnostic. Adds an optional seeded RNG for reproducible games.
import { CREATURES } from "../data/creatures.js";
import { SPELL_RECORDS } from "../data/spells.js";

export const COLS = 15;
export const ROWS = 10;

// ------------------------------------------------------------------- RNG
// Defaults to Math.random; setSeed() switches to deterministic mulberry32.
let _rng = Math.random;
export function setSeed(seed) {
  let s = seed >>> 0;
  _rng = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const random = () => _rng();
export const rand10 = () => Math.floor(_rng() * 10);

// Board distance, stored doubled: 2*max(dx,dy) + min(dx,dy)  (diagonal = 1.5)
export function dist2x(x0, y0, x1, y1) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  return 2 * Math.max(dx, dy) + Math.min(dx, dy);
}

export const PIECE = {
  MAGIC_WOOD: 36,
  SHADOW_WOOD: 37,
  MAGIC_CASTLE: 38,
  DARK_CITADEL: 39,
  WALL: 40,
  BLOB: 34,
  FIRE: 35,
};

export const isStructure = (id) => id >= 36 && id <= 40;
export const isTree = (id) => id === PIECE.MAGIC_WOOD || id === PIECE.SHADOW_WOOD;
export const isSpread = (id) => id === PIECE.BLOB || id === PIECE.FIRE;
// Transparent pieces don't block line of sight (Ghost=29, Magic Fire=35).
export const isTransparent = (id) => id === 29 || id === PIECE.FIRE;
// Naturally undead creatures: Vampire, Ghost, Spectre, Wraith, Skeleton, Zombie.
export const NATURAL_UNDEAD = new Set([28, 29, 30, 31, 32, 33]);
// Flying creatures per the stats table.
export const FLYING = new Set([19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
// Mountable by owner: Horse, Unicorn, Centaur, Pegasus, Gryphon, Manticore.
export const MOUNTS = new Set([16, 17, 18, 19, 20, 21]);
// Mountable by any wizard (MountAny): Magic Wood, Magic Castle, Dark Citadel.
export const MOUNT_ANY = new Set([PIECE.MAGIC_WOOD, PIECE.MAGIC_CASTLE, PIECE.DARK_CITADEL]);

export const creatureDef = (id) => CREATURES[id - 1];

export class Piece {
  constructor(type, owner) {
    this.type = type; // creature id, or 0 for wizard
    this.owner = owner; // player index
    this.illusion = false;
    this.undead = false;
    this.moved = false;
    this.engaged = false;
    this.rider = null; // wizard piece hidden on a mount / piece engulfed by blob
    this.expires = false; // castles/citadels/woods
  }
  get isWizard() {
    return this.type === 0;
  }
  get def() {
    return creatureDef(this.type);
  }
}

export class WizardPiece extends Piece {
  constructor(owner, player) {
    super(0, owner);
    this.player = player;
    this.undead = false;
  }
}

export class Cell {
  constructor() {
    this.piece = null;
    this.corpse = null; // creature id of corpse lying here
  }
}

export class Player {
  constructor(index) {
    this.index = index;
    this.name = "";
    this.computer = false;
    this.level = 0; // 1-8 for computer
    this.charIndex = index; // 0-7 wizard model
    this.color = 7; // player colour index 0-7
    this.dead = false;
    this.hand = []; // [{spell, sort}]
    this.chosen = null; // spell chosen this turn
    this.chosenIllusion = false;
    // stats generated per MAKCHR
    this.com = 0;
    this.defence = 0;
    this.mnv = 0;
    this.res = 0;
    this.mov = 1;
    this.rcm = 0;
    this.rng = 0;
    this.ability = 0;
    this.spellCount = 0;
    // buff flags
    this.shield = false;
    this.armour = false;
    this.sword = false;
    this.knife = false;
    this.bow = false;
    this.wings = false;
    this.shadow = false;
    this.wizard = null; // WizardPiece
    this.x = 0;
    this.y = 0; // wizard board position (tracked even when mounted)
  }
}

// MAKCHR: generate wizard stats. lvl = 0 for humans, 1-8 difficulty for AI.
export function generateWizardStats(p, lvl) {
  const l = p.computer ? lvl : 0;
  p.com = (rand10() >> 1) + 1 + (l >> 1);
  p.defence = (rand10() >> 1) + 1 + (l >> 1);
  p.mov = 1;
  p.mnv = (rand10() >> 1) + 3 + (l >> 2);
  p.res = (rand10() >> 2) + 6;
  p.spellCount = Math.min((rand10() >> 1) + 11 + l, 20);
  p.ability = rand10() < 2 ? rand10() >> 2 : 0;
  p.rcm = 0;
  p.rng = 0;
}

// Deal the spell hand: slot 0 = Disbelieve, then spellCount uniform random
// picks from records 2..65, sorted descending on the sort key.
export function dealSpells(p) {
  const hand = [{ spell: SPELL_RECORDS[0], sort: 12 + (rand10() >> 1) }];
  for (let i = 0; i < p.spellCount; i++) {
    const rec = SPELL_RECORDS[2 + Math.floor(random() * 64) - 1];
    hand.push({ spell: rec, sort: rec.sort });
  }
  hand.sort((a, b) => b.sort - a.sort || a.spell.index - b.spell.index);
  p.hand = hand;
}

// Wizard starting placements (row, col) per player count, from $909F.
export const PLACEMENTS = {
  2: [[4, 1], [4, 13]],
  3: [[1, 7], [8, 1], [8, 13]],
  4: [[1, 1], [1, 13], [8, 1], [8, 13]],
  5: [[0, 7], [3, 0], [3, 14], [9, 3], [9, 11]],
  6: [[0, 7], [1, 0], [1, 14], [8, 0], [9, 7], [8, 14]],
  7: [[0, 7], [1, 1], [1, 13], [6, 0], [6, 14], [9, 4], [9, 10]],
  8: [[0, 0], [0, 7], [0, 14], [4, 0], [4, 14], [9, 0], [9, 7], [9, 14]],
};

export class Game {
  constructor(players) {
    this.players = players;
    this.balance = 0; // world alignment: + law, - chaos
    this.turn = 0;
    this.turnLimit = players.length * 2 + 15;
    this.board = [];
    for (let y = 0; y < ROWS; y++) {
      const row = [];
      for (let x = 0; x < COLS; x++) row.push(new Cell());
      this.board.push(row);
    }
    const placement = PLACEMENTS[players.length];
    players.forEach((p, i) => {
      const [r, c] = placement[i];
      const wiz = new WizardPiece(i, p);
      p.wizard = wiz;
      p.x = c;
      p.y = r;
      this.board[r][c].piece = wiz;
    });
  }

  cell(x, y) {
    return this.board[y] && this.board[y][x];
  }
  pieceAt(x, y) {
    const c = this.cell(x, y);
    return c ? c.piece : null;
  }
  inBounds(x, y) {
    return x >= 0 && x < COLS && y >= 0 && y < ROWS;
  }

  alive() {
    return this.players.filter((p) => !p.dead);
  }

  // Find a piece's coordinates.
  find(piece) {
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        if (this.board[y][x].piece === piece) return { x, y };
    return null;
  }

  *pieces() {
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const p = this.board[y][x].piece;
        if (p) yield { x, y, piece: p };
      }
  }

  // Effective stats for a piece (wizard buffs / mount stats).
  stats(piece) {
    if (piece.isWizard) {
      const p = piece.player;
      let com = p.com, def = p.defence, mov = p.mov, mnv = p.mnv;
      let rcm = p.rcm, rng = p.rng;
      if (p.knife) com += 2;
      if (p.sword) com += 4;
      if (p.shield) def += 2;
      if (p.armour) def += 4;
      if (p.bow) { rcm = 3; rng = 6; }
      if (p.wings) mov = 6;
      if (p.shadow) { mov = 3; def += 2; mnv = Infinity; }
      return { com, def, mov, mnv, rcm, rng, res: p.res };
    }
    const d = piece.def;
    return { com: d.com, def: d.def, mov: d.mov, mnv: d.mnv, rcm: d.rcm, rng: d.rng, res: d.res };
  }

  isFlying(piece) {
    if (piece.isWizard) return piece.player.wings || piece.player.shadow;
    return FLYING.has(piece.type);
  }

  isUndeadPiece(piece) {
    return piece.undead || (!piece.isWizard && NATURAL_UNDEAD.has(piece.type));
  }

  canAttackUndead(piece) {
    if (this.isUndeadPiece(piece)) return true;
    if (piece.isWizard) {
      const p = piece.player;
      return p.sword || p.knife || p.bow;
    }
    return false;
  }

  // Line of sight between tile centres; transparent pieces don't block.
  lineOfSight(x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0, y = y0;
    for (;;) {
      if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) {
        const p = this.pieceAt(x, y);
        if (p && !isTransparent(p.type)) return false;
      }
      if (x === x1 && y === y1) return true;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }

  // Adjusted casting chance 0..9 (from $92F9).
  adjustedChance(player, spell) {
    let c = spell.chance;
    if (this.balance !== 0 && spell.align !== 0 &&
        Math.sign(this.balance) === Math.sign(spell.align)) {
      c += Math.abs(this.balance) >> 2;
    }
    c += player.ability;
    return Math.max(0, Math.min(9, c));
  }

  shiftBalance(align) {
    this.balance += align;
  }

  // Kill a wizard: remove them and all pieces they own.
  destroyWizardPieces(playerIndex) {
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const c = this.board[y][x];
        if (c.piece && !c.piece.isWizard && c.piece.owner === playerIndex) {
          if (c.piece.rider && c.piece.rider.isWizard) {
            // mounted enemy wizard survives; dismount in place
            c.piece = c.piece.rider;
          } else {
            c.piece = null;
          }
        }
      }
  }
}
