// CHAOS 2026 - The Battle of Wizards (after Julian Gollop, 1985).
// Main bootstrap: 3D shell + event-driven core game loop.
import * as THREE from "three";
import { Game } from "./core/state.js";
import { createBus } from "./core/events.js";
import { runGame } from "./core/flow.js";
import { castSpell, CATEGORY } from "./core/spells.js";
import { createScene, tileToWorld } from "./render/scene.js";
import { createCameraRig } from "./render/camera.js";
import { createPicker } from "./render/picking.js";
import { createHighlights } from "./render/highlights.js";
import { createAnimator } from "./render/animation.js";
import { createVfx } from "./render/vfx.js";
import { createHud } from "./ui/hud.js";
import { titleScreen, setupPlayers, endScreen } from "./ui/menus.js";
import { openSpellbook } from "./ui/spellbook.js";
import { createHumanInput } from "./input.js";
import { createPresenter } from "./presenter.js";
import { unlockAudio } from "./audio/sfx.js";

// ------------------------------------------------------------- 3D shell
const canvas = document.getElementById("scene");
const { renderer, scene, tiles } = createScene(canvas);
const rig = createCameraRig(canvas);
const animator = createAnimator();
const vfx = createVfx(scene, animator);
const highlights = createHighlights(scene);
const hud = createHud();

window.addEventListener("pointerdown", unlockAudio, { once: true });

// render loop
const clock = new THREE.Clock();
let idleSpin = true;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (idleSpin) rig.orbitIdle(dt);
  animator.update(dt);
  rig.update();
  highlights.pulse(clock.elapsedTime);
  renderer.render(scene, rig.camera);
  requestAnimationFrame(frame);
}
frame();

// ------------------------------------------------------------ game flow
async function playOnce() {
  idleSpin = true;
  await titleScreen();
  const players = await setupPlayers();
  idleSpin = false;

  const game = new Game(players);
  const bus = createBus();
  const ctx = { game, bus };

  const picker = createPicker(canvas, rig.camera, tiles);
  const input = createHumanInput({ canvas, picker, highlights, hud, game });
  const presenter = createPresenter({ game, bus, scene, animator, vfx, hud, rig });

  // debug/testing hook
  window.__chaos = {
    game, bus, presenter, rig,
    tileToScreen(x, y) {
      const v = tileToWorld(x, y, 0).project(rig.camera);
      return {
        sx: ((v.x + 1) / 2) * window.innerWidth,
        sy: ((1 - v.y) / 2) * window.innerHeight,
      };
    },
  };

  // speed presets while AI plays (1/2/3 keys)
  const setSpeed = (s) => {
    presenter.setSpeed(s);
    animator.setTimeScale(s);
  };
  const speedKeys = (e) => {
    if (e.key === "1") setSpeed(1);
    if (e.key === "2") setSpeed(2);
    if (e.key === "3") setSpeed(4);
  };
  window.addEventListener("keydown", speedKeys);

  await hud.flash("LET BATTLE COMMENCE", "good", 1500);

  const hooks = {
    async humanCastTurn(ctx, player) {
      hud.banner(player.name + " - CASTING", player.color);
      rig.focusTile(player.x, player.y, { dist: 12 });
      const entry = await openSpellbook(game, player);
      if (!entry) return;
      const driver = input.makeSpellDriver(player, entry.spell);
      await castSpell(ctx, player, entry.spell, driver);
      // spells are consumed once committed (Disbelieve never is)
      if (CATEGORY(entry.spell.index) !== "disbelieve") {
        const idx = player.hand.indexOf(entry);
        if (idx >= 0) player.hand.splice(idx, 1);
      }
      hud.message("");
    },
    makeMoveDriver: (ctx, player) => input.makeMoveDriver(ctx, player),
  };

  const winner = await runGame(ctx, hooks);

  window.removeEventListener("keydown", speedKeys);
  setSpeed(1);
  input.dispose();
  hud.hideGameHud();
  await endScreen(winner);

  // clear the arena for the next game
  const pieceRoot = scene.getObjectByName("pieces");
  if (pieceRoot) scene.remove(pieceRoot);
  highlights.clearAll();
}

async function main() {
  for (;;) await playOnce();
}
main();
