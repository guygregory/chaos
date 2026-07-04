// Movement & combat phase: piece selection, walking/flying, engagement,
// mounting, melee and ranged attacks.
import { dist2x, MOUNTS, PIECE } from "./state.js";
import {
  resolveAttack, engageableNeighbours, engagementRoll, canAttack, playEngaged,
} from "./combat.js";
import { INK } from "./renderer.js";
import { EFFECTS } from "./data/effects.js";
import { waitFor, clearKeys, sleep } from "./input.js";
import { playSound } from "./sound.js";

export function ownerOf(piece) {
  return piece.isWizard ? piece.player.index : piece.owner;
}

function clearMovedFlags(game) {
  for (const { piece } of game.pieces()) piece.moved = false;
}

export function canMount(player, piece) {
  if (piece.rider) return false;
  if (MOUNTS.has(piece.type)) return piece.owner === player.index;
  if (piece.type === PIECE.MAGIC_WOOD) return true; // MountAny
  if (piece.type === PIECE.MAGIC_CASTLE || piece.type === PIECE.DARK_CITADEL)
    return piece.owner === player.index;
  return false;
}

// One player's whole movement turn (human).
export async function humanMovePhase(ctx, player) {
  const { game, ui } = ctx;
  ui.drawBoard();
  playSound("new-turn");
  ui.message(player.name + "'S TURN", INK.YELLOW);
  let cx = player.x, cy = player.y;
  for (;;) {
    const r = await ui.cursorLoop(cx, cy, EFFECTS.selectCursor, "I");
    cx = r.x;
    cy = r.y;
    if (r.key === "0") break;
    if (r.key === "K") continue;
    const piece = game.pieceAt(cx, cy);
    if (r.key === "I") {
      if (piece) {
        await ui.pieceInfo(piece);
        ui.drawBoard();
        ui.message(player.name + "'S TURN", INK.YELLOW);
      }
      continue;
    }
    // S pressed
    if (!piece || ownerOf(piece) !== player.index || piece.moved) continue;
    if (isStructureImmobile(game, piece)) {
      // shadow wood can attack while immobile
      if (piece.type === PIECE.SHADOW_WOOD) {
        await shadowWoodAttack(ctx, player, cx, cy, piece);
      }
      continue;
    }
    playSound("select-piece");
    await movePiece(ctx, player, cx, cy, piece);
    ui.message(player.name + "'S TURN", INK.YELLOW);
    if (game.alive().length <= 1) return;
  }
}

function isStructureImmobile(game, piece) {
  if (piece.isWizard) return false;
  return game.stats(piece).mov <= 0 && !piece.rider;
}

async function shadowWoodAttack(ctx, player, x, y, piece) {
  const { game, ui } = ctx;
  const targets = engageableTargets(game, x, y, player.index);
  if (!targets.length) return;
  piece.moved = true;
  ui.message("ATTACK?", INK.WHITE);
  const r = await ui.cursorLoop(x, y, EFFECTS.selectCursor);
  if (r.key !== "S") return;
  const t = game.pieceAt(r.x, r.y);
  if (!t || ownerOf(t) === player.index) return;
  if (dist2x(x, y, r.x, r.y) > 3) return;
  if (!canAttack(game, piece, t)) return;
  await resolveAttack(ctx, x, y, r.x, r.y, false);
}

function engageableTargets(game, x, y, owner) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const p = game.pieceAt(x + dx, y + dy);
      if (p && ownerOf(p) !== owner) out.push({ x: x + dx, y: y + dy, piece: p });
    }
  return out;
}

// Move a single piece (human interactive).
export async function movePiece(ctx, player, x, y, piece) {
  const { game, ui } = ctx;
  piece.moved = true;

  // dismount option when the piece carries the player's wizard
  if (piece.rider && piece.rider.isWizard && piece.rider.player === player) {
    ui.message("DISMOUNT WIZARD? (Y OR N)", INK.CYAN);
    clearKeys();
    const k = await waitFor("YN");
    if (k === "Y") {
      const r = await ui.cursorLoop(x, y, EFFECTS.selectCursor);
      if (r.key === "S" && dist2x(x, y, r.x, r.y) <= 3) {
        const dest = game.cell(r.x, r.y);
        if (!dest.piece) {
          dest.piece = piece.rider;
          piece.rider = null;
          player.x = r.x;
          player.y = r.y;
          ui.drawCell(x, y);
          ui.drawCell(r.x, r.y);
          return;
        }
        if (dest.piece && canMount(player, dest.piece)) {
          dest.piece.rider = piece.rider;
          piece.rider = null;
          player.x = r.x;
          player.y = r.y;
          ui.drawCell(x, y);
          ui.drawCell(r.x, r.y);
          return;
        }
      }
      // fall through to moving the mount if dismount cancelled
    }
  }

  const stats = game.stats(piece);
  const flying = game.isFlying(piece);

  // engagement check at the start of the move
  const enemies = engageableNeighbours(game, x, y, piece);
  if (enemies.length && engagementRoll(game, piece)) {
    playEngaged();
    ui.message("ENGAGED TO ENEMY", INK.RED);
    await sleep(700);
    await meleeOnly(ctx, player, x, y, piece);
    await tryRanged(ctx, player, piece);
    return;
  }

  if (flying) {
    await flyMove(ctx, player, x, y, piece, stats);
  } else {
    await walkMove(ctx, player, x, y, piece, stats);
  }
  await tryRanged(ctx, player, piece);
}

// Melee-only mode for engaged pieces: pick an adjacent enemy or cancel.
async function meleeOnly(ctx, player, x, y, piece) {
  const { game, ui } = ctx;
  for (;;) {
    const r = await ui.cursorLoop(x, y, EFFECTS.selectCursor);
    if (r.key !== "S") return;
    if (dist2x(x, y, r.x, r.y) > 3) continue;
    const t = game.pieceAt(r.x, r.y);
    if (!t || ownerOf(t) === player.index) continue;
    if (!canAttack(game, piece, t)) {
      await ui.flashMessage("UNDEAD - CANNOT BE ATTACKED", INK.CYAN, 900);
      continue;
    }
    await resolveAttack(ctx, x, y, r.x, r.y, false);
    return;
  }
}

async function walkMove(ctx, player, x, y, piece, stats) {
  const { game, ui } = ctx;
  let steps = stats.mov;
  let px = x, py = y;
  while (steps > 0) {
    ui.message("MOVEMENT POINTS LEFT=" + steps, INK.GREEN);
    const r = await ui.cursorLoop(px, py, EFFECTS.selectCursor);
    if (r.key !== "S") break;
    const d = dist2x(px, py, r.x, r.y);
    if (d === 0 || d > 3) continue; // must step to adjacent tile
    const targetPiece = game.pieceAt(r.x, r.y);
    if (targetPiece) {
      if (ownerOf(targetPiece) !== player.index) {
        if (!canAttack(game, piece, targetPiece)) {
          await ui.flashMessage("UNDEAD - CANNOT BE ATTACKED", INK.CYAN, 900);
          continue;
        }
        await resolveAttack(ctx, px, py, r.x, r.y, false);
        break;
      }
      // own piece: maybe mount (wizard only)
      if (piece.isWizard && canMount(player, targetPiece)) {
        game.cell(px, py).piece = null;
        targetPiece.rider = piece;
        player.x = r.x;
        player.y = r.y;
        ui.drawCell(px, py);
        ui.drawCell(r.x, r.y);
        return;
      }
      continue;
    }
    // simple step
    playSound("step");
    game.cell(px, py).piece = null;
    game.cell(r.x, r.y).piece = piece;
    if (piece.isWizard) {
      player.x = r.x;
      player.y = r.y;
    } else if (piece.rider && piece.rider.isWizard) {
      piece.rider.player.x = r.x;
      piece.rider.player.y = r.y;
    }
    ui.drawCell(px, py);
    ui.drawCell(r.x, r.y);
    px = r.x;
    py = r.y;
    steps--;
    // engagement when stepping next to an enemy
    const enemies = engageableNeighbours(game, px, py, piece);
    if (enemies.length) {
      playEngaged();
      ui.message("ENGAGED TO ENEMY", INK.RED);
      await sleep(600);
      await meleeOnly(ctx, player, px, py, piece);
      return;
    }
  }
  ui.message("");
}

async function flyMove(ctx, player, x, y, piece, stats) {
  const { game, ui } = ctx;
  ui.message("MOVEMENT RANGE=" + stats.mov + " (FLYING)", INK.GREEN);
  for (;;) {
    const r = await ui.cursorLoop(x, y, EFFECTS.flyCursor);
    if (r.key !== "S") break;
    const d = dist2x(x, y, r.x, r.y);
    if (d === 0 || d > stats.mov * 2) continue;
    const targetPiece = game.pieceAt(r.x, r.y);
    if (targetPiece) {
      if (ownerOf(targetPiece) !== player.index) {
        if (!canAttack(game, piece, targetPiece)) {
          await ui.flashMessage("UNDEAD - CANNOT BE ATTACKED", INK.CYAN, 900);
          continue;
        }
        await resolveAttack(ctx, x, y, r.x, r.y, false);
        break;
      }
      if (piece.isWizard && canMount(player, targetPiece)) {
        game.cell(x, y).piece = null;
        targetPiece.rider = piece;
        player.x = r.x;
        player.y = r.y;
        ui.drawCell(x, y);
        ui.drawCell(r.x, r.y);
        return;
      }
      continue;
    }
    playSound("fly");
    game.cell(x, y).piece = null;
    game.cell(r.x, r.y).piece = piece;
    if (piece.isWizard) {
      player.x = r.x;
      player.y = r.y;
    } else if (piece.rider && piece.rider.isWizard) {
      piece.rider.player.x = r.x;
      piece.rider.player.y = r.y;
    }
    ui.drawCell(x, y);
    ui.drawCell(r.x, r.y);
    playSound("fly-end");
    // engagement on landing
    const enemies = engageableNeighbours(game, r.x, r.y, piece);
    if (enemies.length) {
      playEngaged();
      ui.message("ENGAGED TO ENEMY", INK.RED);
      await sleep(600);
      await meleeOnly(ctx, player, r.x, r.y, piece);
    }
    break;
  }
  ui.message("");
}

async function tryRanged(ctx, player, piece) {
  const { game, ui } = ctx;
  const at = game.find(piece);
  if (!at) return; // piece died or was replaced
  const stats = game.stats(piece);
  if (stats.rcm <= 0 || stats.rng <= 0) return;
  playSound("ranged-select");
  ui.message("RANGED ATTACK,RANGE=" + stats.rng, INK.CYAN);
  for (;;) {
    const r = await ui.cursorLoop(at.x, at.y, EFFECTS.rangedCursor);
    if (r.key !== "S") break;
    const d = dist2x(at.x, at.y, r.x, r.y);
    if (d === 0 || d > stats.rng * 2) {
      await ui.flashMessage("OUT OF RANGE", INK.MAGENTA, 600);
      continue;
    }
    if (!game.lineOfSight(at.x, at.y, r.x, r.y)) {
      await ui.flashMessage("NO LINE OF SIGHT", INK.MAGENTA, 600);
      continue;
    }
    const t = game.pieceAt(r.x, r.y);
    if (!t) continue;
    if (!canAttack(game, piece, t)) {
      await ui.flashMessage("UNDEAD - CANNOT BE ATTACKED", INK.CYAN, 900);
      continue;
    }
    const dragon = !piece.isWizard && piece.type >= 23 && piece.type <= 25;
    await ui.beam(at.x, at.y, r.x, r.y, dragon ? "dragon-beam" : "arrow-fly");
    if (dragon) await ui.dragonBreath(r.x, r.y);
    playSound("arrow-hit");
    await resolveAttack(ctx, at.x, at.y, r.x, r.y, true);
    break;
  }
  ui.message("");
}

export { clearMovedFlags };
