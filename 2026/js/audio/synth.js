// Chaos 2026 - Web Audio synthesis helpers: oscillators, filtered noise,
// envelopes and a light reverb bus. No audio files - everything is
// synthesized at runtime.
let ctx = null;
let master = null;
let reverb = null;

export function audioContext() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // simple generated impulse-response reverb
    const len = ctx.sampleRate * 1.6;
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++)
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    reverb = ctx.createConvolver();
    reverb.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    reverb.connect(wet);
    wet.connect(master);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function setVolume(v) {
  if (master) master.gain.value = v;
}

function out(node, { verb = 0.5, gain = 1, when = 0, dur = 1 } = {}) {
  const g = audioContext().createGain();
  g.gain.value = gain;
  node.connect(g);
  g.connect(master);
  if (verb > 0) {
    const send = ctx.createGain();
    send.gain.value = verb;
    g.connect(send);
    send.connect(reverb);
  }
  return g;
}

// A single enveloped oscillator. freq can be [start, end] for slides.
export function tone({
  freq = 440, type = "sine", dur = 0.2, attack = 0.005, release = 0.08,
  gain = 0.5, verb = 0.4, delay = 0, detune = 0,
} = {}) {
  const ac = audioContext();
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = type;
  const [f0, f1] = Array.isArray(freq) ? freq : [freq, freq];
  osc.frequency.setValueAtTime(Math.max(20, f0), t0);
  if (f1 !== f0)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  osc.detune.value = detune;

  const env = ac.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + attack);
  env.gain.setValueAtTime(gain, t0 + Math.max(attack, dur - release));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(env);
  out(env, { verb });
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Filtered noise burst (impacts, whooshes, crackles).
export function noise({
  dur = 0.3, filter = "lowpass", freq = 800, q = 1, gain = 0.5,
  attack = 0.004, verb = 0.4, delay = 0, sweep = null,
} = {}) {
  const ac = audioContext();
  const t0 = ac.currentTime + delay;
  const len = Math.ceil(ac.sampleRate * (dur + 0.05));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;

  const flt = ac.createBiquadFilter();
  flt.type = filter;
  flt.frequency.setValueAtTime(freq, t0);
  if (sweep) flt.frequency.exponentialRampToValueAtTime(Math.max(30, sweep), t0 + dur);
  flt.Q.value = q;

  const env = ac.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(flt);
  flt.connect(env);
  out(env, { verb });
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

// Quick arpeggio of tones.
export function arp(freqs, { step = 0.07, dur = 0.16, type = "triangle", gain = 0.35, verb = 0.5 } = {}) {
  freqs.forEach((f, i) => tone({ freq: f, type, dur, gain, verb, delay: i * step }));
}
