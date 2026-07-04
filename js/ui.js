// Board rendering, message line, cursors, animations and info screens.
import { attr, INK } from "./renderer.js";
import { DIRS, waitKey, clearKeys, sleep } from "./input.js";
import { playSound } from "./sound.js";
import { EFFECTS } from "./data/effects.js";
import { COLS, ROWS, creatureDef, isStructure } from "./state.js";

const WHITE = attr(INK.WHITE);
export { attr, INK };

// Ink colour for a casting chance 0..9 (spell book colour coding).
export function chanceInk(c) {
  if (c <= 1) return INK.MAGENTA;
  if (c <= 3) return INK.GREEN;
  if (c <= 5) return INK.CYAN;
  if (c <= 7) return INK.YELLOW;
  return INK.WHITE;
}

export function alignSymbol(a) {
  if (a > 0) return "^".repeat(Math.min(a, 4));
  if (a < 0) return "*".repeat(Math.min(-a, 4));
  return "-";
}

export class UI {
  constructor(scr, game) {
    this.scr = scr;
    this.game = game;
    this.tick = 0;
    this.boardVisible = false;
    this.cursorAt = null; // {x, y, sprite}
    setInterval(() => {
      this.tick++;
      if (this.boardVisible) this.animateBoard();
    }, 20); // 50 Hz, like the interrupt-driven sprite animation
  }

  cellOf(x, y) {
    return { cx: 1 + x * 2, cy: 1 + y * 2 };
  }

  // ------------------------------------------------------------ board
  drawFrame() {
    const s = this.scr;
    const B = EFFECTS.border;
    const a = attr(INK.BLUE, 0, 1);
    s.drawUdg(0, 0, B[4], a);
    s.drawUdg(31, 0, B[5], a);
    s.drawUdg(0, 21, B[6], a);
    s.drawUdg(31, 21, B[7], a);
    for (let cx = 1; cx <= 30; cx++) {
      s.drawUdg(cx, 0, B[2], a);
      s.drawUdg(cx, 21, B[3], a);
    }
    for (let cy = 1; cy <= 20; cy++) {
      s.drawUdg(0, cy, B[0], a);
      s.drawUdg(31, cy, B[1], a);
    }
  }

  drawBoard() {
    this.scr.cls();
    this.drawFrame();
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) this.drawCell(x, y);
    this.boardVisible = true;
  }

  pieceFrame(piece) {
    if (piece.isWizard) return null;
    const d = piece.def;
    const delay = Math.max(4, d.animDelay);
    return Math.floor(this.tick / delay) % 4;
  }

  drawCell(x, y) {
    const { cx, cy } = this.cellOf(x, y);
    const cell = this.game.cell(x, y);
    const s = this.scr;
    const piece = cell.piece;
    if (!piece) {
      if (cell.corpse) {
        const d = creatureDef(cell.corpse);
        if (d.corpse) {
          s.drawSprite(cx, cy, d.corpse, d.corpseAttr | 0x40);
          return;
        }
      }
      s.clearSprite(cx, cy);
      return;
    }
    if (piece.isWizard) {
      this.drawWizard(cx, cy, piece.player);
      return;
    }
    const d = piece.def;
    const f = this.pieceFrame(piece);
    let a = d.attrs[f] | 0x40;
    if (piece.undead) a = attr(INK.BLUE, 0, 1); // raised-dead tint
    s.drawSprite(cx, cy, d.frames[f], a);
  }

  drawWizard(cx, cy, player) {
    const s = this.scr;
    const a = attr(player.color, 0, 1);
    if (player.shadow && this.tick % 32 >= 16) {
      s.clearSprite(cx, cy);
      return;
    }
    let sprite = player.spriteData;
    const seq3 = [0, 1, 2, 1][Math.floor(this.tick / 12) % 4];
    if (player.sword) sprite = EFFECTS.magicSword[seq3];
    else if (player.knife) sprite = EFFECTS.magicKnife[seq3];
    else if (player.armour) sprite = EFFECTS.magicArmour[0];
    else if (player.shield) sprite = EFFECTS.magicShield[0];
    else if (player.bow) sprite = EFFECTS.magicBow[Math.floor(this.tick / 12) % 4];
    else if (player.wings) sprite = EFFECTS.magicWings[seq3];
    s.drawSprite(cx, cy, sprite, a);
  }

  animateBoard() {
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const p = this.game.pieceAt(x, y);
        if (p && (!p.isWizard || p.player.sword || p.player.knife ||
                  p.player.bow || p.player.wings || p.player.shadow)) {
          if (this.cursorAt && this.cursorAt.x === x && this.cursorAt.y === y) continue;
          this.drawCell(x, y);
        }
      }
  }

  // ------------------------------------------------------------ messages
  message(text, ink = INK.YELLOW) {
    const s = this.scr;
    s.clearRow(22, attr(ink));
    const cx = Math.max(0, Math.floor((32 - text.length) / 2));
    s.print(cx, 22, text.slice(0, 32), attr(ink));
  }

  async flashMessage(text, ink = INK.WHITE, ms = 1100) {
    this.message(text, ink);
    await sleep(ms);
    this.message("");
  }

  // ------------------------------------------------------------ cursor
  showCursor(x, y, sprite) {
    this.hideCursor();
    const { cx, cy } = this.cellOf(x, y);
    this.scr.xorSprite(cx, cy, sprite);
    this.cursorAt = { x, y, sprite };
  }

  hideCursor() {
    if (this.cursorAt) {
      const { x, y } = this.cursorAt;
      this.cursorAt = null;
      this.drawCell(x, y);
    }
  }

  // Interactive cursor. Returns {x, y, key} where key is S, K, 0 or extra.
  async cursorLoop(x, y, sprite, extraKeys = "") {
    clearKeys();
    this.showCursor(x, y, sprite);
    for (;;) {
      const k = await waitKey();
      if (DIRS[k]) {
        const [dx, dy] = DIRS[k];
        const nx = x + dx, ny = y + dy;
        if (this.game.inBounds(nx, ny)) {
          x = nx;
          y = ny;
          playSound("key-press");
          this.showCursor(x, y, sprite);
        }
      } else if (k === "S" || k === "K" || k === "0" || extraKeys.includes(k)) {
        this.hideCursor();
        return { x, y, key: k };
      }
    }
  }

  // ------------------------------------------------------------ effects
  async spriteAnim(x, y, frames, a, delay = 70, redraw = true) {
    const { cx, cy } = this.cellOf(x, y);
    for (const f of frames) {
      this.scr.drawSprite(cx, cy, f, a);
      await sleep(delay);
    }
    if (redraw) this.drawCell(x, y);
  }

  async twirl(x, y) {
    playSound("is-casting");
    await this.spriteAnim(x, y, EFFECTS.twirl, attr(INK.CYAN, 0, 1), 55);
  }

  async explosion(x, y) {
    playSound("destroy");
    await this.spriteAnim(x, y, EFFECTS.explosion, attr(INK.YELLOW, 0, 1), 60);
  }

  async woop(x, y) {
    playSound("die");
    await this.spriteAnim(x, y, EFFECTS.woop, attr(INK.WHITE, 0, 1), 55);
  }

  async attackFlash(x, y) {
    playSound("attack");
    await this.spriteAnim(x, y, EFFECTS.attack, attr(INK.WHITE, 0, 1), 60);
  }

  async dragonBreath(x, y) {
    playSound("dragon-fire");
    await this.spriteAnim(x, y, EFFECTS.dragonBreath, attr(INK.RED, 0, 1), 60);
  }

  async wizardDeath(x, y, player) {
    playSound("wiz-death-2");
    const { cx, cy } = this.cellOf(x, y);
    for (let i = 0; i < 10; i++) {
      this.scr.spriteAttr(cx, cy, attr(1 + (i % 7), 0, 1));
      await sleep(90);
    }
    for (const f of EFFECTS.explosion) {
      this.scr.drawSprite(cx, cy, f, attr(player.color, 0, 1));
      await sleep(80);
    }
    this.drawCell(x, y);
  }

  // Pixel beam between two tiles (Bresenham like $B626), then erase.
  async beam(x0, y0, x1, y1, soundId = "cast-beam") {
    const ax = 8 + x0 * 16 + 8, ay = 8 + y0 * 16 + 8;
    const bx = 8 + x1 * 16 + 8, by = 8 + y1 * 16 + 8;
    playSound(soundId === "cast-beam" ? "spread-1" : "bolt-hit");
    const pts = [];
    let dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
    const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
    let err = dx - dy, x = ax, y = ay;
    for (;;) {
      pts.push([x, y]);
      if (x === bx && y === by) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
    for (const [qx, qy] of pts) {
      this.scr.xorPixel(qx, qy);
      await sleep(4);
    }
    await sleep(60);
    for (const [qx, qy] of pts) this.scr.xorPixel(qx, qy);
    // restore any cells the beam crossed
    for (let ty = 0; ty < ROWS; ty++)
      for (let tx = 0; tx < COLS; tx++) this.drawCell(tx, ty);
  }

  // ------------------------------------------------------------ screens
  fullScreen() {
    this.boardVisible = false;
    this.hideCursor();
    this.scr.cls();
    this.scr.setBorder(0);
  }

  titleBar(text, ink = INK.CYAN) {
    const cx = Math.max(0, Math.floor((32 - text.length) / 2));
    this.scr.print(cx, 0, text, attr(ink));
  }

  // Piece info screen (examine board / examine creature).
  async pieceInfo(piece) {
    this.fullScreen();
    const s = this.scr;
    const g = this.game;
    if (piece.isWizard) {
      const p = piece.player;
      this.titleBar(p.name, INK.YELLOW);
      s.print(2, 4, "WIZARD", attr(INK.CYAN));
      const st = g.stats(piece);
      const rows = [
        ["COMBAT=", st.com], ["RANGED COMBAT=", st.rcm], ["RANGE=", st.rng],
        ["DEFENCE=", st.def], ["MOVEMENT ALLOWANCE=", st.mov === Infinity ? 9 : st.mov],
        ["MANOEUVRE RATING=", st.mnv === Infinity ? 9 : st.mnv],
        ["MAGIC RESISTANCE=", st.res],
      ];
      rows.forEach(([t, v], i) => s.print(2, 7 + i * 2, t + v, WHITE));
      const buffs = [];
      if (p.sword) buffs.push("MAGIC SWORD");
      if (p.knife) buffs.push("MAGIC KNIFE");
      if (p.armour) buffs.push("MAGIC ARMOUR");
      if (p.shield) buffs.push("MAGIC SHIELD");
      if (p.bow) buffs.push("MAGIC BOW");
      if (p.wings) buffs.push("MAGIC WINGS");
      if (p.shadow) buffs.push("SHADOW FORM");
      if (buffs.length) s.print(2, 21, buffs.join(","), attr(INK.GREEN));
    } else {
      const d = piece.def;
      this.titleBar(d.name, INK.YELLOW);
      const owner = this.game.players[piece.owner];
      if (owner && !isStructure(piece.type))
        s.print(2, 2, "(" + owner.name + ")", attr(INK.CYAN));
      const rows = [
        ["COMBAT=", d.com], ["RANGED COMBAT=", d.rcm], ["RANGE=", d.rng],
        ["DEFENCE=", d.def], ["MOVEMENT ALLOWANCE=", d.mov],
        ["MANOEUVRE RATING=", d.mnv], ["MAGIC RESISTANCE=", d.res],
      ];
      rows.forEach(([t, v], i) => s.print(2, 7 + i * 2, t + v, WHITE));
      const traits = [];
      if (this.game.isUndeadPiece(piece)) traits.push("UNDEAD");
      if (this.game.isFlying(piece)) traits.push("FLYING");
      if (piece.rider) traits.push("MOUNTED");
      if (traits.length) s.print(2, 21, traits.join(","), attr(INK.GREEN));
      s.print(2, 5, "CHAOS " + alignSymbol(d.align), attr(d.align > 0 ? INK.CYAN : d.align < 0 ? INK.MAGENTA : INK.WHITE));
    }
    s.print(4, 23 - 1, "PRESS ANY KEY", attr(INK.GREEN));
    clearKeys();
    await waitKey();
  }
}
