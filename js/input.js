// Keyboard input with the original key layout:
//   Q W E      diagonals/orthogonals around S-less compass
//   A     D    A=west, D=east
//   Z X C      Z=SW, X=S, C=SE
//   S = select/action, K = cancel, 0 = end turn, 1-8 menus, Y/N prompts.
const queue = [];
let waiter = null;
let rawMode = false;

window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  let k;
  if (rawMode) {
    if (e.key === "Enter" || e.key === "Backspace") k = e.key;
    else if (e.key.length === 1) k = e.key.toUpperCase();
    else return;
  } else {
    k = e.key.toUpperCase();
    if (k === "ENTER") k = "S"; // convenience alias
    if (k === "ESCAPE") k = "K";
    if (k.length !== 1) return;
  }
  e.preventDefault();
  if (waiter) {
    const w = waiter;
    waiter = null;
    w(k);
  } else {
    queue.push(k);
    if (queue.length > 8) queue.shift();
  }
});

export function setRawMode(on) {
  rawMode = on;
  queue.length = 0;
}

export function clearKeys() {
  queue.length = 0;
}

export function waitKey() {
  if (queue.length) return Promise.resolve(queue.shift());
  return new Promise((resolve) => {
    waiter = resolve;
  });
}

// Wait for one of the given keys (string of chars); others ignored.
export async function waitFor(keys) {
  for (;;) {
    const k = await waitKey();
    if (keys.includes(k)) return k;
  }
}

// Direction keys -> (dx, dy). Matches the original QWEDCXZA compass.
export const DIRS = {
  Q: [-1, -1], W: [0, -1], E: [1, -1],
  A: [-1, 0], D: [1, 0],
  Z: [-1, 1], X: [0, 1], C: [1, 1],
};

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
