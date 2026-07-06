// Chaos 2026 - animation: per-piece idle loops (bob/flap/sway/hover/pulse)
// and awaitable tweens for movement, attacks and deaths.
import * as THREE from "three";

// simple easing
export const easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function createAnimator() {
  const tweens = new Set();
  const idles = new Set(); // groups with userData.anim
  let elapsed = 0;
  let timeScale = 1;

  function tween({ duration, update, complete }) {
    return new Promise((resolve) => {
      tweens.add({
        t: 0, duration, update,
        done: () => {
          if (complete) complete();
          resolve();
        },
      });
    });
  }

  return {
    // Register/unregister a piece group for idle animation.
    addIdle(group) { idles.add(group); },
    removeIdle(group) { idles.delete(group); },

    // Speed multiplier for tweens (idle loops stay at normal speed).
    setTimeScale(s) { timeScale = s; },

    tween,

    // Hop/glide a group between two world positions.
    move(group, from, to, { flying = false, duration = flying ? 0.5 : 0.28 } = {}) {
      const start = from.clone();
      const end = to.clone();
      const dir = Math.atan2(end.x - start.x, end.z - start.z);
      group.rotation.y = dir;
      return tween({
        duration,
        update: (t) => {
          const k = easeInOut(t);
          group.position.lerpVectors(start, end, k);
          const arc = flying ? 1.1 : 0.24;
          group.position.y = start.y + Math.sin(t * Math.PI) * arc * (flying ? 1 : 1) + (end.y - start.y) * k;
        },
        complete: () => group.position.copy(end),
      });
    },

    // Quick lunge toward a target and back (melee attack).
    lunge(group, towards, { duration = 0.32 } = {}) {
      const start = group.position.clone();
      const hit = start.clone().lerp(towards, 0.45);
      return tween({
        duration,
        update: (t) => {
          const k = t < 0.5 ? easeOut(t * 2) : easeOut((1 - t) * 2);
          group.position.lerpVectors(start, hit, k);
        },
        complete: () => group.position.copy(start),
      });
    },

    // Collapse and fade a group (death).
    die(group, { duration = 0.55 } = {}) {
      const mats = [];
      group.traverse((o) => {
        if (o.isMesh) {
          o.material = o.material.clone();
          o.material.transparent = true;
          mats.push(o.material);
        }
      });
      const startY = group.position.y;
      return tween({
        duration,
        update: (t) => {
          const k = easeOut(t);
          group.scale.setScalar(Math.max(0.01, 1 - k * 0.7));
          group.position.y = startY - k * 0.1;
          for (const m of mats) m.opacity = 1 - k;
        },
      });
    },

    // Pop-in scale for newly placed pieces.
    appear(group, { duration = 0.4 } = {}) {
      group.scale.setScalar(0.01);
      return tween({
        duration,
        update: (t) => {
          const k = easeOut(t);
          group.scale.setScalar(0.01 + k * 0.99);
        },
        complete: () => group.scale.setScalar(1),
      });
    },

    // Shake (attack repelled / resisted).
    shake(group, { duration = 0.3, amp = 0.06 } = {}) {
      const base = group.position.clone();
      return tween({
        duration,
        update: (t) => {
          group.position.x = base.x + Math.sin(t * 40) * amp * (1 - t);
          group.position.z = base.z + Math.cos(t * 34) * amp * (1 - t);
        },
        complete: () => group.position.copy(base),
      });
    },

    // Advance all tweens and idle loops. dt seconds.
    update(dt) {
      elapsed += dt;
      // tweens
      for (const tw of [...tweens]) {
        tw.t += (dt * timeScale) / tw.duration;
        if (tw.t >= 1) {
          tw.update(1);
          tweens.delete(tw);
          tw.done();
        } else {
          tw.update(tw.t);
        }
      }
      // idles
      for (const group of idles) {
        const a = group.userData.anim;
        if (!a) continue;
        const phase = group.userData.idlePhase ??
          (group.userData.idlePhase = Math.random() * Math.PI * 2);
        const t = elapsed + phase;
        const inner = group.userData.inner; // model root inside position group
        const target = inner ?? group;

        let y = 0;
        if (a.hover) y += a.hover + Math.sin(t * 2.2) * 0.05;
        if (a.bob) y += Math.abs(Math.sin(t * 2.6)) * 0.02 * a.bob;
        target.position.y = y;

        if (a.sway) target.rotation.z = Math.sin(t * 1.7) * 0.05 * a.sway;

        if (a.flap) {
          const angle = Math.sin(t * 5 * a.flap) * 0.5;
          target.traverse?.((o) => {
            if (o.userData.flapSign)
              o.rotation.x = angle * o.userData.flapSign;
          });
        }
        if (a.pulse) {
          const s = 1 + Math.sin(t * 3.2) * 0.06 * a.pulse;
          target.scale.set(s, 1 / s, s);
        }
        if (a.flicker) {
          target.traverse?.((o) => {
            if (o.name?.startsWith("flame")) {
              o.scale.y = 0.85 + Math.sin(t * 11 + o.name.charCodeAt(5)) * 0.25;
              o.rotation.y = t * 2;
            }
            if (o.isPointLight) o.intensity = 1.3 + Math.sin(t * 13) * 0.5;
          });
        }
      }
    },
  };
}
