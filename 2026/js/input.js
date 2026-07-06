// Chaos 2026 - human input: pointer-driven drivers for spell targeting and
// the movement phase, plus hover inspection (stat cards).
import { dist2x } from "./core/state.js";
import { canAttack } from "./core/combat.js";
import { ownerOf, canMount } from "./core/movement.js";
import { dialog } from "./ui/menus.js";
import { playSfx } from "./audio/sfx.js";

export function createHumanInput({ canvas, picker, highlights, hud, game }) {
  let activePick = null; // { valid, resolve, cleanup }
  const ac = new AbortController();
  const listen = { signal: ac.signal };

  // ------------------------------------------------------------- hover
  canvas.addEventListener("pointermove", (e) => {
    const tile = picker.tileAt(e.clientX, e.clientY);
    highlights.hover(tile && activePick && !activePick.valid(tile.x, tile.y) ? null : tile);
    const piece = tile ? game.pieceAt(tile.x, tile.y) : null;
    hud.statCard(piece, game);
  }, listen);

  // ------------------------------------------------------------- clicks
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !activePick) return;
    const tile = picker.tileAt(e.clientX, e.clientY);
    if (!tile) return;
    if (activePick.valid(tile.x, tile.y)) {
      playSfx("ui-click");
      finishPick(tile);
    } else if (activePick.onInvalid) {
      activePick.onInvalid(tile.x, tile.y);
    }
  }, listen);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activePick) {
      playSfx("ui-back");
      finishPick(null);
    }
  }, listen);

  function finishPick(result) {
    const pick = activePick;
    activePick = null;
    highlights.clearValid();
    highlights.select(null);
    hud.actions(null);
    pick.resolve(result);
  }

  // Core primitive: wait for a click on a tile satisfying valid(x,y),
  // or a cancel action. Resolves {x,y} or null.
  function pickTile({ valid, cancelLabel = "CANCEL", kind = "valid", from = null, onInvalid = null }) {
    return new Promise((resolve) => {
      activePick = { valid, resolve, onInvalid };
      highlights.showValid(valid, kind);
      if (from) highlights.select(from);
      hud.actions(
        [{ label: cancelLabel, value: null, kind: "danger" }],
        () => {
          playSfx("ui-back");
          finishPick(null);
        }
      );
    });
  }

  return {
    pickTile,

    dispose() {
      ac.abort();
      if (activePick) finishPick(null);
    },

    // driver for castSpell()
    makeSpellDriver(player, spell) {
      return {
        chooseTile: (valid) => pickTile({
          valid,
          cancelLabel: "CANCEL SPELL",
          from: { x: player.x, y: player.y },
          onInvalid: (x, y) => {
            if (spell.range2x < 200 && dist2x(player.x, player.y, x, y) > spell.range2x)
              hud.flash("OUT OF RANGE", "warn", 600);
            else if (!game.lineOfSight(player.x, player.y, x, y))
              hud.flash("NO LINE OF SIGHT", "warn", 600);
          },
        }),
        confirmIllusion: () => dialog("CAST AS AN ILLUSION?", [
          { label: "REAL", value: false },
          { label: "ILLUSION", value: true, kind: "primary" },
        ]),
      };
    },

    // driver for humanMovePhase()
    makeMoveDriver(ctx, player) {
      const { game } = ctx;
      return {
        selectPiece: () => pickTile({
          valid: (x, y) => {
            const p = game.pieceAt(x, y);
            return p && ownerOf(p) === player.index && !p.moved &&
              !(game.stats(p).mov <= 0 && !p.rider && !p.isWizard && p.type !== 37);
          },
          cancelLabel: "END MOVEMENT",
          kind: "select",
        }),

        chooseTarget: ({ mode, x, y, range }) => {
          const mover = game.pieceAt(x, y);
          const predicates = {
            walk: (tx, ty) => {
              const d = dist2x(x, y, tx, ty);
              if (d === 0 || d > 3) return false;
              const t = game.pieceAt(tx, ty);
              if (!t) return true;
              if (ownerOf(t) !== player.index) return canAttack(game, mover, t);
              return mover.isWizard && canMount(player, t);
            },
            fly: (tx, ty) => {
              const d = dist2x(x, y, tx, ty);
              if (d === 0 || d > range * 2) return false;
              const t = game.pieceAt(tx, ty);
              if (!t) return true;
              if (ownerOf(t) !== player.index) return canAttack(game, mover, t);
              return mover.isWizard && canMount(player, t);
            },
            melee: (tx, ty) => {
              const d = dist2x(x, y, tx, ty);
              if (d === 0 || d > 3) return false;
              const t = game.pieceAt(tx, ty);
              return t && ownerOf(t) !== player.index && canAttack(game, mover, t);
            },
            ranged: (tx, ty) => {
              const d = dist2x(x, y, tx, ty);
              if (d === 0 || d > range * 2) return false;
              const t = game.pieceAt(tx, ty);
              return t && canAttack(game, mover, t) && game.lineOfSight(x, y, tx, ty);
            },
            dismount: (tx, ty) => {
              const d = dist2x(x, y, tx, ty);
              if (d === 0 || d > 3) return false;
              const t = game.pieceAt(tx, ty);
              return !t || canMount(player, t);
            },
          };
          const cancels = {
            walk: "STOP MOVING",
            fly: "STAY PUT",
            melee: "DON'T ATTACK",
            ranged: "SKIP RANGED ATTACK",
            dismount: "STAY MOUNTED",
          };
          return pickTile({
            valid: predicates[mode],
            cancelLabel: cancels[mode] ?? "CANCEL",
            kind: mode === "melee" || mode === "ranged" ? "danger" : "valid",
            from: { x, y },
          });
        },

        confirmDismount: () => dialog("DISMOUNT THE WIZARD?", [
          { label: "RIDE ON", value: false },
          { label: "DISMOUNT", value: true, kind: "primary" },
        ]),
      };
    },
  };
}
