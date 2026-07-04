// Combat resolution: melee/ranged rolls, kills, wizard death.
// Attack roll (from $B26E): attacker stat + bonus + rand10 vs defender stat
// + bonus + rand10; ties go to the defender.
import { rand10, isStructure, isSpread, PIECE } from "./state.js";
import { INK } from "./renderer.js";
import { playSound } from "./sound.js";

// Remove the piece at (x,y). Handles riders (mounts/blob captives), corpses
// and wizard deaths. `magical` kills leave no corpse.
export async function killPiece(ctx, x, y, { magical = false, silent = false } = {}) {
  const { game, ui } = ctx;
  const cell = game.cell(x, y);
  const piece = cell.piece;
  if (!piece) return;

  if (piece.isWizard) {
    await wizardDies(ctx, x, y, piece.player);
    return;
  }

  const rider = piece.rider;
  const d = piece.def;
  const noCorpse =
    magical || piece.illusion || piece.undead || !d.corpse ||
    isStructure(piece.type) || isSpread(piece.type);

  cell.piece = null;
  if (!noCorpse) cell.corpse = piece.type;

  if (rider) {
    if (rider.isWizard && piece.type === PIECE.BLOB) {
      // wizard freed from the blob
      cell.piece = rider;
      cell.corpse = null;
    } else if (rider.isWizard) {
      // mount killed: wizard dismounts in place
      cell.piece = rider;
      cell.corpse = null;
    } else {
      // engulfed creature restored
      cell.piece = rider;
    }
  }
  if (!silent) ui.drawCell(x, y);
}

export async function wizardDies(ctx, x, y, player) {
  const { game, ui } = ctx;
  await ui.wizardDeath(x, y, player);
  game.cell(x, y).piece = null;
  player.dead = true;
  game.destroyWizardPieces(player.index);
  ui.drawBoard();
  await ui.flashMessage(player.name + " IS DEAD", INK.RED, 1600);
}

// Can `attacker` engage/attack `target` at all (undead rules)?
export function canAttack(game, attacker, target) {
  if (game.isUndeadPiece(target) && !game.canAttackUndead(attacker)) return false;
  return true;
}

// Melee or ranged attack. Returns true if the defender was killed.
export async function resolveAttack(ctx, ax, ay, tx, ty, ranged = false) {
  const { game, ui } = ctx;
  const attacker = game.pieceAt(ax, ay);
  const target = game.pieceAt(tx, ty);
  if (!attacker || !target) return false;

  const as = game.stats(attacker);
  const ds = game.stats(target);
  const attackStat = ranged ? as.rcm : as.com;

  if (!ranged) await ui.attackFlash(tx, ty);

  const attackTotal = attackStat + rand10();
  const defendTotal = ds.def + rand10();
  if (defendTotal >= attackTotal) {
    // defender survives (ties to defender)
    ui.drawCell(tx, ty);
    return false;
  }

  const wasWizard = target.isWizard;
  await killPiece(ctx, tx, ty, { magical: false });

  // melee winner moves into the vacated square (if mobile and still there).
  // A dead wizard's square may hold a freed rider, so re-check emptiness.
  if (!ranged && as.mov > 0 && !wasWizard && game.pieceAt(ax, ay) === attacker) {
    const cell = game.cell(tx, ty);
    if (!cell.piece) {
      game.cell(ax, ay).piece = null;
      cell.piece = attacker;
      ui.drawCell(ax, ay);
      ui.drawCell(tx, ty);
    }
  }
  return true;
}

// Adjacent enemy pieces that could engage `piece` at (x,y).
export function engageableNeighbours(game, x, y, piece) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!game.inBounds(nx, ny)) continue;
      const n = game.pieceAt(nx, ny);
      if (!n) continue;
      const owner = n.isWizard ? n.player.index : n.owner;
      if (owner === (piece.isWizard ? piece.player.index : piece.owner)) continue;
      if (game.stats(n).com > 0) out.push({ x: nx, y: ny, piece: n });
    }
  return out;
}

// Engagement roll at the start of a piece's move (per the rules: mnv decides
// whether the piece breaks free of adjacent engageable enemies).
export function engagementRoll(game, piece) {
  const s = game.stats(piece);
  if (s.mnv === Infinity) return false; // shadow form always disengages
  return rand10() >= s.mnv; // low mnv = usually stays engaged
}

export function playEngaged() {
  playSound("engaged");
}
