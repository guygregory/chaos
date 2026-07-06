// Chaos 2026 - presenter: subscribes to core game events and drives the 3D
// scene, VFX, HUD and audio. The core awaits these handlers, so animation
// timing paces the game.
import * as THREE from "three";
import { COLS, ROWS } from "./core/state.js";
import { tileToWorld } from "./render/scene.js";
import { buildPiece, buildCorpse, PLAYER_COLORS } from "./render/models/factory.js";
import { playSfx } from "./audio/sfx.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createPresenter({ game, bus, scene, animator, vfx, hud, rig }) {
  const pieceRoot = new THREE.Group();
  pieceRoot.name = "pieces";
  scene.add(pieceRoot);

  const views = new Map();   // Piece -> outer group
  const corpses = new Map(); // "x,y" -> corpse group

  let speed = 1; // 1 = normal, larger = faster AI turns
  const pace = (ms) => sleep(ms / speed);

  // ------------------------------------------------------------- pieces
  function ownerColorIndex(piece) {
    const p = piece.isWizard ? piece.player : game.players[piece.owner];
    return p ? p.color : 7;
  }

  function makeView(piece, x, y) {
    const outer = new THREE.Group();
    const model = buildPiece(piece, ownerColorIndex(piece));
    outer.add(model);
    outer.userData.inner = model;
    outer.userData.anim = model.userData.anim;
    outer.position.copy(tileToWorld(x, y, 0));
    // face the board centre
    outer.rotation.y = Math.atan2(-outer.position.x, -outer.position.z);
    riderBadge(outer, piece);
    pieceRoot.add(outer);
    views.set(piece, outer);
    animator.addIdle(outer);
    return outer;
  }

  function dropView(piece) {
    const view = views.get(piece);
    if (view) {
      animator.removeIdle(view);
      pieceRoot.remove(view);
      views.delete(piece);
    }
  }

  // floating orb above a mount that carries a wizard
  function riderBadge(view, piece) {
    if (!view || !piece) return;
    const old = view.getObjectByName("riderBadge");
    if (old) view.remove(old);
    if (piece.rider?.isWizard) {
      const c = PLAYER_COLORS[piece.rider.player.color ?? 7];
      const badge = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.06, 1),
        new THREE.MeshBasicMaterial({ color: c })
      );
      badge.name = "riderBadge";
      badge.position.y = 1.15;
      view.add(badge);
    }
  }

  // Rebuild a piece's model in place (buffs changed, subverted, undead...).
  function rebuild(piece) {
    const view = views.get(piece);
    if (!view) return;
    const at = game.find(piece);
    dropView(piece);
    if (at) makeView(piece, at.x, at.y);
  }

  function syncCorpse(x, y) {
    const key = `${x},${y}`;
    const cell = game.cell(x, y);
    const existing = corpses.get(key);
    if (cell.corpse && !existing) {
      const c = buildCorpse();
      c.position.copy(tileToWorld(x, y, 0));
      pieceRoot.add(c);
      corpses.set(key, c);
    } else if (!cell.corpse && existing) {
      pieceRoot.remove(existing);
      corpses.delete(key);
    }
  }

  // Full re-sync of every view against the board (used after mass changes).
  function syncBoard() {
    const seen = new Set();
    for (const { x, y, piece } of game.pieces()) {
      seen.add(piece);
      let view = views.get(piece);
      if (!view) view = makeView(piece, x, y);
      else {
        view.position.copy(tileToWorld(x, y, 0));
        riderBadge(view, piece);
      }
    }
    for (const piece of [...views.keys()])
      if (!seen.has(piece)) dropView(piece);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) syncCorpse(x, y);
  }

  // ------------------------------------------------------------- events
  bus.on("game-start", () => {
    syncBoard();
    hud.showGameHud();
    hud.balance(game.balance);
    rig.focusBoard();
  });

  bus.on("turn-start", ({ turn, limit }) => {
    hud.turn(turn, limit);
    hud.balance(game.balance);
  });

  bus.on("cast-phase-start", async ({ player }) => {
    hud.banner(player.name + " - CASTING", player.color);
    playSfx("turn-start");
    if (player.computer) {
      rig.focusTile(player.x, player.y, { dist: 11 });
      await pace(500);
    }
  });

  bus.on("move-phase-start", async ({ player }) => {
    hud.banner(player.name + " - MOVEMENT", player.color);
    playSfx("turn-start");
    if (player.computer) {
      rig.focusTile(player.x, player.y, { dist: 12 });
      await pace(400);
    } else {
      rig.focusBoard();
    }
  });

  bus.on("phase-start", async ({ name }) => {
    if (name === "spread") hud.banner("THE CHAOS SPREADS...");
  });

  bus.on("message", ({ text }) => hud.message(text));
  bus.on("flash-message", ({ text, kind }) =>
    hud.flash(text, kind ?? "info", kind === "death" ? 1600 : 1000 / Math.sqrt(speed)));

  bus.on("spell-cast-start", async ({ player, spell, range }) => {
    hud.message(`${player.name} CASTS ${spell.name}  (RANGE ${range})`);
    playSfx("cast-start");
    if (player.computer) await pace(450);
  });

  bus.on("spell-result", async ({ ok }) => {
    hud.balance(game.balance);
    playSfx(ok ? "spell-success" : "spell-fail");
    await hud.flash(ok ? "SPELL SUCCEEDS" : "IT FAILED", ok ? "good" : "warn", 850 / Math.sqrt(speed));
  });

  bus.on("spell-twirl", async ({ x, y, kind }) => {
    rig.focusTile(x, y);
    playSfx(kind === "raise-dead" ? "raise-dead" : "twirl");
    await vfx.twirl(x, y, kind);
  });

  bus.on("piece-placed", async ({ x, y, piece }) => {
    const view = makeView(piece, x, y);
    await animator.appear(view);
    syncCorpse(x, y);
  });

  bus.on("piece-moved", async ({ fromX, fromY, toX, toY, piece, flying, mounted, dismount }) => {
    playSfx(mounted ? "mount" : flying ? "fly" : "step");
    let view = views.get(piece);
    if (mounted && !dismount) {
      // wizard vanished into the mount: animate then drop the wizard view
      if (view) {
        await animator.move(view, tileToWorld(fromX, fromY, 0), tileToWorld(toX, toY, 0), { flying });
        dropView(piece);
      }
      const mount = game.pieceAt(toX, toY);
      if (mount) riderBadge(views.get(mount) ?? makeView(mount, toX, toY), mount);
      return;
    }
    if (!view) view = makeView(piece, fromX, fromY);
    if (dismount) {
      const mount = game.pieceAt(fromX, fromY);
      if (mount && views.get(mount)) riderBadge(views.get(mount), mount);
      view = views.get(piece) ?? makeView(piece, fromX, fromY);
    }
    await animator.move(view, tileToWorld(fromX, fromY, 0), tileToWorld(toX, toY, 0), { flying });
    if (dismount && mounted) {
      // dismounted straight onto another mount: vanish into it
      dropView(piece);
      const newMount = game.pieceAt(toX, toY);
      riderBadge(views.get(newMount), newMount);
    }
  });

  bus.on("piece-teleported", async ({ toX, toY, piece }) => {
    const view = views.get(piece);
    playSfx("teleport");
    if (view) {
      view.position.copy(tileToWorld(toX, toY, 0));
      await animator.appear(view, { duration: 0.18 });
    }
    riderBadge(views.get(piece), piece);
  });

  bus.on("attack", async ({ fromX, fromY, x, y }) => {
    const attacker = game.pieceAt(fromX, fromY);
    rig.focusTile(x, y);
    playSfx("attack");
    const view = attacker && views.get(attacker);
    if (view) await animator.lunge(view, tileToWorld(x, y, 0));
  });

  bus.on("attack-repelled", async ({ x, y }) => {
    const target = game.pieceAt(x, y);
    playSfx("attack-repelled");
    const view = target && views.get(target);
    if (view) await animator.shake(view);
  });

  bus.on("piece-died", async ({ x, y, piece, silent }) => {
    const view = views.get(piece);
    if (!silent) playSfx("die");
    if (view) {
      await animator.die(view);
      dropView(piece);
    }
    // a freed rider / engulfed piece may now occupy the square
    const now = game.pieceAt(x, y);
    if (now && !views.get(now)) makeView(now, x, y);
    if (now) riderBadge(views.get(now), now);
    syncCorpse(x, y);
  });

  bus.on("wizard-death", async ({ x, y, player }) => {
    rig.focusTile(x, y, { dist: 9 });
    playSfx("wizard-death");
    const view = views.get(player.wizard);
    const burst = vfx.wizardDeathBurst(x, y, PLAYER_COLORS[player.color ?? 7]);
    if (view) await animator.die(view, { duration: 1.0 });
    await burst;
    dropView(player.wizard);
  });

  bus.on("board-updated", () => syncBoard());

  bus.on("beam", async ({ x0, y0, x1, y1, kind }) => {
    rig.focusTile(x1, y1);
    playSfx(kind === "lightning" ? "beam-lightning"
      : kind === "dragon" ? "beam-dragon"
      : kind === "arrow" ? "beam-arrow" : "beam");
    await vfx.beam(x0, y0, x1, y1, kind);
  });

  bus.on("explosion", async ({ x, y }) => {
    playSfx("explosion");
    await vfx.explosion(x, y);
  });

  bus.on("justice-strike", async ({ x, y }) => {
    rig.focusTile(x, y);
    playSfx("justice");
    await vfx.justiceStrike(x, y);
  });

  bus.on("dragon-breath", async ({ x, y }) => {
    await vfx.dragonBreath(x, y);
  });

  bus.on("spread", async ({ x, y, piece }) => {
    playSfx("spread");
    syncBoard(); // engulfed pieces vanish into the blob
    const view = views.get(piece);
    if (view) await animator.appear(view, { duration: 0.3 });
    await vfx.spreadPop(x, y, piece.type === 35);
  });

  bus.on("structure-expired", async ({ x, y }) => {
    playSfx("expire");
    await vfx.expirePuff(x, y);
    syncBoard();
  });

  bus.on("spell-granted", async ({ x, y }) => {
    playSfx("new-spell");
    await vfx.twirl(x, y);
    syncBoard();
  });

  bus.on("buff-applied", async ({ player, x, y }) => {
    playSfx("buff");
    if (x !== undefined && x !== null) {
      rig.focusTile(x, y);
      await vfx.twirl(x, y);
    }
    rebuild(player.wizard);
  });

  bus.on("piece-subverted", async ({ piece }) => {
    playSfx("subvert");
    rebuild(piece);
  });

  bus.on("engaged", async ({ x, y }) => {
    playSfx("engaged");
    await hud.flash("ENGAGED TO ENEMY", "warn", 700 / Math.sqrt(speed));
    rig.focusTile(x, y);
  });

  bus.on("turmoil-start", () => playSfx("turmoil"));

  bus.on("ai-think", () => pace(140));

  bus.on("game-over", async ({ winner }) => {
    hud.banner(null);
    playSfx(winner ? "victory" : "draw");
    rig.focusBoard();
  });

  return {
    syncBoard,
    views,
    setSpeed(s) { speed = s; },
    getSpeed: () => speed,
  };
}
