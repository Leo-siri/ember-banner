// Tiny WebAudio synth for UI/combat sounds. No assets, no network.
// The context is created lazily on the first user gesture.

let ctx = null;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = "sine", gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: "triangle", gain: 0.06 }),
  move: () => tone(300, 0.12, { type: "triangle", gain: 0.05, slide: 140 }),
  hit: () => { tone(180, 0.14, { type: "square", gain: 0.07, slide: -90 }); tone(90, 0.18, { gain: 0.1, slide: -40 }); },
  crit: () => { tone(880, 0.2, { type: "sawtooth", gain: 0.08, slide: -520 }); tone(140, 0.24, { gain: 0.12, slide: -70 }); },
  miss: () => tone(520, 0.12, { type: "sine", gain: 0.05, slide: 260 }),
  heal: () => { tone(523, 0.16, { type: "triangle", gain: 0.07 }); tone(784, 0.22, { type: "triangle", gain: 0.07, delay: 0.09 }); },
  death: () => tone(220, 0.4, { type: "triangle", gain: 0.1, slide: -150 }),
  turn: () => { tone(392, 0.14, { type: "triangle", gain: 0.08 }); tone(587, 0.2, { type: "triangle", gain: 0.08, delay: 0.11 }); },
  enemyTurn: () => { tone(233, 0.16, { type: "triangle", gain: 0.08 }); tone(175, 0.24, { type: "triangle", gain: 0.08, delay: 0.12 }); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, { type: "triangle", gain: 0.09, delay: i * 0.14 })),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, { type: "triangle", gain: 0.09, delay: i * 0.17 })),
};
