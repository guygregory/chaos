// Chaos 2026 - headless core smoke test.
// Runs all-AI games to completion with no presentation layer attached,
// validating the ported game logic end to end.
//
// Usage: node 2026/tools/headless-test.mjs [seed] [games]
import {
  Game, Player, generateWizardStats, dealSpells, setSeed, random,
} from "../js/core/state.js";
import { createBus } from "../js/core/events.js";
import { runGame } from "../js/core/flow.js";
import { WIZARDS } from "../js/data/wizards.js";

const baseSeed = Number(process.argv[2] ?? 20260706);
const games = Number(process.argv[3] ?? 25);

let failures = 0;
const eventCounts = new Map();

for (let g = 0; g < games; g++) {
  setSeed(baseSeed + g * 7919);
  const count = 2 + Math.floor(random() * 7); // 2-8 wizards
  const players = [];
  for (let i = 0; i < count; i++) {
    const p = new Player(i);
    p.computer = true;
    p.level = 1 + Math.floor(random() * 8);
    p.name = WIZARDS[i].name + " (" + p.level + ")";
    p.charIndex = i;
    p.color = i;
    generateWizardStats(p, p.level);
    dealSpells(p);
    players.push(p);
  }

  const game = new Game(players);
  const bus = createBus();
  bus.on("*", (_payload, type) => {
    eventCounts.set(type, (eventCounts.get(type) ?? 0) + 1);
  });

  try {
    const winner = await runGame({ game, bus });
    // sanity checks
    const alive = game.alive();
    if (winner && alive.length !== 1) throw new Error("winner but multiple alive");
    for (const { x, y, piece } of game.pieces()) {
      if (piece.isWizard && piece.player.dead) throw new Error("dead wizard on board");
      if (piece.isWizard && (piece.player.x !== x || piece.player.y !== y))
        throw new Error(`wizard pos desync: player=(${piece.player.x},${piece.player.y}) board=(${x},${y})`);
    }
    console.log(
      `game ${String(g).padStart(2)}: ${count} wizards, ` +
      `ended turn ${game.turn > game.turnLimit ? game.turnLimit : game.turn}/${game.turnLimit}, ` +
      `winner=${winner ? winner.name : "DRAW"}, balance=${game.balance}`
    );
  } catch (err) {
    failures++;
    console.error(`game ${g}: FAILED - ${err.stack}`);
  }
}

console.log("\nEvent totals across all games:");
for (const [type, n] of [...eventCounts.entries()].sort((a, b) => b[1] - a[1]))
  console.log(`  ${type.padEnd(20)} ${n}`);

if (failures) {
  console.error(`\n${failures}/${games} games FAILED`);
  process.exit(1);
}
console.log(`\nAll ${games} games completed OK`);
