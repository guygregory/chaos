// ZX Spectrum display model + canvas renderer.
// 256x192 bitmap with 32x24 attribute cells, plus a border, exactly as the
// original hardware presents it. All drawing goes through this module.
import { FONT } from "./data/font.js";

// Spectrum palette (normal, bright)
const PALETTE = [
  ["#000000", "#000000"],
  ["#0000C8", "#0000FF"],
  ["#C80000", "#FF0000"],
  ["#C800C8", "#FF00FF"],
  ["#00C800", "#00FF00"],
  ["#00C8C8", "#00FFFF"],
  ["#C8C800", "#FFFF00"],
  ["#C8C8C8", "#FFFFFF"],
];
const RGB = PALETTE.map((pair) =>
  pair.map((hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ])
);

export const INK = {
  BLACK: 0, BLUE: 1, RED: 2, MAGENTA: 3, GREEN: 4, CYAN: 5, YELLOW: 6, WHITE: 7,
};
export const attr = (ink, paper = 0, bright = 1) =>
  (ink & 7) | ((paper & 7) << 3) | (bright ? 0x40 : 0);

const W = 256, H = 192, BW = 32, BH = 24; // border margins

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.bitmap = new Uint8Array(W * H); // 0/1 per pixel
    this.attrs = new Uint8Array(32 * 24).fill(attr(INK.WHITE));
    this.border = 0;
    this.image = this.ctx.createImageData(W + BW * 2, H + BH * 2);
    this.dirty = true;
  }

  cls(a = attr(INK.WHITE)) {
    this.bitmap.fill(0);
    this.attrs.fill(a);
    this.dirty = true;
  }

  setBorder(c) {
    this.border = c;
    this.dirty = true;
  }

  setAttr(cx, cy, a) {
    if (cx >= 0 && cx < 32 && cy >= 0 && cy < 24) {
      this.attrs[cy * 32 + cx] = a;
      this.dirty = true;
    }
  }

  getAttr(cx, cy) {
    return this.attrs[cy * 32 + cx];
  }

  // Draw one 8x8 UDG at cell (cx, cy). attr undefined = keep existing.
  drawUdg(cx, cy, bytes, a, offset = 0) {
    if (cx < 0 || cx >= 32 || cy < 0 || cy >= 24) return;
    const px = cx * 8, py = cy * 8;
    for (let r = 0; r < 8; r++) {
      const b = bytes[offset + r];
      const row = (py + r) * W + px;
      for (let c = 0; c < 8; c++) {
        this.bitmap[row + c] = (b >> (7 - c)) & 1;
      }
    }
    if (a !== undefined) this.attrs[cy * 32 + cx] = a;
    this.dirty = true;
  }

  // XOR one 8x8 UDG (used for cursors, like the original's OVER 1).
  xorUdg(cx, cy, bytes, offset = 0) {
    if (cx < 0 || cx >= 32 || cy < 0 || cy >= 24) return;
    const px = cx * 8, py = cy * 8;
    for (let r = 0; r < 8; r++) {
      const b = bytes[offset + r];
      const row = (py + r) * W + px;
      for (let c = 0; c < 8; c++) {
        this.bitmap[row + c] ^= (b >> (7 - c)) & 1;
      }
    }
    this.dirty = true;
  }

  // Draw a 16x16 sprite (32 bytes: TL, TR, BL, BR UDGs) at cell (cx, cy).
  drawSprite(cx, cy, sprite, a) {
    this.drawUdg(cx, cy, sprite, a, 0);
    this.drawUdg(cx + 1, cy, sprite, a, 8);
    this.drawUdg(cx, cy + 1, sprite, a, 16);
    this.drawUdg(cx + 1, cy + 1, sprite, a, 24);
  }

  xorSprite(cx, cy, sprite) {
    this.xorUdg(cx, cy, sprite, 0);
    this.xorUdg(cx + 1, cy, sprite, 8);
    this.xorUdg(cx, cy + 1, sprite, 16);
    this.xorUdg(cx + 1, cy + 1, sprite, 24);
  }

  // Recolour a 16x16 sprite area without touching pixels.
  spriteAttr(cx, cy, a) {
    this.setAttr(cx, cy, a);
    this.setAttr(cx + 1, cy, a);
    this.setAttr(cx, cy + 1, a);
    this.setAttr(cx + 1, cy + 1, a);
  }

  clearSprite(cx, cy, a = attr(INK.WHITE)) {
    const blank = new Uint8Array(8);
    this.drawUdg(cx, cy, blank, a);
    this.drawUdg(cx + 1, cy, blank, a);
    this.drawUdg(cx, cy + 1, blank, a);
    this.drawUdg(cx + 1, cy + 1, blank, a);
  }

  // Print text using the original 8x16 font (each char = 1 cell wide, 2 tall).
  print(cx, cy, text, a) {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - 32;
      if (code >= 0 && code < 96) {
        const g = FONT[code]; // 16 bytes: top half then bottom half
        this.drawUdg(cx + i, cy, g, a, 0);
        this.drawUdg(cx + i, cy + 1, g, a, 8);
      }
    }
  }

  clearRow(cy, a = attr(INK.WHITE)) {
    // clears a 2-cell-tall text row
    const px0 = 0, py0 = cy * 8;
    for (let r = 0; r < 16; r++) this.bitmap.fill(0, (py0 + r) * W + px0, (py0 + r) * W + W);
    for (let x = 0; x < 32; x++) {
      this.attrs[cy * 32 + x] = a;
      this.attrs[(cy + 1) * 32 + x] = a;
    }
    this.dirty = true;
  }

  setPixel(x, y, v = 1) {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      this.bitmap[y * W + x] = v;
      this.dirty = true;
    }
  }

  xorPixel(x, y) {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      this.bitmap[y * W + x] ^= 1;
      this.dirty = true;
    }
  }

  // Load a 6912-byte SCREEN$ (Spectrum layout) into the model.
  loadScreen(bytes) {
    for (let third = 0; third < 3; third++) {
      for (let line = 0; line < 8; line++) {
        for (let row = 0; row < 8; row++) {
          const y = third * 64 + row * 8 + line;
          const src = third * 2048 + line * 256 + row * 32;
          for (let cx = 0; cx < 32; cx++) {
            const b = bytes[src + cx];
            const base = y * W + cx * 8;
            for (let c = 0; c < 8; c++) this.bitmap[base + c] = (b >> (7 - c)) & 1;
          }
        }
      }
    }
    for (let i = 0; i < 768; i++) this.attrs[i] = bytes[6144 + i];
    this.dirty = true;
  }

  flush() {
    if (!this.dirty) return;
    const d = this.image.data;
    const SW = W + BW * 2;
    const [br, bg, bb] = RGB[this.border][0];
    // border
    for (let i = 0; i < d.length; i += 4) {
      d[i] = br; d[i + 1] = bg; d[i + 2] = bb; d[i + 3] = 255;
    }
    for (let y = 0; y < H; y++) {
      const arow = (y >> 3) * 32;
      for (let x = 0; x < W; x++) {
        const a = this.attrs[arow + (x >> 3)];
        const bright = (a & 0x40) ? 1 : 0;
        const set = this.bitmap[y * W + x];
        const [r, g, b] = RGB[set ? a & 7 : (a >> 3) & 7][bright];
        const o = ((y + BH) * SW + x + BW) * 4;
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
    this.dirty = false;
  }
}

export function createRenderer() {
  const canvas = document.getElementById("screen");
  const scr = new Renderer(canvas);
  const rescale = () => {
    const s = Math.max(
      1,
      Math.min(
        Math.floor(window.innerWidth / 320),
        Math.floor(window.innerHeight / 240)
      )
    );
    document.documentElement.style.setProperty("--scale", s);
  };
  window.addEventListener("resize", rescale);
  rescale();
  const tick = () => {
    scr.flush();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return scr;
}
