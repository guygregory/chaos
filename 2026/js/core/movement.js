// Chaos 2026 - movement & combat phase: piece selection, walking/flying,
// engagement, mounting, melee and ranged attacks. Ported from
// web/js/movement.js; presentation replaced by bus events and human input
// routed through an injected driver.
//
// driver: {
//   selectPiece() -> {x,y} | null                pick a tile (null = end phase)
//   chooseTarget(opts) -> {x,y} | null           opts: {mode, x, y, range?, steps?}
//     mode: 'walk' | 'fly' | 'melee' | 'ranged' | 'dismount'
//   confirmDismount() -> bool
// }
import { dist2x, MOUNTS, PIECE } from "./state.js";
import {
  resolveAttack, engageableNeighbours, engagementRoll, canAttack,
} from "./combat.js";

export function ownerOf(piece) {
  return piece.isWizard ? piece.player.index : piece.owner;
}

export function clearMovedFlags(game) {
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
export async function humanMovePhase(ctx, player, driver) {
  const { game, bus } = ctx;
  await bus.emit("move-phase-start", { player });
  for (;;) {
    const sel = await driver.selectPiece();
    if (!sel) break;
    const piece = game.pieceAt(sel.x, sel.y);
    if (!piece || ownerOf(piece) !== player.index || piece.moved) continue;
    if (isStructureImmobile(game, piece)) {
      // shadow wood can attack while immobile
      if (piece.type === PIECE.SHADOW_WOOD) {
        await shadowWoodAttack(ctx, player, sel.x, sel.y, piece, driver);
      }
      continue;
    }
    await bus.emit("piece-selected", { x: sel.x, y: sel.y, piece });
    await movePiece(ctx, player, sel.x, sel.y, piece, driver);
    await bus.emit("message", { text: player.name + "'S TURN" });
    if (game.alive().length <= 1) return;
  }
}

function isStructureImmobile(game, piece) {
  if (piece.isWizard) return false;
  return game.stats(piece).mov <= 0 && !piece.rider;
}

async function shadowWoodAttack(ctx, player, x, y, piece, driver) {
  const { game, bus } = ctx;
  const targets = engageableTargets(game, x, y, player.index);
  if (!targets.length) return;
  piece.moved = true;
  await bus.emit("message", { text: "ATTACK?" });
  const r = await driver.chooseTarget({ mode: "melee", x, y });
  if (!r) return;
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
export async function movePiece(ctx, player, x, y, piece, driver) {
  const { game, bus } = ctx;
  piece.moved = true;

  // dismount option when the piece carries the player's wizard
  if (piece.rider && piece.rider.isWizard && piece.rider.player === player) {
    if (await driver.confirmDismount()) {
      const r = await driver.chooseTarget({ mode: "dismount", x, y });
      if (r && dist2x(x, y, r.x, r.y) <= 3) {
        const dest = game.cell(r.x, r.y);
        if (!dest.piece) {
          dest.piece = piece.rider;
          piece.rider = null;
          player.x = r.x;
          player.y = r.y;
          await bus.emit("piece-moved", {
            fromX: x, fromY: y, toX: r.x, toY: r.y,
            piece: dest.piece, flying: false, dismount: true,
          });
          return;
        }
        if (dest.piece && canMount(player, dest.piece)) {
          dest.piece.rider = piece.rider;
          piece.rider = null;
          player.x = r.x;
          player.y = r.y;
          await bus.emit("piece-moved", {
            fromX: x, fromY: y, toX: r.x, toY: r.y,
            piece: dest.piece.rider, flying: false, dismount: true, mounted: true,
          });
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
    await bus.emit("engaged", { x, y, piece });
    await meleeOnly(ctx, player, x, y, piece, driver);
    await tryRanged(ctx, player, piece, driver);
    return;
  }

  if (flying) {
    await flyMove(ctx, player, x, y, piece, stats, driver);
  } else {
    await walkMove(ctx, player, x, y, piece, stats, driver);
  }
  await tryRanged(ctx, player, piece, driver);
}

// Melee-only mode for engaged pieces: pick an adjacent enemy or cancel.
async function meleeOnly(ctx, player, x, y, piece, driver) {
  const { game, bus } = ctx;
  for (;;) {
    const r = await driver.chooseTarget({ mode: "melee", x, y });
    if (!r) return;
    if (dist2x(x, y, r.x, r.y) > 3) continue;
    const t = game.pieceAt(r.x, r.y);
    if (!t || ownerOf(t) === player.index) continue;
    if (!canAttack(game, piece, t)) {
      await bus.emit("flash-message", { text: "UNDEAD - CANNOT BE ATTACKED", kind: "info" });
      continue;
    }
    await resolveAttack(ctx, x, y, r.x, r.y, false);
    return;
  }
}

async function walkMove(ctx, player, x, y, piece, stats, driver) {
  const { game, bus } = ctx;
  let steps = stats.mov;
  let px = x, py = y;
  while (steps > 0) {
    await bus.emit("message", { text: "MOVEMENT POINTS LEFT=" + steps });
    const r = await driver.chooseTarget({ mode: "walk", x: px, y: py, steps });
    if (!r) break;
    const d = dist2x(px, py, r.x, r.y);
    if (d === 0 || d > 3) continue; // must step to adjacent tile
    const targetPiece = game.pieceAt(r.x, r.y);
    if (targetPiece) {
      if (ownerOf(targetPiece) !== player.index) {
        if (!canAttack(game, piece, targetPiece)) {
          await bus.emit("flash-message", { text: "UNDEAD - CANNOT BE ATTACKED", kind: "info" });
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
        await bus.emit("piece-moved", {
          fromX: px, fromY: py, toX: r.x, toY: r.y,
          piece, flying: false, mounted: true,
        });
        return;
      }
      continue;
    }
    // simple step
    game.cell(px, py).piece = null;
    game.cell(r.x, r.y).piece = piece;
    if (piece.isWizard) {
      player.x = r.x;
      player.y = r.y;
    } else if (piece.rider && piece.rider.isWizard) {
      piece.rider.player.x = r.x;
      piece.rider.player.y = r.y;
    }
    await bus.emit("piece-moved", {
      fromX: px, fromY: py, toX: r.x, toY: r.y, piece, flying: false,
    });
    px = r.x;
    py = r.y;
    steps--;
    // engagement when stepping next to an enemy
    const enemies = engageableNeighbours(game, px, py, piece);
    if (enemies.length) {
      await bus.emit("engaged", { x: px, y: py, piece });
      await meleeOnly(ctx, player, px, py, piece, driver);
      return;
    }
  }
  await bus.emit("message", { text: "" });
}

async function flyMove(ctx, player, x, y, piece, stats, driver) {
  const { game, bus } = ctx;
  await bus.emit("message", { text: "MOVEMENT RANGE=" + stats.mov + " (FLYING)" });
  for (;;) {
    const r = await driver.chooseTarget({ mode: "fly", x, y, range: stats.mov });
    if (!r) break;
    const d = dist2x(x, y, r.x, r.y);
    if (d === 0 || d > stats.mov * 2) continue;
    const targetPiece = game.pieceAt(r.x, r.y);
    if (targetPiece) {
      if (ownerOf(targetPiece) !== player.index) {
        if (!canAttack(game, piece, targetPiece)) {
          await bus.emit("flash-message", { text: "UNDEAD - CANNOT BE ATTACKED", kind: "info" });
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
        await bus.emit("piece-moved", {
          fromX: x, fromY: y, toX: r.x, toY: r.y,
          piece, flying: true, mounted: true,
        });
        return;
      }
      continue;
    }
    game.cell(x, y).piece = null;
    game.cell(r.x, r.y).piece = piece;
    if (piece.isWizard) {
      player.x = r.x;
      player.y = r.y;
    } else if (piece.rider && piece.rider.isWizard) {
      piece.rider.player.x = r.x;
      piece.rider.player.y = r.y;
    }
    await bus.emit("piece-moved", {
      fromX: x, fromY: y, toX: r.x, toY: r.y, piece, flying: true,
    });
    // engagement on landing
    const enemies = engageableNeighbours(game, r.x, r.y, piece);
    if (enemies.length) {
      await bus.emit("engaged", { x: r.x, y: r.y, piece });
      await meleeOnly(ctx, player, r.x, r.y, piece, driver);
    }
    break;
  }
  await bus.emit("message", { text: "" });
}

async function tryRanged(ctx, player, piece, driver) {
  const { game, bus } = ctx;
  const at = game.find(piece);
  if (!at) return; // piece died or was replaced
  const stats = game.stats(piece);
  if (stats.rcm <= 0 || stats.rng <= 0) return;
  await bus.emit("message", { text: "RANGED ATTACK,RANGE=" + stats.rng });
  for (;;) {
    const r = await driver.chooseTarget({ mode: "ranged", x: at.x, y: at.y, range: stats.rng });
    if (!r) break;
    const d = dist2x(at.x, at.y, r.x, r.y);
    if (d === 0 || d > stats.rng * 2) {
      await bus.emit("flash-message", { text: "OUT OF RANGE", kind: "warn" });
      continue;
    }
    if (!game.lineOfSight(at.x, at.y, r.x, r.y)) {
      await bus.emit("flash-message", { text: "NO LINE OF SIGHT", kind: "warn" });
      continue;
    }
    const t = game.pieceAt(r.x, r.y);
    if (!t) continue;
    if (!canAttack(game, piece, t)) {
      await bus.emit("flash-message", { text: "UNDEAD - CANNOT BE ATTACKED", kind: "info" });
      continue;
    }
    const dragon = !piece.isWizard && piece.type >= 23 && piece.type <= 25;
    await bus.emit("beam", {
      x0: at.x, y0: at.y, x1: r.x, y1: r.y, kind: dragon ? "dragon" : "arrow",
    });
    if (dragon) await bus.emit("dragon-breath", { x: r.x, y: r.y });
    await resolveAttack(ctx, at.x, at.y, r.x, r.y, true);
    break;
  }
  await bus.emit("message", { text: "" });
}
