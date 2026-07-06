// Chaos 2026 - modern sound effect bank. Each named effect is a small
// procedural synth patch; names align with game events.
import { tone, noise, arp, audioContext } from "./synth.js";

const SFX = {
  "ui-click": () => tone({ freq: 660, type: "triangle", dur: 0.06, gain: 0.18, verb: 0.1 }),
  "ui-select": () => arp([520, 780], { step: 0.05, dur: 0.1, gain: 0.22 }),
  "ui-back": () => tone({ freq: [440, 300], type: "triangle", dur: 0.12, gain: 0.2, verb: 0.1 }),

  "turn-start": () => {
    tone({ freq: 196, type: "sine", dur: 0.7, gain: 0.3, verb: 0.7 });
    tone({ freq: 392, type: "sine", dur: 0.5, gain: 0.15, verb: 0.7, delay: 0.05 });
  },

  "cast-start": () => {
    tone({ freq: [300, 900], type: "sawtooth", dur: 0.45, gain: 0.12, verb: 0.6 });
    tone({ freq: [450, 1350], type: "sine", dur: 0.45, gain: 0.10, verb: 0.6, delay: 0.04 });
  },
  "spell-success": () => arp([523, 659, 784, 1047], { step: 0.06, dur: 0.3, gain: 0.3, verb: 0.6 }),
  "spell-fail": () => {
    tone({ freq: [330, 165], type: "sawtooth", dur: 0.4, gain: 0.2, verb: 0.4 });
    tone({ freq: [220, 110], type: "square", dur: 0.4, gain: 0.08, verb: 0.4, delay: 0.05 });
  },
  "new-spell": () => arp([659, 880, 1319], { step: 0.08, dur: 0.35, gain: 0.28, verb: 0.7 }),
  twirl: () => {
    for (let i = 0; i < 5; i++)
      tone({ freq: 700 + i * 180, type: "sine", dur: 0.12, gain: 0.12, verb: 0.6, delay: i * 0.06 });
  },

  beam: () => tone({ freq: [1200, 300], type: "sawtooth", dur: 0.3, gain: 0.16, verb: 0.4 }),
  "beam-lightning": () => {
    noise({ dur: 0.35, filter: "highpass", freq: 1400, gain: 0.3, verb: 0.5 });
    tone({ freq: [2400, 200], type: "sawtooth", dur: 0.3, gain: 0.14, verb: 0.5 });
  },
  "beam-dragon": () => noise({ dur: 0.6, filter: "bandpass", freq: 500, q: 1.4, gain: 0.4, sweep: 1600, verb: 0.5 }),
  "beam-arrow": () => noise({ dur: 0.25, filter: "bandpass", freq: 2200, q: 3, gain: 0.22, sweep: 900, verb: 0.3 }),

  explosion: () => {
    noise({ dur: 0.5, filter: "lowpass", freq: 900, gain: 0.5, sweep: 120, verb: 0.6 });
    tone({ freq: [120, 40], type: "sine", dur: 0.45, gain: 0.4, verb: 0.4 });
  },
  attack: () => {
    noise({ dur: 0.16, filter: "lowpass", freq: 700, gain: 0.4, verb: 0.25 });
    tone({ freq: [180, 70], type: "square", dur: 0.14, gain: 0.2, verb: 0.2 });
  },
  "attack-repelled": () => {
    noise({ dur: 0.12, filter: "highpass", freq: 2000, gain: 0.25, verb: 0.3 });
    tone({ freq: 620, type: "square", dur: 0.08, gain: 0.12, verb: 0.3 });
  },
  die: () => {
    tone({ freq: [400, 60], type: "sawtooth", dur: 0.5, gain: 0.25, verb: 0.5 });
    noise({ dur: 0.4, filter: "lowpass", freq: 500, gain: 0.25, sweep: 80, verb: 0.5, delay: 0.08 });
  },
  "wizard-death": () => {
    tone({ freq: [800, 60], type: "sawtooth", dur: 1.4, gain: 0.3, verb: 0.8 });
    noise({ dur: 1.2, filter: "lowpass", freq: 1200, gain: 0.45, sweep: 60, verb: 0.8, delay: 0.15 });
    tone({ freq: [55, 30], type: "sine", dur: 1.4, gain: 0.5, verb: 0.5, delay: 0.1 });
  },

  step: () => noise({ dur: 0.08, filter: "lowpass", freq: 500, gain: 0.16, verb: 0.1 }),
  fly: () => noise({ dur: 0.45, filter: "bandpass", freq: 600, q: 1.2, gain: 0.2, sweep: 1400, verb: 0.3 }),
  teleport: () => {
    tone({ freq: [200, 1600], type: "sine", dur: 0.3, gain: 0.14, verb: 0.6 });
    tone({ freq: [1600, 200], type: "sine", dur: 0.3, gain: 0.14, verb: 0.6, delay: 0.16 });
  },
  engaged: () => {
    tone({ freq: 233, type: "square", dur: 0.1, gain: 0.2, verb: 0.2 });
    tone({ freq: 233, type: "square", dur: 0.1, gain: 0.2, verb: 0.2, delay: 0.14 });
  },
  mount: () => arp([392, 523], { step: 0.07, dur: 0.15, gain: 0.22 }),

  spread: () => {
    noise({ dur: 0.3, filter: "bandpass", freq: 300, q: 2.5, gain: 0.3, sweep: 900, verb: 0.4 });
    tone({ freq: [90, 160], type: "sine", dur: 0.3, gain: 0.25, verb: 0.3 });
  },
  justice: () => {
    noise({ dur: 0.9, filter: "lowpass", freq: 2000, gain: 0.45, sweep: 100, verb: 0.7 });
    tone({ freq: [1800, 100], type: "sawtooth", dur: 0.5, gain: 0.16, verb: 0.7 });
  },
  expire: () => tone({ freq: [700, 120], type: "triangle", dur: 0.6, gain: 0.22, verb: 0.6 }),
  buff: () => arp([440, 554, 659], { step: 0.06, dur: 0.25, gain: 0.26, verb: 0.5 }),
  subvert: () => {
    tone({ freq: [500, 250], type: "sine", dur: 0.4, gain: 0.2, verb: 0.6 });
    tone({ freq: [750, 375], type: "sine", dur: 0.4, gain: 0.12, verb: 0.6, delay: 0.06 });
  },
  "raise-dead": () => {
    tone({ freq: [80, 220], type: "sawtooth", dur: 0.8, gain: 0.18, verb: 0.8 });
    noise({ dur: 0.7, filter: "bandpass", freq: 250, q: 3, gain: 0.2, sweep: 700, verb: 0.8 });
  },
  turmoil: () => {
    for (let i = 0; i < 6; i++)
      tone({ freq: 300 + Math.random() * 900, type: "sine", dur: 0.2, gain: 0.12, verb: 0.7, delay: i * 0.09 });
  },

  victory: () => arp([523, 659, 784, 1047, 1319], { step: 0.12, dur: 0.5, gain: 0.35, verb: 0.8 }),
  draw: () => arp([440, 415, 392], { step: 0.25, dur: 0.5, gain: 0.3, verb: 0.7 }),
};

export function playSfx(name) {
  const fx = SFX[name];
  if (fx) {
    try { fx(); } catch { /* audio not unlocked yet */ }
  }
}

// Must be called from a user gesture to unlock audio.
export function unlockAudio() {
  audioContext();
}
