// Computer wizard AI: spell selection/casting and movement, following the
// original's heuristics (wizard targets get a large scoring bonus; pieces
// advance on the nearest/most valuable enemy).
import { rand10, dist2x, isStructure, PIECE } from "./state.js";
import { CATEGORY, castSpell } from "./spells.js";
import {
  resolveAttack, engageableNeighbours, engagementRoll, canAttack,
} from "./combat.js";
import { ownerOf, canMount } from "./movement.js";
import { INK } from "./renderer.js";
import { playSound } from "./sound.js";
import { sleep } from "./input.js";

const WIZARD_BONUS = 60; // from $CC56
const CREATURE_BONUS = 32;

function enemyTargets(game, playerIndex) {
  const out = [];
  for (const { x, y, piece } of game.pieces()) {
    const owner = ownerOf(piece);
    if (owner === playerIndex) continue;
    if (isStructure(piece.type) && !piece.rider) continue;
    out.push({ x, y, piece });
  }
  return out;
}

function nearestEnemyDist(game, playerIndex, x, y) {
  let best = Infinity;
  for (const t of enemyTargets(game, playerIndex))
    best = Math.min(best, dist2x(x, y, t.x, t.y));
  return best;
}

function scoreTargetTile(game, playerIndex, fromX, fromY, x, y) {
  const piece = game.pieceAt(x, y);
  let score = 0;
  if (piece) {
    const wizHere = piece.isWizard || (piece.rider && piece.rider.isWizard);
    score += wizHere ? WIZARD_BONUS : CREATURE_BONUS;
    if (!piece.isWizard) score += piece.def.com + piece.def.def;
  }
  score -= dist2x(fromX, fromY, x, y);
  return score;
}

export function makeAIDriver(ctx, player, spell) {
  const { game } = ctx;
  const cat = CATEGORY(spell.index);
  return {
    async chooseTile(valid) {
      const options = [];
      for (let y = 0; y < 10; y++)
        for (let x = 0; x < 15; x++) if (valid(x, y)) options.push({ x, y });
      if (!options.length) return null;
      const placement = ["summon", "shadowWood", "castle", "wall", "raiseDead"].includes(cat);
      const defensive = cat === "castle" || cat === "magicWood";
      let best = null, bestScore = -Infinity;
      for (const o of options) {
        let s;
        if (defensive) {
          // keep castles and woods close to our own wizard
          s = -dist2x(player.x, player.y, o.x, o.y) + Math.random();
        } else if (placement) {
          // place toward the nearest enemy
          s = -nearestEnemyDist(game, player.index, o.x, o.y) + Math.random();
        } else {
          s = scoreTargetTile(game, player.index, player.x, player.y, o.x, o.y) + Math.random();
        }
        if (s > bestScore) {
          bestScore = s;
          best = o;
        }
      }
      await sleep(250);
      return best;
    },
    async confirmIllusion() {
      const chance = game.adjustedChance(player, spell);
      return chance <= 3 && rand10() < 7;
    },
  };
}

// Pick and cast one spell (AI casts at most one per turn, first usable in
// sort order, per $96F3).
export async function aiCastPhase(ctx, player) {
  const { game, ui } = ctx;
  ui.drawBoard();
  ui.message(player.name + "'S TURN", INK.YELLOW);
  await sleep(500);
  for (let i = 0; i < player.hand.length; i++) {
    const entry = player.hand[i];
    const spell = entry.spell;
    const cat = CATEGORY(spell.index);
    if (cat === "disbelieve") continue; // AI keeps Disbelieve
    // skip hopeless casts sometimes
    const chance = game.adjustedChance(player, spell);
    if (chance <= 1 && rand10() < 6 && cat === "summon") continue;
    const driver = makeAIDriver(ctx, player, spell);
    // pre-check: is there any valid target? castSpell's chooseTile returns
    // null when nothing is valid, so just attempt the cast.
    const attempted = await castSpell(ctx, player, spell, driver);
    if (attempted) {
      player.hand.splice(i, 1);
      return;
    }
    ui.message("");
  }
}

// ------------------------------------------------------------ movement
export async function aiMovePhase(ctx, player) {
  const { game, ui } = ctx;
  ui.drawBoard();
  playSound("new-turn");
  ui.message(player.name + "'S TURN", INK.YELLOW);
  await sleep(500);

  const own = [];
  for (const { x, y, piece } of [...game.pieces()])
    if (ownerOf(piece) === player.index && !piece.moved) own.push({ x, y, piece });

  for (const entry of own) {
    if (player.dead) return;
    const at = game.find(entry.piece);
    if (!at) continue; // died meanwhile
    entry.piece.moved = true;
    if (entry.piece.isWizard || (entry.piece.rider && entry.piece.rider.isWizard)) {
      await aiMoveWizard(ctx, player, at.x, at.y, entry.piece);
    } else if (!isStructure(entry.piece.type) && !(entry.piece.type === PIECE.BLOB || entry.piece.type === PIECE.FIRE)) {
      await aiMoveCreature(ctx, player, at.x, at.y, entry.piece);
    } else if (entry.piece.type === PIECE.SHADOW_WOOD) {
      await aiShadowWood(ctx, player, at.x, at.y, entry.piece);
    }
    if (game.alive().length <= 1) return;
  }
  await sleep(400);
}

async function aiShadowWood(ctx, player, x, y, piece) {
  const { game } = ctx;
  for (const n of engageableNeighbours(game, x, y, piece)) {
    if (canAttack(game, piece, n.piece)) {
      await resolveAttack(ctx, x, y, n.x, n.y, false);
      return;
    }
  }
}

function bestEnemy(game, playerIndex, x, y) {
  let best = null, bestScore = -Infinity;
  for (const t of enemyTargets(game, playerIndex)) {
    const s = scoreTargetTile(game, playerIndex, x, y, t.x, t.y);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  return best;
}

async function aiMoveCreature(ctx, player, x, y, piece) {
  const { game, ui } = ctx;
  const stats = game.stats(piece);
  const flying = game.isFlying(piece);

  // engaged? attack an adjacent enemy if allowed
  const adj = engageableNeighbours(game, x, y, piece);
  if (adj.length && engagementRoll(game, piece)) {
    await aiAttackAdjacent(ctx, player, x, y, piece);
    await aiTryRanged(ctx, player, piece);
    return;
  }

  const target = bestEnemy(game, player.index, x, y);
  if (!target) return;

  if (flying) {
    // fly: attack directly if in range, else land next to target
    if (stats.com > 0 && dist2x(x, y, target.x, target.y) <= stats.mov * 2 &&
        canAttack(game, piece, target.piece)) {
      await resolveAttack(ctx, x, y, target.x, target.y, false);
    } else {
      const spot = bestLanding(game, x, y, target, stats.mov);
      if (spot) await aiStep(ctx, piece, x, y, spot.x, spot.y, true);
    }
    await aiTryRanged(ctx, player, piece);
    return;
  }

  // walk toward target
  let px = x, py = y;
  for (let s = 0; s < stats.mov; s++) {
    const t = game.find(piece);
    if (!t) return;
    px = t.x;
    py = t.y;
    // adjacent enemy? attack
    const near = engageableTargetsFor(game, player.index, px, py, piece);
    if (near.length && stats.com > 0) {
      near.sort((a, b) => scoreTargetTile(game, player.index, px, py, b.x, b.y) -
                          scoreTargetTile(game, player.index, px, py, a.x, a.y));
      await resolveAttack(ctx, px, py, near[0].x, near[0].y, false);
      break;
    }
    const step = bestStep(game, px, py, target.x, target.y);
    if (!step) break;
    await aiStep(ctx, piece, px, py, step.x, step.y, false);
  }
  await aiTryRanged(ctx, player, piece);
}

function engageableTargetsFor(game, playerIndex, x, y, attacker) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const p = game.pieceAt(x + dx, y + dy);
      if (p && ownerOf(p) !== playerIndex && canAttack(game, attacker, p) &&
          !(isStructure(p.type) && !p.rider))
        out.push({ x: x + dx, y: y + dy, piece: p });
    }
  return out;
}

async function aiAttackAdjacent(ctx, player, x, y, piece) {
  const { game } = ctx;
  const near = engageableTargetsFor(game, player.index, x, y, piece);
  if (!near.length || game.stats(piece).com <= 0) return;
  near.sort((a, b) => scoreTargetTile(game, player.index, x, y, b.x, b.y) -
                      scoreTargetTile(game, player.index, x, y, a.x, a.y));
  await resolveAttack(ctx, x, y, near[0].x, near[0].y, false);
}

function bestStep(game, x, y, tx, ty) {
  let best = null, bestD = dist2x(x, y, tx, ty);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!game.inBounds(nx, ny)) continue;
      const c = game.cell(nx, ny);
      if (c.piece) continue;
      const d = dist2x(nx, ny, tx, ty);
      if (d < bestD) {
        bestD = d;
        best = { x: nx, y: ny };
      }
    }
  return best;
}

function bestLanding(game, x, y, target, mov) {
  let best = null, bestD = Infinity;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = target.x + dx, ny = target.y + dy;
      if (!game.inBounds(nx, ny)) continue;
      if (game.cell(nx, ny).piece) continue;
      if (dist2x(x, y, nx, ny) > mov * 2) continue;
      const d = dist2x(x, y, nx, ny);
      if (d < bestD) {
        bestD = d;
        best = { x: nx, y: ny };
      }
    }
  if (best) return best;
  // otherwise fly as far toward the target as possible
  let fallback = null, fd = dist2x(x, y, target.x, target.y);
  for (let ny = 0; ny < 10; ny++)
    for (let nx = 0; nx < 15; nx++) {
      if (game.cell(nx, ny).piece) continue;
      if (dist2x(x, y, nx, ny) > mov * 2) continue;
      const d = dist2x(nx, ny, target.x, target.y);
      if (d < fd) {
        fd = d;
        fallback = { x: nx, y: ny };
      }
    }
  return fallback;
}

async function aiStep(ctx, piece, x, y, nx, ny, flying) {
  const { game, ui } = ctx;
  playSound(flying ? "fly" : "step");
  game.cell(x, y).piece = null;
  game.cell(nx, ny).piece = piece;
  if (piece.rider && piece.rider.isWizard) {
    piece.rider.player.x = nx;
    piece.rider.player.y = ny;
  }
  if (piece.isWizard) {
    piece.player.x = nx;
    piece.player.y = ny;
  }
  ui.drawCell(x, y);
  ui.drawCell(nx, ny);
  await sleep(flying ? 220 : 140);
}

async function aiTryRanged(ctx, player, piece) {
  const { game, ui } = ctx;
  const at = game.find(piece);
  if (!at) return;
  const stats = game.stats(piece);
  if (stats.rcm <= 0 || stats.rng <= 0) return;
  let best = null, bestScore = -Infinity;
  for (const t of enemyTargets(game, player.index)) {
    if (dist2x(at.x, at.y, t.x, t.y) > stats.rng * 2) continue;
    if (!game.lineOfSight(at.x, at.y, t.x, t.y)) continue;
    if (!canAttack(game, piece, t.piece)) continue;
    const s = scoreTargetTile(game, player.index, at.x, at.y, t.x, t.y);
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }
  if (!best) return;
  const dragon = !piece.isWizard && piece.type >= 23 && piece.type <= 25;
  await ui.beam(at.x, at.y, best.x, best.y, dragon ? "dragon-beam" : "arrow-fly");
  if (dragon) await ui.dragonBreath(best.x, best.y);
  playSound("arrow-hit");
  await resolveAttack(ctx, at.x, at.y, best.x, best.y, true);
}

async function aiMoveWizard(ctx, player, x, y, piece) {
  const { game, ui } = ctx;
  const stats = game.stats(piece);

  // mount an adjacent friendly mount if unmounted wizard
  if (piece.isWizard) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const n = game.pieceAt(x + dx, y + dy);
        if (n && !n.isWizard && ownerOf(n) === player.index && canMount(player, n) && !n.moved) {
          game.cell(x, y).piece = null;
          n.rider = piece;
          player.x = x + dx;
          player.y = y + dy;
          n.moved = true;
          ui.drawCell(x, y);
          ui.drawCell(x + dx, y + dy);
          await sleep(250);
          await aiTryRanged(ctx, player, piece);
          return;
        }
      }
  }

  // threatened? retreat from the nearest enemy; else attack weak neighbours
  const adj = engageableTargetsFor(game, player.index, x, y, piece);
  if (adj.length && stats.com > 0) {
    // attack if likely to win, otherwise flee
    adj.sort((a, b) => game.stats(a.piece).def - game.stats(b.piece).def);
    const weakest = adj[0];
    if (stats.com >= game.stats(weakest.piece).def) {
      await resolveAttack(ctx, x, y, weakest.x, weakest.y, false);
      await aiTryRanged(ctx, player, piece);
      return;
    }
  }
  const threat = bestEnemy(game, player.index, x, y);
  if (threat && dist2x(x, y, threat.x, threat.y) <= 6) {
    // move away
    let best = null, bestD = dist2x(x, y, threat.x, threat.y);
    const range = game.isFlying(piece) ? stats.mov : 1;
    for (let ny = 0; ny < 10; ny++)
      for (let nx = 0; nx < 15; nx++) {
        if (game.cell(nx, ny).piece) continue;
        if (dist2x(x, y, nx, ny) > range * 2) continue;
        const d = dist2x(nx, ny, threat.x, threat.y);
        if (d > bestD) {
          bestD = d;
          best = { x: nx, y: ny };
        }
      }
    if (best) await aiStep(ctx, piece, x, y, best.x, best.y, game.isFlying(piece));
  }
  await aiTryRanged(ctx, player, piece);
}
