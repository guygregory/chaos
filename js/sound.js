// WebAudio beeper synthesis from the original 10-byte sound parameter records.
// The game's 4-voice engine: for each outer iteration, compute per-voice
// delays d[i] = 13*pitch[i] + 139 T-states, emit `middle` groups of 4 speaker
// flips (one per voice), then advance pitch[i] += inc[i] (mod 256).
import { SOUNDS } from "./data/sounds.js";

const TSTATE = 1 / 3_500_000; // seconds per Z80 T-state
const PROJECTILE_PIXELS = 32; // engine calls for variable-duration sounds

let ctx = null;
const cache = new Map();
let unlocked = false;

function ensureCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
}

// User-gesture unlock (required by browsers).
window.addEventListener("keydown", () => {
  if (!unlocked) {
    ensureCtx();
    unlocked = true;
  }
});

function computeDelays(rec) {
  const delays = [];
  const p = rec.pitch.slice();
  const repeat = rec.variableDuration ? PROJECTILE_PIXELS : rec.repeat || 1;
  for (let r = 0; r < repeat; r++) {
    for (let o = 0; o < rec.outer; o++) {
      const d = p.map((v) => 13 * v + 139);
      for (let m = 0; m < rec.middle; m++) delays.push(...d);
      for (let i = 0; i < 4; i++) p[i] = (p[i] + rec.inc[i]) & 0xff;
    }
    if (rec.gap) delays.push(rec.gap);
  }
  return delays;
}

function buildBuffer(rec) {
  const delays = computeDelays(rec);
  const total = delays.reduce((a, b) => a + b, 0) * TSTATE;
  const rate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.max(1, Math.ceil(total * rate)), rate);
  const data = buf.getChannelData(0);
  let t = 0;
  let level = 0.35;
  for (const d of delays) {
    const t2 = t + d * TSTATE;
    const s0 = Math.floor(t * rate);
    const s1 = Math.min(data.length, Math.floor(t2 * rate));
    data.fill(level, s0, s1);
    level = -level;
    t = t2;
  }
  return buf;
}

export function playSound(id) {
  const rec = SOUNDS[id];
  if (!rec || !unlocked) return 0;
  ensureCtx();
  let buf = cache.get(id);
  if (!buf) {
    buf = buildBuffer(rec);
    cache.set(id, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
  return buf.duration * 1000;
}

// Play and wait for completion.
export async function playSoundBlocking(id) {
  const ms = playSound(id);
  if (ms) await new Promise((r) => setTimeout(r, ms));
}
