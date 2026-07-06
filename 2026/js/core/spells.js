// Chaos 2026 - spell definitions and casting. Ported from web/js/spells.js;
// all presentation replaced by bus events. All 65 spell records drive this
// table; behaviour is dispatched on the spell index (fixed table order at $7D60).
import {
  rand10, random, dist2x, isStructure, isTree, Piece, PIECE, COLS, ROWS,
} from "./state.js";
import { killPiece, wizardDies } from "./combat.js";
import { SPELL_RECORDS } from "../data/spells.js";

export const CATEGORY = (i) => {
  if (i === 1) return "disbelieve";
  if (i >= 2 && i <= 35) return "summon";
  if (i === 36) return "magicWood";
  if (i === 37) return "shadowWood";
  if (i === 38 || i === 39) return "castle";
  if (i === 40) return "wall";
  if (i >= 41 && i <= 44) return "bolt"; // magic bolt / lightning
  if (i >= 45 && i <= 48) return "justice"; // vengeance/decree/dark power/justice
  if (i >= 49 && i <= 54) return "buff";
  if (i >= 55 && i <= 58) return "alignment";
  if (i === 59) return "shadowForm";
  if (i === 60 || i === 61) return "subversion";
  if (i === 62 || i === 63) return "raiseDead";
  return "turmoil"; // 64, 65
};

// How many pieces a multi-placement spell puts down.
const PLACE_COUNT = { 36: 8, 37: 8, 38: 1, 39: 1, 40: 4 };
// Justice/Dark Power hit up to 3 targets; Vengeance/Decree hit 1.
const JUSTICE_TARGETS = { 45: 1, 46: 1, 47: 3, 48: 3 };

export function describeRange(spell) {
  if (spell.range2x >= 200) return "20";
  return String(spell.range2x / 2 | 0) + (spell.range2x % 2 ? ".5" : "");
}

// Structures with Sanctity cannot be targets of magical attacks.
const hasSanctity = (id) =>
  id === PIECE.MAGIC_WOOD || id === PIECE.MAGIC_CASTLE || id === PIECE.DARK_CITADEL;

function inCastRange(game, player, spell, x, y) {
  if (spell.range2x >= 200) return true;
  return dist2x(player.x, player.y, x, y) <= spell.range2x;
}

function losFrom(game, player, x, y) {
  return game.lineOfSight(player.x, player.y, x, y);
}

// ---------------------------------------------------------------- casting
// driver: {
//   chooseTile(valid(x,y)->bool) -> {x,y}|null    target selection
//   confirmIllusion() -> bool                     illusion prompt
// }
export async function castSpell(ctx, player, spell, driver) {
  const { game, bus } = ctx;
  const cat = CATEGORY(spell.index);
  const chance = game.adjustedChance(player, spell);

  await bus.emit("spell-cast-start", { player, spell, range: describeRange(spell) });

  const rollCast = () => rand10() <= chance;
  const succeedMsg = async (ok) => {
    if (ok) game.shiftBalance(spell.align);
    await bus.emit("spell-result", { player, spell, ok });
  };

  switch (cat) {
    case "disbelieve": {
      const t = await driver.chooseTile(
        (x, y) => {
          const p = game.pieceAt(x, y);
          return p && !p.isWizard && !isStructure(p.type);
        });
      if (!t) return false;
      await bus.emit("beam", {
        x0: player.x, y0: player.y, x1: t.x, y1: t.y, kind: "disbelieve",
      });
      const target = game.pieceAt(t.x, t.y);
      if (target && target.illusion) {
        await bus.emit("explosion", { x: t.x, y: t.y });
        await killPiece(ctx, t.x, t.y, { magical: true });
        await succeedMsg(true);
      } else {
        await succeedMsg(false);
      }
      return true; // disbelieve is never consumed... but always "cast"
    }

    case "summon": {
      const t = await driver.chooseTile(
        (x, y) => {
          const c = game.cell(x, y);
          return !c.piece && !c.corpse &&
            inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
        });
      if (!t) return false;
      const illusion = await driver.confirmIllusion();
      const ok = illusion || rollCast();
      if (ok) {
        await bus.emit("spell-twirl", { x: t.x, y: t.y });
        const piece = new Piece(spell.index, player.index);
        piece.illusion = illusion;
        game.cell(t.x, t.y).piece = piece;
        await bus.emit("piece-placed", { x: t.x, y: t.y, piece });
      }
      await succeedMsg(ok);
      return true;
    }

    case "magicWood": {
      // Auto-scatter up to 8 trees near the wizard (like the original).
      const ok = rollCast();
      if (ok) {
        let placed = 0;
        const spots = [];
        for (let y = 0; y < ROWS; y++)
          for (let x = 0; x < COLS; x++) {
            const c = game.cell(x, y);
            if (c.piece || c.corpse) continue;
            if (!inCastRange(game, player, spell, x, y)) continue;
            if (dist2x(player.x, player.y, x, y) < 2) continue;
            if (anyAdjacentTree(game, x, y)) continue;
            spots.push({ x, y, d: dist2x(player.x, player.y, x, y) });
          }
        spots.sort((a, b) => a.d - b.d || random() - 0.5);
        for (const s of spots) {
          if (placed >= 8) break;
          if (anyAdjacentTree(game, s.x, s.y)) continue;
          const piece = new Piece(PIECE.MAGIC_WOOD, player.index);
          piece.expires = true;
          game.cell(s.x, s.y).piece = piece;
          await bus.emit("spell-twirl", { x: s.x, y: s.y });
          await bus.emit("piece-placed", { x: s.x, y: s.y, piece });
          placed++;
        }
      }
      await succeedMsg(ok);
      return true;
    }

    case "shadowWood": {
      const ok = rollCast();
      if (ok) {
        for (let i = 0; i < PLACE_COUNT[37]; i++) {
          const t = await driver.chooseTile(
            (x, y) => {
              const c = game.cell(x, y);
              return !c.piece && !c.corpse &&
                inCastRange(game, player, spell, x, y) &&
                losFrom(game, player, x, y) && !anyAdjacentTree(game, x, y);
            });
          if (!t) break;
          const piece = new Piece(PIECE.SHADOW_WOOD, player.index);
          game.cell(t.x, t.y).piece = piece;
          await bus.emit("spell-twirl", { x: t.x, y: t.y });
          await bus.emit("piece-placed", { x: t.x, y: t.y, piece });
        }
      }
      await succeedMsg(ok);
      return true;
    }

    case "castle": {
      const t = await driver.chooseTile(
        (x, y) => {
          const c = game.cell(x, y);
          return !c.piece && !c.corpse &&
            inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
        });
      if (!t) return false;
      const ok = rollCast();
      if (ok) {
        await bus.emit("spell-twirl", { x: t.x, y: t.y });
        const type = spell.index === 38 ? PIECE.MAGIC_CASTLE : PIECE.DARK_CITADEL;
        const piece = new Piece(type, player.index);
        piece.expires = true;
        game.cell(t.x, t.y).piece = piece;
        await bus.emit("piece-placed", { x: t.x, y: t.y, piece });
      }
      await succeedMsg(ok);
      return true;
    }

    case "wall": {
      const ok = rollCast();
      if (ok) {
        for (let i = 0; i < PLACE_COUNT[40]; i++) {
          const t = await driver.chooseTile(
            (x, y) => {
              const c = game.cell(x, y);
              return !c.piece && !c.corpse &&
                inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
            });
          if (!t) break;
          const piece = new Piece(PIECE.WALL, player.index);
          game.cell(t.x, t.y).piece = piece;
          await bus.emit("spell-twirl", { x: t.x, y: t.y });
          await bus.emit("piece-placed", { x: t.x, y: t.y, piece });
        }
      }
      await succeedMsg(ok);
      return true;
    }

    case "bolt": {
      // Magic Bolt / Lightning: 100% cast, magic damage vs resistance.
      const t = await driver.chooseTile(
        (x, y) => {
          const p = game.pieceAt(x, y);
          return p && !hasSanctity(p.type) &&
            inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
        });
      if (!t) return false;
      const isLightning = spell.index >= 43;
      await bus.emit("beam", {
        x0: player.x, y0: player.y, x1: t.x, y1: t.y,
        kind: isLightning ? "lightning" : "bolt",
      });
      await bus.emit("explosion", { x: t.x, y: t.y });
      const target = game.pieceAt(t.x, t.y);
      let ok = false;
      if (target) {
        const res = game.stats(target).res + rand10();
        const power = (isLightning ? 6 : 3) + rand10();
        if (power > res) {
          await killPiece(ctx, t.x, t.y, { magical: true });
          ok = true;
        }
      }
      await succeedMsg(ok);
      return true;
    }

    case "justice": {
      // Vengeance/Decree (1 target), Dark Power/Justice (3 targets).
      // vs creature: magic-resistance kill. vs wizard: destroys their army.
      const ok = rollCast();
      if (!ok) {
        await succeedMsg(false);
        return true;
      }
      const n = JUSTICE_TARGETS[spell.index];
      for (let i = 0; i < n; i++) {
        const t = await driver.chooseTile(
          (x, y) => {
            const p = game.pieceAt(x, y);
            if (!p || isStructure(p.type)) return false;
            if (p.isWizard && p.player.index === player.index) return false;
            if (!p.isWizard && p.owner === player.index) return false;
            return inCastRange(game, player, spell, x, y);
          });
        if (!t) break;
        await bus.emit("justice-strike", { x: t.x, y: t.y });
        const target = game.pieceAt(t.x, t.y);
        if (!target) continue;
        const res = game.stats(target).res + rand10();
        const power = 4 + rand10();
        if (power > res) {
          if (target.isWizard) {
            game.destroyWizardPieces(target.player.index);
            await bus.emit("board-updated", {});
            await bus.emit("flash-message", {
              text: target.player.name + "'S ARMY IS DESTROYED", kind: "death",
            });
          } else {
            await killPiece(ctx, t.x, t.y, { magical: true });
          }
        } else {
          await bus.emit("flash-message", { text: "RESISTED", kind: "info" });
        }
      }
      await succeedMsg(true);
      return true;
    }

    case "buff": {
      const ok = rollCast();
      if (ok) {
        switch (spell.index) {
          case 49: player.shield = true; player.armour = false; break;
          case 50: player.armour = true; player.shield = false; break;
          case 51: player.sword = true; player.knife = false; break;
          case 52: player.knife = true; player.sword = false; break;
          case 53: player.bow = true; break;
          case 54: player.wings = true; break;
        }
        const at = game.find(player.wizard);
        await bus.emit("buff-applied", {
          player, spellIndex: spell.index, x: at?.x, y: at?.y,
        });
      }
      await succeedMsg(ok);
      return true;
    }

    case "alignment": {
      const ok = rollCast();
      await succeedMsg(ok); // effect IS the balance shift
      return true;
    }

    case "shadowForm": {
      const ok = rollCast();
      if (ok) {
        player.shadow = true;
        const at = game.find(player.wizard);
        await bus.emit("buff-applied", {
          player, spellIndex: spell.index, x: at?.x, y: at?.y,
        });
      }
      await succeedMsg(ok);
      return true;
    }

    case "subversion": {
      const t = await driver.chooseTile(
        (x, y) => {
          const p = game.pieceAt(x, y);
          return p && !p.isWizard && !isStructure(p.type) &&
            p.type !== PIECE.BLOB && p.type !== PIECE.FIRE &&
            !p.rider && p.owner !== player.index &&
            inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
        });
      if (!t) return false;
      await bus.emit("beam", {
        x0: player.x, y0: player.y, x1: t.x, y1: t.y, kind: "subversion",
      });
      const target = game.pieceAt(t.x, t.y);
      let ok = false;
      if (target && !target.illusion && rand10() > game.stats(target).res) {
        target.owner = player.index;
        await bus.emit("piece-subverted", { x: t.x, y: t.y, piece: target });
        ok = true;
      }
      await succeedMsg(ok);
      return true;
    }

    case "raiseDead": {
      const t = await driver.chooseTile(
        (x, y) => {
          const c = game.cell(x, y);
          return !c.piece && c.corpse &&
            inCastRange(game, player, spell, x, y) && losFrom(game, player, x, y);
        });
      if (!t) return false;
      const ok = rollCast();
      if (ok) {
        await bus.emit("spell-twirl", { x: t.x, y: t.y, kind: "raise-dead" });
        const cell = game.cell(t.x, t.y);
        const piece = new Piece(cell.corpse, player.index);
        piece.undead = true;
        cell.corpse = null;
        cell.piece = piece;
        await bus.emit("piece-placed", { x: t.x, y: t.y, piece });
      }
      await succeedMsg(ok);
      return true;
    }

    case "turmoil": {
      const ok = rollCast();
      if (ok) {
        await bus.emit("turmoil-start", {});
        const moves = [];
        for (const { x, y, piece } of [...game.pieces()]) moves.push({ x, y, piece });
        for (const m of moves) {
          const empties = [];
          for (let y = 0; y < ROWS; y++)
            for (let x = 0; x < COLS; x++)
              if (!game.cell(x, y).piece && !game.cell(x, y).corpse) empties.push({ x, y });
          if (!empties.length) break;
          const dst = empties[Math.floor(random() * empties.length)];
          game.cell(m.x, m.y).piece = null;
          game.cell(dst.x, dst.y).piece = m.piece;
          if (m.piece.isWizard) {
            m.piece.player.x = dst.x;
            m.piece.player.y = dst.y;
          } else if (m.piece.rider && m.piece.rider.isWizard) {
            m.piece.rider.player.x = dst.x;
            m.piece.rider.player.y = dst.y;
          }
          await bus.emit("piece-teleported", {
            fromX: m.x, fromY: m.y, toX: dst.x, toY: dst.y, piece: m.piece,
          });
        }
        await bus.emit("board-updated", {});
      }
      await succeedMsg(ok);
      return true;
    }
  }
  return false;
}

export function anyAdjacentTree(game, x, y) {
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const p = game.pieceAt(x + dx, y + dy);
      if (p && isTree(p.type)) return true;
    }
  return false;
}

// End-of-turn tree phase (TREPUT): wizards sheltering in a Magic Wood may be
// granted a new spell; the tree is consumed when it gives one.
export async function treePhase(ctx) {
  const { game, bus } = ctx;
  for (const { x, y, piece } of [...game.pieces()]) {
    if (piece.type !== PIECE.MAGIC_WOOD || !piece.rider || !piece.rider.isWizard) continue;
    if (rand10() < 3) {
      const player = piece.rider.player;
      const rec = SPELL_RECORDS[1 + Math.floor(random() * 64)];
      player.hand.push({ spell: rec, sort: rec.sort });
      player.hand.sort((a, b) => b.sort - a.sort || a.spell.index - b.spell.index);
      // the tree expires, wizard remains
      game.cell(x, y).piece = piece.rider;
      await bus.emit("spell-granted", { x, y, player, spell: rec });
      await bus.emit("flash-message", {
        text: player.name + " GETS A NEW SPELL", kind: "good",
      });
    }
  }
  // castles and citadels may expire
  for (const { x, y, piece } of [...game.pieces()]) {
    if ((piece.type === PIECE.MAGIC_CASTLE || piece.type === PIECE.DARK_CITADEL) &&
        piece.expires && rand10() < 2) {
      const rider = piece.rider;
      game.cell(x, y).piece = rider && rider.isWizard ? rider : null;
      await bus.emit("structure-expired", { x, y, piece });
    }
  }
}

// Blob / Magic Fire spread phase.
export async function spreadPhase(ctx) {
  const { game, bus } = ctx;
  const spreaders = [];
  for (const { x, y, piece } of [...game.pieces()])
    if (piece.type === PIECE.BLOB || piece.type === PIECE.FIRE)
      spreaders.push({ x, y, piece });
  for (const s of spreaders) {
    if (game.pieceAt(s.x, s.y) !== s.piece) continue;
    if (rand10() >= 4) continue; // spread chance per piece per turn
    const dx = Math.floor(random() * 3) - 1;
    const dy = Math.floor(random() * 3) - 1;
    if (!dx && !dy) continue;
    const nx = s.x + dx, ny = s.y + dy;
    if (!game.inBounds(nx, ny)) continue;
    const cell = game.cell(nx, ny);
    const target = cell.piece;
    if (target && (isStructure(target.type) || target.type === PIECE.BLOB ||
        target.type === PIECE.FIRE)) continue;
    const clone = new Piece(s.piece.type, s.piece.owner);
    if (s.piece.type === PIECE.BLOB) {
      if (target) {
        if (target.rider && target.rider.isWizard) {
          // spreading onto a mounted wizard kills the wizard outright
          await wizardDies(ctx, nx, ny, target.rider.player);
          continue;
        }
        clone.rider = target; // engulf (wizards included - restored on kill)
      }
      cell.piece = clone;
      cell.corpse = null;
    } else {
      // magic fire burns whatever it touches
      if (target) {
        if (target.isWizard) {
          await wizardDies(ctx, nx, ny, target.player);
          continue;
        }
        if (target.rider && target.rider.isWizard) {
          await wizardDies(ctx, nx, ny, target.rider.player);
          continue;
        }
      }
      cell.piece = clone;
      cell.corpse = null;
    }
    await bus.emit("spread", { x: nx, y: ny, piece: clone });
  }
}
