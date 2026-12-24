// Every sound on the site, made live in the browser: no audio files, nothing sampled.
// They're modelled on real things (paper, stickers, a wooden key, a record player) rather than
// beeps: short bursts of filtered noise for the scrape, plus fading tones for whatever is ringing.
//
// Everything respects the speaker button. Browsers only allow sound after a click, tap or key
// press, so nothing plays before that.

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let unlocked = false;

if (typeof window !== "undefined") {
  const unlock = () => {
    unlocked = true;
    window.removeEventListener("pointerdown", unlock, true);
    window.removeEventListener("keydown", unlock, true);
  };
  window.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", unlock, true);
}

export function soundOn() {
  try {
    return localStorage.getItem("zenontm-sound") !== "off";
  } catch {
    return true;
  }
}

/** Everything goes through a small wooden-sounding room, then a limiter so it's never harsh. */
export function buildDesk(c: BaseAudioContext): GainNode {
  const input = c.createGain();
  const limit = c.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 8;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  const room = c.createConvolver();
  const n = Math.floor(c.sampleRate * 0.22);
  const ir = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += (Math.random() * 2 - 1 - lp) * (0.55 - (0.4 * i) / n);
      d[i] = lp * Math.exp((-6.5 * i) / n);
    }
  }
  room.buffer = ir;
  const wet = c.createGain();
  wet.gain.value = 0.16;
  input.connect(limit);
  input.connect(room).connect(wet).connect(limit);
  limit.connect(c.destination);
  return input;
}

function audio(): { c: AudioContext; to: GainNode } | null {
  if (!unlocked || !soundOn()) return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    out = buildDesk(ctx);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return { c: ctx, to: out! };
}

// ---- drawing sounds sample by sample ----
type Maker = (t: number, i: number, rate: number) => number;
const noise = () => Math.random() * 2 - 1;
const saved = new Map<string, AudioBuffer>();

export function render(c: BaseAudioContext, seconds: number, make: () => Maker, peak = 0.9, rate = c.sampleRate) {
  const n = Math.floor(rate * seconds);
  const b = c.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  const f = make();
  let max = 1e-6;
  for (let i = 0; i < n; i++) {
    d[i] = f(i / rate, i, rate);
    max = Math.max(max, Math.abs(d[i]));
  }
  const fade = Math.min(n, Math.floor(rate * 0.004));
  for (let i = 0; i < n; i++) d[i] *= (peak / max) * Math.min(1, (n - 1 - i) / fade);
  return b;
}
/** a one-pole filter: keeps the low part, and gives you the rest too */
const split = () => {
  let lp = 0;
  return (x: number, hz: number, rate: number) => {
    lp += (x - lp) * (1 - Math.exp((-2 * Math.PI * hz) / rate));
    return [lp, x - lp] as const;
  };
};
/** a softer one (two poles), for taking the hiss off */
const dull = () => {
  let a = 0, b = 0;
  return (x: number, hz: number, rate: number) => {
    const k = 1 - Math.exp((-2 * Math.PI * hz) / rate);
    a += (x - a) * k;
    b += (a - b) * k;
    return b;
  };
};
const ring = (t: number, hz: number, decay: number) => Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);

export const RECIPES: Record<string, [seconds: number, make: () => Maker]> = {
  // a fingertip brushing the edge of a card
  tick: [0.03, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const [, hi] = a(noise(), 2600, r); const mid = b(hi, 3600, r); return mid * Math.exp(-t / 0.0045) + ring(t, 1900, 0.004) * 0.12; };
  }],
  // a chunky wooden key: the knock, then the body
  tock: [0.14, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 2200, r); return lo * Math.exp(-t / 0.0035) * 1.3 + ring(t, 196, 0.028) * 0.75 + ring(t, 431, 0.016) * 0.42 + ring(t, 1130, 0.006) * 0.22; };
  }],
  // a cork coming out of a bottle
  pop: [0.16, () => {
    const a = split();
    let ph = 0;
    return (t, _i, r) => {
      const hz = 300 + 620 * (1 - Math.exp(-t / 0.018));
      ph += hz / r;
      const [lo] = a(noise(), 3000, r);
      return Math.sin(2 * Math.PI * ph) * Math.min(1, t / 0.002) * Math.exp(-t / 0.026) + lo * Math.exp(-t / 0.004) * 0.6;
    };
  }],
  // card sliding across a desk
  swoosh: [0.32, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const k = t / 0.32, e = Math.sin(Math.PI * Math.pow(k, 0.6)) ** 2; const [lo] = a(noise(), 900 + 3800 * Math.sin(Math.PI * k), r); return b(lo, 2600, r) * e; };
  }],
  // a sticker peeling off: lots of tiny sticky clicks getting faster
  peel: [0.24, () => {
    const a = split(), b = dull();
    let next = 0, hit = 0;
    return (t, _i, r) => {
      if (t >= next) { hit = 0.5 + Math.random() * 0.5; next = t + (0.0065 - 0.018 * t) * (0.5 + Math.random()); }
      hit *= Math.exp(-1 / (r * 0.0011));
      const [, hi] = a(noise(), 1500, r);
      const m = b(hi, 3200, r);
      return m * hit * Math.min(1, t / 0.02) * (0.4 + 2.4 * t);
    };
  }],
  // something flat landing
  slap: [0.12, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 1500, r); return lo * Math.exp(-t / 0.009) * 1.4 + ring(t, 128, 0.024) * 0.7; };
  }],
  // paper bending in your fingers
  crinkle: [0.2, () => {
    const a = split(), b = dull();
    let hit = 0;
    return (t, _i, r) => {
      if (Math.random() < 95 / r) hit = Math.random() ** 2;
      hit *= Math.exp(-1 / (r * 0.0016));
      const [, hi] = a(noise(), 1900, r);
      const m = b(hi, 3800, r);
      return m * (hit + 0.03) * Math.sin(Math.PI * Math.min(1, t / 0.2));
    };
  }],
  // a full glass put down on a bar
  glass: [0.3, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 1200, r); return lo * Math.exp(-t / 0.006) + ring(t, 164, 0.03) * 0.7 + ring(t, 1740, 0.055) * 0.2 + ring(t, 2790, 0.035) * 0.13 + ring(t, 4210, 0.018) * 0.08; };
  }],
  // a drop landing in a puddle
  drip: [0.07, () => {
    let ph = 0;
    return (t, _i, r) => { ph += (620 + 9000 * t) / r; return Math.sin(2 * Math.PI * ph) * Math.min(1, t / 0.002) * Math.exp(-t / 0.013); };
  }],
  // liquid turning over in a glass
  slosh: [0.5, () => {
    const a = split(), b = dull();
    let g = 0.3, to = 0.3;
    return (t, i, r) => { if (i % 500 === 0) to = Math.random(); g += (to - g) * 0.004; const [, hi] = a(noise(), 260, r); return b(hi, 700 + 900 * g, r) * g * Math.sin(Math.PI * Math.min(1, t / 0.5)); };
  }],
  // one line of a till receipt
  buzz: [0.055, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const [, hi] = a(noise(), 900, r); const teeth = (t * 236) % 1 < 0.4 ? 1 : 0.15; return (b(hi, 3000, r) * teeth * 1.2 + (((t * 118) % 1) - 0.5) * 0.22) * Math.min(1, t / 0.003) * Math.min(1, (0.055 - t) / 0.008); };
  }],
  // a big sheet of paper being crushed in two hands
  scrunch: [0.5, () => {
    const a = split(), b = dull();
    let hit = 0;
    return (t, _i, r) => { if (Math.random() < 260 / r) hit = Math.max(hit, Math.random() ** 1.6); hit *= Math.exp(-1 / (r * 0.003)); const [, hi] = a(noise(), 700, r); return b(hi, 3400, r) * (hit + 0.07) * Math.sin(Math.PI * Math.sqrt(t / 0.5)); };
  }],
  // a paper ball hitting the floor
  thud: [0.14, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const [lo, hi] = a(noise(), 800, r); return lo * Math.exp(-t / 0.014) * 1.3 + b(hi, 2600, r) * Math.exp(-t / 0.03) * 0.5 + ring(t, 96, 0.03) * 0.5; };
  }],
  // a wire bin taking a hit
  clang: [0.7, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 2400, r); return lo * Math.exp(-t / 0.012) + ring(t, 412, 0.13) * 0.5 + ring(t, 877, 0.11) * 0.34 + ring(t, 1316, 0.08) * 0.26 + ring(t, 2093, 0.05) * 0.18 + (t > 0.09 ? ring(t - 0.09, 560, 0.05) * 0.25 : 0); };
  }],
  // a full pint glass hitting something hard
  smash: [1.3, () => {
    const a = split(), b = split();
    const bits = Array.from({ length: 34 }, () => ({ at: 0.004 + Math.random() ** 2.2 * 0.85, hz: 2100 + Math.random() * 6200, d: 0.012 + Math.random() * 0.05, v: 0.12 + Math.random() * 0.3 }));
    return (t, _i, r) => {
      const [lo, hi] = a(noise(), 1700, r), [, air] = b(noise(), 5200, r);
      let v = lo * Math.exp(-t / 0.018) * 1.5 + hi * Math.exp(-t / 0.05) * 0.9 + air * Math.exp(-t / 0.22) * 0.3 + ring(t, 118, 0.045) * 0.9;
      for (const k of bits) if (t > k.at && t < k.at + k.d * 6) v += ring(t - k.at, k.hz, k.d) * k.v * (1 - k.at * 0.6);
      return v;
    };
  }],
  // one bit of glass landing
  tinkle: [0.16, () => (t) => ring(t, 3900, 0.028) * 0.6 + ring(t, 6130, 0.018) * 0.4 + ring(t, 8210, 0.009) * 0.3 + noise() * Math.exp(-t / 0.0012) * 0.5],
  // a glass pushed along a wooden bar
  slide: [0.95, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const k = t / 0.95, [, hi] = a(noise(), 320, r); return b(hi, 1500 - 800 * k, r) * Math.min(1, t / 0.05) * (1 - k) ** 1.2 * (0.8 + 0.2 * Math.sin(t * 190)) + ring(t, 1740, 0.2) * 0.04; };
  }],
  // a tape going into the machine: plastic, then the motor grabs it, then the lid
  tape: [1.0, () => {
    const a = split(), b = split();
    const knock = (t: number, r: number, hz: number) => { const [lo] = a(noise(), 1900, r); return lo * Math.exp(-t / 0.006) * 1.2 + ring(t, hz, 0.026) * 0.8 + ring(t, hz * 2.3, 0.012) * 0.4; };
    return (t, _i, r) => {
      const motor = t > 0.16 && t < 0.72 ? (((t * (88 + 20 * t)) % 1) - 0.5) * 0.16 * Math.min(1, (t - 0.16) / 0.05) * Math.min(1, (0.72 - t) / 0.06) : 0;
      const [m] = b(motor, 900, r);
      return (t < 0.16 ? knock(t, r, 240) * 0.6 : 0) + m + (t > 0.7 ? knock(t - 0.7, r, 150) : 0) + (t > 0.78 ? knock(t - 0.78, r, 310) * 0.5 : 0);
    };
  }],
  // a palm on the side of a telly
  whack: [0.36, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 900, r); return lo * Math.exp(-t / 0.014) * 1.5 + ring(t, 92, 0.07) + ring(t, 171, 0.05) * 0.6 + ring(t, 333, 0.03) * 0.3 + (t > 0.03 ? ring(t - 0.03, 2350, 0.07) * 0.05 : 0); };
  }],
  // something heavy rolling over onto its side
  thump: [0.5, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 420, r); return lo * Math.exp(-t / 0.04) * 1.8 + ring(t, 54, 0.12) * 1.2 + ring(t, 103, 0.06) * 0.6 + (t > 0.07 ? ring(t - 0.07, 80, 0.07) * 0.5 : 0); };
  }],
  // a chunky channel knob
  clunk: [0.12, () => {
    const a = split();
    return (t, _i, r) => { const [lo] = a(noise(), 2600, r); return lo * (Math.exp(-t / 0.003) + (t > 0.03 ? 0.7 * Math.exp(-(t - 0.03) / 0.003) : 0)) + ring(t, 260, 0.016) * 0.7 + (t > 0.03 ? ring(t - 0.03, 210, 0.02) * 0.6 : 0); };
  }],
  // a needle dropped on a record
  needle: [0.5, () => {
    const a = split();
    let crack = 0;
    return (t, _i, r) => { if (Math.random() < 30 / r) crack = Math.random() ** 2; crack *= Math.exp(-1 / (r * 0.0007)); const [, hi] = a(noise(), 1500, r); return ring(t, 58, 0.06) + ring(t, 141, 0.022) * 0.5 + hi * (crack * 0.5 + 0.03) * (1 - t / 0.5); };
  }],
  // a needle dragged across something it shouldn't be
  zip: [0.42, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const k = t / 0.42, [, hi] = a(noise(), 700 + 2600 * k, r); return b(hi, 2600 + 3000 * k, r) * Math.sin(Math.PI * Math.min(1, k * 1.02)) * (0.6 + 0.4 * Math.sin(2 * Math.PI * (120 * t + 420 * t * t))); };
  }],
  // the last fibres giving way
  snap: [0.16, () => {
    const a = split(), b = dull();
    return (t, _i, r) => { const [, hi] = a(noise(), 900, r); const m = b(hi, 3200, r); return m * (Math.exp(-t / 0.007) + (t > 0.018 ? 0.4 * Math.exp(-(t - 0.018) / 0.022) : 0)) + ring(t, 310, 0.009) * 0.3; };
  }],
};

function play(name: string, volume: number, wobble = 0.08) {
  const a = audio();
  if (!a) return;
  let b = saved.get(name);
  if (!b) saved.set(name, (b = render(a.c, ...RECIPES[name])));
  const s = a.c.createBufferSource();
  const g = a.c.createGain();
  s.buffer = b;
  s.playbackRate.value = 1 + (Math.random() * 2 - 1) * wobble; // never exactly the same twice
  g.gain.value = volume;
  s.connect(g).connect(a.to);
  s.start();
}

/** the mouse moves onto a button or link */
export const tick = () => play("tick", 0.1, 0.15);
/** something is pressed */
export const tock = () => play("tock", 0.34, 0.05);
/** click bursts, and good news */
export const pop = () => play("pop", 0.3, 0.2);
/** switching colours or tools */
export const swoosh = () => play("swoosh", 0.22);
/** a sticker is picked up */
export const peel = () => play("peel", 0.4);
/** a thrown sticker hits the edge (hard = 0..1) */
export const slap = (hard = 0.5) => play("slap", 0.08 + 0.34 * Math.min(1, hard), 0.2);
/** a paper strip is grabbed */
export const crinkle = () => play("crinkle", 0.3, 0.15);
/** a paper strip comes off */
export const snap = () => play("snap", 0.42);
/** a fresh strip drops into place */
export const settle = () => play("slap", 0.1, 0.1);

/** the pint is put down (hard = 0..1) */
export const glassDown = (hard = 0.5) => play("glass", 0.1 + 0.32 * hard, 0.06);
export const drip = () => play("drip", 0.05 + Math.random() * 0.07, 0.5);
export const slosh = (hard = 0.5) => play("slosh", 0.12 + 0.3 * hard, 0.25);
/** the receipt printer does a line */
export const buzz = () => play("buzz", 0.16, 0.05);
export const scrunch = () => play("scrunch", 0.5, 0.18);
export const thud = (hard = 0.5) => play("thud", 0.08 + 0.4 * Math.min(1, hard), 0.15);
export const clang = (hard = 1) => play("clang", 0.08 + 0.26 * Math.min(1, hard), 0.08);

// beer running into a glass: the note climbs as it fills up
let tap: { gain: GainNode; tone: BiquadFilterNode } | null = null;
export function pourSound(level: number) {
  if (!tap && level < 0) return;
  const a = audio();
  if (!a) return;
  if (!tap) {
    const b = saved.get("pour") ?? render(a.c, 1.4, () => {
      const lo = split(), soft = dull();
      let g = 1, to = 1;
      return (_t, i, r) => { if (i % 260 === 0) to = 0.4 + Math.random() * 0.9; g += (to - g) * 0.01; const [, hi] = lo(noise(), 240, r); return soft(hi, 2600, r) * g; };
    });
    saved.set("pour", b);
    const src = a.c.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const tone = a.c.createBiquadFilter();
    tone.type = "bandpass";
    tone.Q.value = 2.2;
    const gain = a.c.createGain();
    gain.gain.value = 0;
    src.connect(tone).connect(gain).connect(a.to);
    src.start();
    tap = { gain, tone };
  }
  const t = a.c.currentTime;
  tap.gain.gain.setTargetAtTime(level < 0 ? 0 : 0.3, t, level < 0 ? 0.05 : 0.09);
  if (level >= 0) tap.tone.frequency.setTargetAtTime(420 + 900 * level * level, t, 0.05);
}

// ---- the rip itself: runs for as long as you keep pulling, and follows how fast you pull ----
export function tearLoop(c: BaseAudioContext) {
  return render(c, 1.6, () => {
    const a = split(), b = dull();
    let hit = 0, slow = 0.6;
    return (_t, i, r) => {
      if (Math.random() < 420 / r) hit = Math.max(hit, 0.25 + Math.random() ** 3 * 0.9); // each fibre popping
      if (i % 900 === 0) slow = 0.45 + Math.random() * 0.55;
      hit *= Math.exp(-1 / (r * 0.0019));
      const [, hi] = a(noise(), 850, r);
      const m = b(hi, 4200, r);
      return m * (hit + 0.13) * slow;
    };
  });
}
let ripping: { gain: GainNode; tone: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;
export function tearing(speed: number) {
  if (!ripping && speed < 0.02) return;
  const a = audio();
  if (!a) return;
  if (!ripping) {
    const src = a.c.createBufferSource();
    const b = saved.get("tear") ?? tearLoop(a.c);
    saved.set("tear", b);
    src.buffer = b;
    src.loop = true;
    const tone = a.c.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2000;
    const gain = a.c.createGain();
    gain.gain.value = 0;
    src.connect(tone).connect(gain).connect(a.to);
    src.start(0, Math.random() * 1.5);
    ripping = { gain, tone, src };
  }
  const t = a.c.currentTime;
  ripping.gain.gain.setTargetAtTime(speed < 0.02 ? 0 : 0.14 + 0.5 * speed, t, speed < 0.02 ? 0.035 : 0.012);
  ripping.tone.frequency.setTargetAtTime(2200 + 6500 * speed, t, 0.03);
  ripping.src.playbackRate.setTargetAtTime(0.75 + 0.5 * speed, t, 0.03);
}

// ---- opening sound: a needle drops on a record, which spins up to speed into a warm chord ----
export function needleDrop(c: BaseAudioContext) {
  const len = 4.6;
  const TABLE = Float32Array.from({ length: 4097 }, (_, i) => {
    const p = (2 * Math.PI * i) / 4096;
    return Math.sin(p);
  });
  const sine = (turns: number) => TABLE[((turns - (turns | 0)) * 4096) | 0];
  const chord = [146.83, 220, 277.18, 329.63, 440]; // Dmaj9, no root on top
  return render(c, len, () => {
    const a = split(), k = split(), h = split();
    let crack = 0, dust = 0;
    const ph = Float64Array.from({ length: 10 }, () => Math.random()), env = new Float64Array(5);
    let speed = 0, second = 0, third = 0;
    return (t, i, r) => {
      // the needle: a clunk, then dust and crackle under everything
      const thump = t > 0.05 && t < 0.9 ? ring(t - 0.05, 62, 0.07) * 0.9 + ring(t - 0.05, 148, 0.025) * 0.4 : 0;
      if (Math.random() < 11 / r) crack = (Math.random() ** 3) * 0.9 + 0.1;
      crack *= Math.exp(-1 / (r * 0.0006));
      const [, hi] = a(noise(), 1700, r);
      const [low] = k(noise(), 300, r);
      dust = hi * (crack * 0.7 + 0.012) + low * 0.02;
      const bed = t < 0.05 ? 0 : dust * Math.min(1, (len - t) / 1.4);
      // the music: starts slow and low, then reaches speed, with a slight wobble like a worn record
      const m = t - 0.42;
      let music = 0;
      if (m > 0) {
        if (i % 24 === 0) { // the slow-changing parts don't need working out for every sample
          speed = (1 - 0.62 * Math.exp(-m / 0.16)) * (1 + 0.0028 * Math.sin(m * 3.5) + 0.0009 * Math.sin(m * 27));
          second = 0.32 * Math.exp(-m / 0.5);
          third = 0.12 * Math.exp(-m / 0.22);
          for (let n = 0; n < 5; n++) env[n] = Math.min(1, m / (0.03 + n * 0.05)) * Math.exp(-m / (1.5 - n * 0.14)) * (0.17 - n * 0.018);
        }
        for (let n = 0; n < 10; n++) {
          const p = (ph[n] += (chord[n >> 1] * speed * (n & 1 ? 1.0035 : 0.9975)) / r);
          music += (sine(p) + second * sine(2 * p) + third * sine(3 * p)) * env[n >> 1];
        }
      }
      const [warm] = h(Math.tanh(music * 1.15), 3400, r);
      return thump + bed + warm * 0.75;
    };
  }, 0.9, 24000);
}

// ---- secret mode: the record gets yanked backwards ----
export function rewind() {
  const a = audio();
  if (!a) return;
  const b = saved.get("rewind") ?? render(a.c, 1.05, () => {
    const h = split(), k = split();
    let ph = 0;
    return (t, _i, r) => {
      const x = t / 1.05;
      const spin = x < 0.72 ? 1 + 5.5 * Math.sin((Math.PI * x) / 1.1) ** 2 : Math.max(0.02, 6 * (1 - (x - 0.72) / 0.28) ** 2);
      ph += (150 * spin) / r;
      const gate = 0.45 + 0.55 * Math.max(0, Math.sin(2 * Math.PI * ph * 0.055));
      const saw = 2 * (ph % 1) - 1, fifth = 2 * ((ph * 1.498) % 1) - 1;
      const [lo] = h(saw + fifth * 0.6, 500 + 420 * spin, r);
      const [, hiss] = k(noise(), 1800, r);
      return (lo * gate * 0.8 + hiss * 0.09 * spin) * Math.min(1, t / 0.02) * Math.min(1, (1 - x) / 0.06);
    };
  });
  saved.set("rewind", b);
  const s = a.c.createBufferSource(), g = a.c.createGain();
  s.buffer = b;
  g.gain.value = 0.26;
  s.connect(g).connect(a.to);
  s.start();
}

// ---- scratching the record: a sung note cut into the groove, dragged past the needle by hand ----
let groove: AudioBuffer | null = null, back: AudioBuffer | null = null;
export function scratcher() {
  const a = audio();
  if (!a) return null;
  if (!groove) {
    groove = render(a.c, 0.9, () => {
      const h = split();
      const near = (f: number, at: number, w: number) => Math.exp(-(((f - at) / w) ** 2));
      // "aah": harmonics lifted around the resonances of an open mouth
      const lift = Array.from({ length: 21 }, (_, n) => {
        const f = (n + 1) * 174;
        return near(f, 760, 190) + 0.65 * near(f, 1180, 210) + 0.35 * near(f, 2600, 330) + 0.05;
      });
      let ph = 0;
      return (t, _i, r) => {
        ph += (174 + 5 * Math.sin(t * 34)) / r;
        let v = 0;
        for (let n = 0; n < 21; n++) v += Math.sin(2 * Math.PI * ph * (n + 1)) * lift[n];
        const [, hi] = h(noise(), 1500, r);
        return v * 0.5 + hi * 0.16;
      };
    }, 0.8);
    back = a.c.createBuffer(1, groove.length, groove.sampleRate);
    back.getChannelData(0).set(Float32Array.from(groove.getChannelData(0)).reverse());
  }
  const mix = a.c.createGain();
  mix.connect(a.to);
  const deck = (b: AudioBuffer) => {
    const s = a.c.createBufferSource(), g = a.c.createGain();
    s.buffer = b;
    s.loop = true;
    s.playbackRate.value = 0.2;
    g.gain.value = 0;
    s.connect(g).connect(mix);
    s.start();
    return { s, g };
  };
  const fwd = deck(groove), rev = deck(back!);
  let idle = 0;
  const set = (speed: number) => { // speed: 1 = normal playing speed, minus = backwards
    const t = a.c.currentTime, v = Math.min(3.2, Math.abs(speed)), loud = Math.min(0.42, v * 0.3);
    fwd.s.playbackRate.setTargetAtTime(Math.max(0.05, v), t, 0.012);
    rev.s.playbackRate.setTargetAtTime(Math.max(0.05, v), t, 0.012);
    fwd.g.gain.setTargetAtTime(speed > 0 ? loud : 0, t, 0.008);
    rev.g.gain.setTargetAtTime(speed < 0 ? loud : 0, t, 0.008);
  };
  return {
    set: (speed: number) => { set(speed); clearTimeout(idle); idle = window.setTimeout(() => set(0), 70); }, // holding still = silence
    stop: () => {
      clearTimeout(idle);
      set(0);
      setTimeout(() => { fwd.s.stop(); rev.s.stop(); mix.disconnect(); }, 200);
    },
  };
}

// ---- the smashed pint ----
export const smash = (hard = 1) => play("smash", 0.3 + 0.4 * Math.min(1, hard), 0.08);
export const tinkle = (hard = 0.5) => play("tinkle", 0.02 + 0.09 * Math.min(1, hard), 0.45);
export const slide = () => play("slide", 0.3, 0.05);
// ---- the telly ----
export const tapeIn = () => play("tape", 0.42, 0.04);
export const whack = () => play("whack", 0.55, 0.1);
export const thump = () => play("thump", 0.6, 0.05);
export const clunk = () => play("clunk", 0.4, 0.08);
// ---- the record player ----
export const needle = () => play("needle", 0.5, 0.05);
export const zip = () => play("zip", 0.34, 0.1);

let fuzz: GainNode | null = null;
/** TV static, 0 to 1 */
export function hiss(level: number) {
  if (!fuzz && level <= 0) return;
  const a = audio();
  if (!a) return;
  if (!fuzz) {
    const b = render(a.c, 1.7, () => { const lo = split(), d = dull(); return (t, _i, r) => { const [, hi] = lo(noise(), 500, r); return d(hi, 5200, r) + (((t * 50) % 1) - 0.5) * 0.05; }; });
    const src = a.c.createBufferSource();
    src.buffer = b;
    src.loop = true;
    fuzz = a.c.createGain();
    fuzz.gain.value = 0;
    src.connect(fuzz).connect(a.to);
    src.start();
  }
  fuzz.gain.setTargetAtTime(0.075 * level, a.c.currentTime, 0.02);
}

// ---- the record you can really scratch ----
// A home-made beat (four bars, written for this site) is pressed onto the record, and a tiny player reads
// it at exactly the speed the record is turning: slow, fast, backwards, or stopped under your finger.
let pressed: Float32Array | null = null;
const PRESS_RATE = 22050;
export function pressRecord() {
  if (pressed) return pressed;
  const beat = 60 / 86, bars = 4, n = Math.round(beat * 4 * bars * PRESS_RATE), d = new Float32Array(n), TAU = Math.PI * 2;
  // everything wraps round the end, so the loop has no gap in it
  const add = (at: number, len: number, f: (t: number) => number) => { const s = Math.round(at * PRESS_RATE), m = Math.round(len * PRESS_RATE); for (let i = 0; i < m; i++) d[(s + i) % n] += f(i / PRESS_RATE) * Math.min(1, (m - i) / 200); };
  const hz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);
  const chords = [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [50, 53, 57, 60, 64], [55, 59, 62, 65, 69]], roots = [41, 40, 38, 43];
  for (let b = 0; b < bars; b++) {
    const at = b * 4 * beat;
    for (const [when, len, loud] of [[0, 2.1, 1], [2.56, 1.0, 0.7]]) chords[b].forEach((note, k) => {
      const f = hz(note + 12), off = k * 0.011;
      add(at + when * beat + off, len * beat + 0.35, (t) => { const e = Math.min(1, t / 0.004) * Math.exp(-t / 0.75); return (Math.sin(TAU * f * t + 1.1 * Math.exp(-t / 0.16) * Math.sin(TAU * f * t)) + 0.16 * Math.sin(TAU * f * 4 * t) * Math.exp(-t / 0.05)) * e * 0.085 * loud * (0.86 + 0.14 * Math.sin(TAU * 4.6 * t)); });
    });
    for (const [when, len, up] of [[0, 1.3, 0], [1.56, 0.45, 0], [2.5, 0.9, 0], [3.56, 0.4, 7]]) { const f = hz(roots[b] + up); add(at + when * beat, len * beat, (t) => Math.tanh(1.6 * Math.sin(TAU * f * t)) * Math.min(1, t / 0.006) * Math.exp(-t / 0.5) * 0.3); }
    for (const when of b % 2 ? [0, 0.75, 2.5] : [0, 2.5, 3.25]) add(at + when * beat, 0.32, (t) => Math.sin(TAU * (46 * t + 5.2 * (1 - Math.exp(-t / 0.035)))) * Math.exp(-t / 0.11) * 0.62);
    for (const when of [1, 3]) { let lp = 0; add(at + when * beat, 0.26, (t) => { const x = noise(); lp += (x - lp) * 0.32; return ((x - lp) * Math.exp(-t / 0.055) * 0.34 + Math.sin(TAU * 188 * t) * Math.exp(-t / 0.035) * 0.34); }); }
    for (let h = 0; h < 8; h++) { let lp = 0; const swing = h % 2 ? 0.1 : 0; add(at + (h / 2 + swing) * beat, 0.07, (t) => { const x = noise(); lp += (x - lp) * 0.7; return (x - lp) * Math.exp(-t / (h === 7 ? 0.03 : 0.012)) * (h % 2 ? 0.2 : 0.3); }); }
  }
  // two sung notes: the bits worth scratching
  for (const [at, note, len] of [[7.0, 65, 0.8], [15.0, 67, 0.9]]) {
    const f = hz(note - 12), near = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
    const lift = Array.from({ length: 22 }, (_, k) => { const x = (k + 1) * f; return near(x, 760, 190) + 0.6 * near(x, 1180, 210) + 0.3 * near(x, 2600, 330) + 0.03; });
    add(at * beat, len * beat, (t) => { let v = 0; const ph = TAU * (f * t + 0.012 * f * Math.sin(t * 33) / 33); for (let k = 0; k < 22; k++) v += Math.sin(ph * (k + 1)) * lift[k]; return v * 0.13 * Math.min(1, t / 0.03) * Math.min(1, (len * beat - t) / 0.12); });
  }
  let warm = 0;
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { if (k === 0) { warm += (d[i] - warm) * 0.75; if (i > n - 400) continue; } else { const crackle = Math.random() < 5 / PRESS_RATE ? noise() * 0.35 : 0; d[i] = Math.tanh(d[i] * 1.25) * 0.8 + noise() * 0.006 + crackle; } }
  return (pressed = d);
}

const PLAYER = `class R extends AudioWorkletProcessor{constructor(){super();this.p=0;this.v=0;this.t=0;this.g=0;this.w=0;this.port.onmessage=e=>{const m=e.data;if(m.l){this.l=m.l;this.r=m.r;this.k=m.rate/sampleRate;this.o=m.loop;this.p=0;this.g=0}if(m.at!=null){this.p=Math.max(0,m.at*this.k*sampleRate);this.g=0}if(m.speed!=null)this.t=m.speed;if(m.gain!=null)this.w=m.gain}}
process(_,o){const l=this.l,r=this.r,L=o[0][0],R=o[0][1]||L;if(!l)return true;const n=l.length,k=this.k;for(let i=0;i<L.length;i++){this.v+=(this.t-this.v)*.0035;this.p+=this.v*k;let w=this.w;if(this.o){if(this.p>=n)this.p-=n;else if(this.p<0)this.p+=n}else if(this.p>=n-2){this.p=n-2;w=0}else if(this.p<0){this.p=0;w=0}this.g+=(w-this.g)*.004;const q=this.p|0,f=this.p-q,j=q+1<n?q+1:0,s=this.g*Math.min(1,Math.abs(this.v)*2.2);L[i]=(l[q]*(1-f)+l[j]*f)*s;R[i]=(r[q]*(1-f)+r[j]*f)*s}return true}}registerProcessor("zt-record",R)`;
let record: AudioWorkletNode | null = null, pressing: Promise<void> | null = null;
/** a real song, ready to go on the record */
export type Song = { l: Float32Array; r: Float32Array; rate: number; seconds: number; level: number };
let song: Song | null = null, cueAt = 0;
export async function loadSong(src: string): Promise<Song> {
  const res = await fetch(src);
  if (!res.ok) throw new Error("clip " + res.status);
  const b = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(await res.arrayBuffer()), l = b.getChannelData(0), r = b.numberOfChannels > 1 ? b.getChannelData(1) : l;
  let sum = 0;
  for (let i = 0; i < l.length; i += 16) sum += l[i] * l[i];
  // quiet old songs and loud new ones come out about the same
  return { l, r, rate: b.sampleRate, seconds: b.duration, level: Math.max(0.35, Math.min(1.5, 0.15 / (Math.sqrt((sum * 16) / l.length) || 1))) };
}
const press = (n: AudioWorkletNode) => {
  if (song) n.port.postMessage({ l: song.l, r: song.r, rate: song.rate, loop: false, at: cueAt });
  else { const d = pressRecord(); n.port.postMessage({ l: d, r: d, rate: PRESS_RATE, loop: true }); }
};
/** puts a song on the record. null = the beat made for this site */
export function cutRecord(s: Song | null) { song = s; cueAt = 0; if (record) press(record); }
/** drops the needle this many seconds into the song */
export function cueRecord(seconds: number) { cueAt = seconds; if (song) record?.port.postMessage({ at: seconds }); }

/** speed: 1 = normal, minus = backwards. gain 0 = needle up. False if this browser can't. */
export function spinRecord(speed: number, gain: number) {
  if (!record && gain <= 0) return true;
  const a = audio();
  if (!a) { record?.port.postMessage({ gain: 0 }); return true; }
  if (!a.c.audioWorklet) return false;
  if (!record) {
    pressing ??= (async () => {
      const url = URL.createObjectURL(new Blob([PLAYER], { type: "text/javascript" }));
      await a.c.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(a.c, "zt-record", { numberOfInputs: 0, outputChannelCount: [2] });
      press(node);
      node.connect(a.to);
      record = node;
    })().catch(() => {});
    return true;
  }
  record.port.postMessage({ speed, gain: gain * (song?.level ?? 1) });
  return true;
}
