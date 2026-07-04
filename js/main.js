// CHAOS - The Battle of Wizards (1985, Julian Gollop).
// Browser rewrite: main game flow.
import { createRenderer, attr, INK } from "./renderer.js";
import { waitKey, waitFor, clearKeys, setRawMode, sleep } from "./input.js";
import { playSound } from "./sound.js";
import { UI, chanceInk, alignSymbol } from "./ui.js";
import {
  Game, Player, generateWizardStats, dealSpells, creatureDef, dist2x,
} from "./state.js";
import { castSpell, CATEGORY, describeRange, spreadPhase, treePhase } from "./spells.js";
import { humanMovePhase } from "./movement.js";
import { aiCastPhase, aiMovePhase } from "./ai.js";
import { SCREEN } from "./data/screen.js";
import { EFFECTS } from "./data/effects.js";
import { WIZARDS } from "./data/wizards.js";

const scr = createRenderer();
const W = attr(INK.WHITE);

// ------------------------------------------------------------------ title
async function titleScreen() {
  scr.setBorder(0);
  scr.loadScreen(SCREEN);
  clearKeys();
  await waitKey();
}

// ------------------------------------------------------------------ setup
async function menuNumber(prompt, min, max) {
  scr.cls();
  scr.setBorder(0);
  scr.print(2, 6, prompt, attr(INK.CYAN));
  scr.print(2, 10, "(PRESS " + min + " TO " + max + ")", W);
  clearKeys();
  for (;;) {
    const k = await waitKey();
    const n = parseInt(k, 10);
    if (!isNaN(n) && n >= min && n <= max) {
      playSound("key-press");
      return n;
    }
  }
}

async function enterName(index) {
  scr.cls();
  scr.print(2, 4, "PLAYER " + (index + 1), attr(INK.YELLOW));
  scr.print(2, 8, "ENTER NAME (12 LETTERS MAX.)", attr(INK.CYAN));
  setRawMode(true);
  let name = "";
  const draw = () => {
    scr.clearRow(12);
    scr.print(2, 12, name + "_", W);
  };
  draw();
  for (;;) {
    const k = await waitKey();
    if (k === "Enter" && name.trim().length) break;
    if (k === "Backspace") {
      name = name.slice(0, -1);
      draw();
    } else if (k.length === 1 && name.length < 12 && /[A-Z0-9 ]/.test(k)) {
      playSound("key-press");
      name += k;
      draw();
    }
  }
  setRawMode(false);
  return name.trim();
}

async function chooseCharacter() {
  scr.cls();
  scr.print(2, 1, "WHICH CHARACTER?", attr(INK.CYAN));
  for (let i = 0; i < 8; i++) {
    const cx = 3 + (i % 4) * 7, cy = 5 + Math.floor(i / 4) * 6;
    scr.print(cx, cy - 2, String(i + 1), W);
    scr.drawSprite(cx, cy, WIZARDS[i].sprite, attr(INK.WHITE, 0, 1));
  }
  scr.print(2, 19, "(PRESS 1 TO 8)", W);
  clearKeys();
  for (;;) {
    const k = parseInt(await waitKey(), 10);
    if (k >= 1 && k <= 8) {
      playSound("key-press");
      return k - 1;
    }
  }
}

async function chooseColor(charIndex) {
  scr.cls();
  scr.print(2, 1, "WHICH COLOUR?", attr(INK.CYAN));
  const inks = [2, 3, 4, 5, 6, 7];
  for (let i = 0; i < inks.length; i++) {
    const cx = 3 + i * 4, cy = 8;
    scr.print(cx, 5, String(i + 1), W);
    scr.drawSprite(cx, cy, WIZARDS[charIndex].sprite, attr(inks[i], 0, 1));
  }
  scr.print(2, 14, "(PRESS 1 TO " + inks.length + ")", W);
  clearKeys();
  for (;;) {
    const k = parseInt(await waitKey(), 10);
    if (k >= 1 && k <= inks.length) {
      playSound("key-press");
      return inks[k - 1];
    }
  }
}

async function setupPlayers() {
  const count = await menuNumber("HOW MANY WIZARDS?", 2, 8);
  const players = [];
  for (let i = 0; i < count; i++) {
    const p = new Player(i);
    scr.cls();
    scr.print(2, 4, "PLAYER " + (i + 1), attr(INK.YELLOW));
    scr.print(2, 8, "COMPUTER CONTROLLED?", attr(INK.CYAN));
    scr.print(2, 12, "(PRESS Y OR N)", W);
    clearKeys();
    p.computer = (await waitFor("YN")) === "Y";
    playSound("key-press");
    if (p.computer) {
      p.level = await menuNumber("LEVEL OF THIS WIZARD?", 1, 8);
      p.name = WIZARDS[i].name + " (" + p.level + ")";
      p.charIndex = i;
      p.color = [2, 3, 4, 5, 6, 7, 2, 6][i];
    } else {
      p.name = await enterName(i);
      p.charIndex = await chooseCharacter();
      p.color = await chooseColor(p.charIndex);
    }
    generateWizardStats(p, p.level);
    dealSpells(p);
    players.push(p);
  }
  return players;
}

// ------------------------------------------------------------- spell book
function drawSpellBook(ctx, player, forSelect) {
  const { game } = ctx;
  scr.cls();
  scr.print(Math.max(0, (32 - player.name.length - 7) >> 1), 0, player.name + "'S TURN", attr(INK.YELLOW));
  const letters = "ABCDEFGHIJKLMNOPQRSTU";
  player.hand.slice(0, 21).forEach((entry, i) => {
    const col = i < 11 ? 0 : 1;
    const row = i % 11;
    const chance = game.adjustedChance(player, entry.spell);
    const ink = chanceInk(chance);
    const label = letters[i] + " " + entry.spell.name.slice(0, 12) +
      alignSymbol(entry.spell.align);
    scr.print(1 + col * 16, 2 + row * 2, label, attr(ink));
  });
  scr.print(1, 23 - 1, forSelect ? "PRESS LETTER TO SELECT,0=NONE" : "PRESS LETTER FOR INFO,0=EXIT", attr(INK.GREEN));
}

async function spellInfo(ctx, player, entry) {
  const { game } = ctx;
  const spell = entry.spell;
  scr.cls();
  const chance = game.adjustedChance(player, spell);
  scr.print(Math.max(0, (32 - spell.name.length) >> 1), 0, spell.name, attr(INK.YELLOW));
  scr.print(2, 4, "CASTING CHANCE=" + (chance + 1) * 10 + "%", attr(chanceInk(chance)));
  scr.print(2, 6, "RANGE=" + describeRange(spell), W);
  const al = spell.align;
  scr.print(2, 8, al === 0 ? "NEUTRAL" : (al > 0 ? "LAW " : "CHAOS ") + alignSymbol(al),
    attr(al > 0 ? INK.CYAN : al < 0 ? INK.MAGENTA : INK.WHITE));
  if (CATEGORY(spell.index) === "summon") {
    const d = creatureDef(spell.index);
    const rows = [
      ["COMBAT=", d.com], ["RANGED COMBAT=", d.rcm], ["RANGE=", d.rng],
      ["DEFENCE=", d.def], ["MOVEMENT ALLOWANCE=", d.mov],
      ["MANOEUVRE RATING=", d.mnv], ["MAGIC RESISTANCE=", d.res],
    ];
    rows.forEach(([t, v], i) => scr.print(2, 10 + i * 2, t + v, W));
  }
  scr.print(4, 23 - 1, "PRESS ANY KEY", attr(INK.GREEN));
  clearKeys();
  await waitKey();
}

async function examineSpells(ctx, player) {
  for (;;) {
    drawSpellBook(ctx, player, false);
    clearKeys();
    const k = await waitKey();
    if (k === "0" || k === "K") return;
    const i = "ABCDEFGHIJKLMNOPQRSTU".indexOf(k);
    if (i >= 0 && i < player.hand.length) {
      playSound("key-press");
      await spellInfo(ctx, player, player.hand[i]);
    }
  }
}

async function selectSpell(ctx, player) {
  for (;;) {
    drawSpellBook(ctx, player, true);
    clearKeys();
    const k = await waitKey();
    if (k === "0" || k === "K") return null;
    const i = "ABCDEFGHIJKLMNOPQRSTU".indexOf(k);
    if (i >= 0 && i < player.hand.length) {
      playSound("spell-select");
      return i;
    }
  }
}

async function examineBoard(ctx, player) {
  const { game, ui } = ctx;
  ui.drawBoard();
  ui.message("EXAMINE BOARD:S=INFO,0=EXIT", INK.CYAN);
  let x = player.x, y = player.y;
  for (;;) {
    const r = await ui.cursorLoop(x, y, EFFECTS.selectCursor);
    x = r.x;
    y = r.y;
    if (r.key === "0" || r.key === "K") return;
    if (r.key === "S") {
      const p = game.pieceAt(x, y);
      if (p) {
        await ui.pieceInfo(p);
        ui.drawBoard();
        ui.message("EXAMINE BOARD:S=INFO,0=EXIT", INK.CYAN);
      }
    }
  }
}

// -------------------------------------------------------------- cast phase
function makeHumanDriver(ctx, player, spell) {
  const { game, ui } = ctx;
  return {
    async chooseTile(valid) {
      let x = player.x, y = player.y;
      for (;;) {
        const r = await ui.cursorLoop(x, y, EFFECTS.castingCursor);
        x = r.x;
        y = r.y;
        if (r.key === "K" || r.key === "0") return null;
        if (r.key === "S") {
          if (valid(x, y)) return { x, y };
          if (spell.range2x < 200 && dist2x(player.x, player.y, x, y) > spell.range2x) {
            await ui.flashMessage("OUT OF RANGE", INK.MAGENTA, 700);
          } else if (!game.lineOfSight(player.x, player.y, x, y)) {
            await ui.flashMessage("NO LINE OF SIGHT", INK.MAGENTA, 700);
          }
          ui.message(player.name + " " + spell.name + " " + describeRange(spell), INK.YELLOW);
        }
      }
    },
    async confirmIllusion() {
      ui.message("ILLUSION? (PRESS Y OR N)", INK.CYAN);
      clearKeys();
      const k = await waitFor("YN");
      return k === "Y";
    },
  };
}

async function humanCastTurn(ctx, player) {
  const { game, ui } = ctx;
  let chosenIndex = null;
  for (;;) {
    ui.fullScreen();
    scr.print(Math.max(0, (32 - player.name.length) >> 1), 2, player.name, attr(player.color, 0, 1));
    const options = [
      "1.EXAMINE SPELLS",
      "2.SELECT SPELL",
      "3.EXAMINE BOARD",
      "4.CONTINUE WITH GAME",
    ];
    options.forEach((o, i) => scr.print(4, 8 + i * 3, o, W));
    if (chosenIndex !== null)
      scr.print(2, 21, "CHOSEN:" + player.hand[chosenIndex].spell.name, attr(INK.GREEN));
    clearKeys();
    const k = await waitFor("1234");
    playSound("key-press");
    if (k === "1") await examineSpells(ctx, player);
    else if (k === "2") chosenIndex = await selectSpell(ctx, player);
    else if (k === "3") await examineBoard(ctx, player);
    else break;
  }
  if (chosenIndex === null) return;
  const entry = player.hand[chosenIndex];
  const spell = entry.spell;
  ui.drawBoard();
  const driver = makeHumanDriver(ctx, player, spell);
  await castSpell(ctx, player, spell, driver);
  // spells are consumed when cast (Disbelieve never is)
  if (CATEGORY(spell.index) !== "disbelieve") {
    const idx = player.hand.indexOf(entry);
    if (idx >= 0) player.hand.splice(idx, 1);
  }
}

// ---------------------------------------------------------------- endgame
async function endScreen(ctx) {
  const { game, ui } = ctx;
  ui.fullScreen();
  const alive = game.alive();
  playSound("new-spell");
  if (alive.length === 1) {
    const winner = alive[0];
    for (let i = 0; i < 14; i++) {
      scr.cls(attr(1 + (i % 7), 0, 1));
      scr.print(6, 8, "THE CONTEST IS WON BY", attr(1 + (i % 7), 0, 1));
      scr.print(Math.max(0, (32 - winner.name.length) >> 1), 12, winner.name, attr(1 + ((i + 3) % 7), 0, 1));
      scr.setBorder((i % 7) + 1);
      await sleep(180);
    }
  } else {
    scr.print(5, 8, "THE CONTEST IS DRAWN", attr(INK.YELLOW));
    await sleep(1500);
  }
  scr.setBorder(0);
  scr.print(4, 20, "PRESS ANY KEY", attr(INK.GREEN));
  clearKeys();
  await waitKey();
}

// -------------------------------------------------------------- game loop
async function runGame() {
  const players = await setupPlayers();
  const game = new Game(players);
  const ui = new UI(scr, game);
  const ctx = { game, ui, scr };

  ui.drawBoard();
  await ui.flashMessage("LET BATTLE COMMENCE", INK.WHITE, 1500);

  for (game.turn = 1; game.turn <= game.turnLimit; game.turn++) {
    // 1. spell selection + casting, per wizard
    for (const p of game.players) {
      if (p.dead) continue;
      if (p.computer) await aiCastPhase(ctx, p);
      else await humanCastTurn(ctx, p);
      if (game.alive().length <= 1) break;
    }
    if (game.alive().length <= 1) break;

    // 2. gooey blob / magic fire spread
    ui.drawBoard();
    await spreadPhase(ctx);
    if (game.alive().length <= 1) break;

    // 3. magic woods grant spells; castles may expire
    await treePhase(ctx);

    // 4. movement, per wizard
    for (const { piece } of game.pieces()) piece.moved = false;
    for (const p of game.players) {
      if (p.dead) continue;
      if (p.computer) await aiMovePhase(ctx, p);
      else await humanMovePhase(ctx, p);
      if (game.alive().length <= 1) break;
    }
    if (game.alive().length <= 1) break;

    // shadow form wears nothing; world alignment persists
  }

  await endScreen(ctx);
}

async function main() {
  for (;;) {
    await titleScreen();
    await runGame();
  }
}

main();
