// Chaos 2026 - turn flow orchestration (the per-turn loop from
// web/js/main.js, extracted so it can run headless or under the 3D shell).
//
// hooks: {
//   humanCastTurn(ctx, player)      spellbook UI + castSpell for humans
//   makeMoveDriver(ctx, player)     movement driver for humans
// }
// Games with only AI players never invoke the hooks.
import { spreadPhase, treePhase } from "./spells.js";
import { aiCastPhase, aiMovePhase } from "./ai.js";
import { humanMovePhase, clearMovedFlags } from "./movement.js";

export async function runGame(ctx, hooks = {}) {
  const { game, bus } = ctx;
  await bus.emit("game-start", { game });

  for (game.turn = 1; game.turn <= game.turnLimit; game.turn++) {
    await bus.emit("turn-start", { turn: game.turn, limit: game.turnLimit });

    // 1. spell selection + casting, per wizard
    for (const p of game.players) {
      if (p.dead) continue;
      if (p.computer) await aiCastPhase(ctx, p);
      else await hooks.humanCastTurn(ctx, p);
      if (game.alive().length <= 1) break;
    }
    if (game.alive().length <= 1) break;

    // 2. gooey blob / magic fire spread
    await bus.emit("phase-start", { name: "spread" });
    await spreadPhase(ctx);
    if (game.alive().length <= 1) break;

    // 3. magic woods grant spells; castles may expire
    await treePhase(ctx);

    // 4. movement, per wizard
    clearMovedFlags(game);
    for (const p of game.players) {
      if (p.dead) continue;
      if (p.computer) await aiMovePhase(ctx, p);
      else await humanMovePhase(ctx, p, hooks.makeMoveDriver(ctx, p));
      if (game.alive().length <= 1) break;
    }
    if (game.alive().length <= 1) break;
  }

  const alive = game.alive();
  const winner = alive.length === 1 ? alive[0] : null;
  await bus.emit("game-over", { winner });
  return winner;
}
