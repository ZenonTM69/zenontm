// The pint. The beer is thousands of drops of simulated liquid (lib/fluid.ts); this file holds the
// glass, runs the tap, and draws it all on the graphics card: beer, head, bubbles, the lacing the
// head leaves behind, and the cold droplets on the outside of the glass.
// Beer that leaves the glass runs over the letters and the button on the page, and floods the floor.
// Let go of the glass up in the air and it falls and smashes; a new one gets slid along the bar.
import { shatter, type Shard } from "./shards";
import { createFluid, type Box, type Vessel } from "./fluid";

export type PintEvents = {
  empty: () => void;
  pour: (level: number) => void; // 0 to 1 while the tap runs, -1 when it stops
  down: (hard: number) => void;
  drip: () => void;
  slosh: (hard: number) => void;
  tap: (open: boolean) => void;
  smash: (hard: number) => void;
  bit: (hard: number) => void; // a piece of glass lands
  slide: () => void; // the next glass is on its way
};

const QUAD = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const DROPS_V = `#version 300 es
in vec2 p; in vec2 info; uniform vec2 view; uniform float size; out vec2 kind;
void main() { gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.); gl_PointSize = size; kind = info; }`;
const DROPS_F = `#version 300 es
precision mediump float; in vec2 kind; uniform float gain; out vec4 o;
void main() { vec2 d = gl_PointCoord * 2. - 1.; float r = max(0., 1. - dot(d, d)); r *= r * gain; o = kind.x > .5 ? vec4(0., 0., r, r * kind.y) : vec4(r, r * kind.y, 0., 0.); }`;
const LOOK = `#version 300 es
precision highp float;
uniform sampler2D den, lace; uniform vec2 view, at; uniform float px, tilt, tall, wall, base, gap, gain, time, cold, level, shelf;
out vec4 o;
const float LINE = .95;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.7)); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// distance to the nearest bubble wall in a froth
vec2 froth(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = g + hash2(i + g) - f; float d = dot(c, c); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(sqrt(a), sqrt(b) - sqrt(a)); }
float wide(float h) { float t = h / tall, q = (t - .8) / .075; return tall * (mix(.196, .25, t) + .02 * exp(-q * q)); }
vec4 den4(vec2 p) { return texture(den, vec2(p.x / view.x, 1. - p.y / view.y)) / gain; }
void over(inout vec4 c, vec3 rgb, float a) { a = clamp(a, 0., 1.); c = vec4(rgb * a, a) + c * (1. - a); }
float band(float x, float a, float b, float soft) { return smoothstep(a - soft, a + soft, x) * (1. - smoothstep(b - soft, b + soft, x)); }

// beads of water: xyz = which way the surface faces, w = how much is there
vec4 beads(vec2 p, float cell, float few) {
  vec2 i = floor(p / cell), f = fract(p / cell); float r = hash(i + 3.1);
  if (r > few) return vec4(0.);
  vec2 c = .28 + .44 * hash2(i); float size = .08 + .2 * hash(i + 9.4);
  vec2 d = (f - c) / size; d.y *= .86; float q = dot(d, d);
  return vec4(d, sqrt(max(0., 1. - q)), smoothstep(1.05, .8, q));
}
float bubbles(vec2 p, float cell, float speed, float few) {
  float col = floor(p.x / cell); float r = hash(vec2(col, 2.7));
  float y = p.y - time * speed * (.7 + .6 * r); vec2 i = vec2(col, floor(y / (cell * 1.7)));
  if (hash(i + 5.) > few) return 0.;
  vec2 c = vec2((col + .5 + .3 * sin(y * .01 + time * 1.3 + r * 40.)) * cell, (i.y + .2 + .6 * hash(i)) * cell * 1.7);
  float d = length(vec2(p.x, y) - c), R = cell * (.06 + .1 * hash(i + 1.));
  return smoothstep(R + .7, R - .7, d) * (.35 + .65 * smoothstep(R * .35, R, d)) + .8 * smoothstep(R * .4, 0., length(vec2(p.x, y) - c - vec2(-.35, .35) * R));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, view.y * px - gl_FragCoord.y) / px;
  vec4 D = den4(p), col = vec4(0.);
  float c = cos(tilt), s = sin(tilt), aa = .7 / px + .35;
  vec2 d = p - at; float lx = d.x * c + d.y * s, up = d.x * s - d.y * c;
  bool near = abs(lx) < tall * .4 && up > -base - 40. && up < tall + 30.;

  // the shadow on the bar, with a bit of light coming through the beer
  if (abs(p.y - shelf) < 26.) {
    float away = clamp((shelf - at.y - base) / 260., 0., 1.); vec2 e = vec2((p.x - at.x) / (tall * .27), (p.y - shelf - 3.) / 7.);
    over(col, vec3(0.), .5 * (1. - away) * smoothstep(1., .2, length(e)) * step(shelf, p.y));
    vec2 g = vec2((p.x - at.x - tall * .1) / (tall * .16), (p.y - shelf - 4.) / 5.);
    over(col, vec3(1., .72, .2), .75 * level * (1. - away) * smoothstep(1., 0., length(g)) * step(shelf, p.y));
  }

  float inside = 0.;
  if (near) {
    float h = clamp(up, 0., tall), w = wide(h), W = w + wall, u = lx / w, round = sqrt(max(0., 1. - u * u));
    float eIn = min(w - abs(lx), up), foot = 1. - smoothstep(-base, -base + 12., up); W -= foot * foot * 7.;
    float shape = smoothstep(-aa, aa, W - abs(lx)) * smoothstep(-base - aa, -base + aa, up) * smoothstep(tall + aa, tall - aa, up);
    inside = smoothstep(-aa, aa, eIn) * smoothstep(tall + 2., tall - 1., up);
    float rimY = (up - tall) / (tall * .02), rimX = lx / (wide(tall) + wall * .5), rim = length(vec2(rimX, rimY)), ry = max(fwidth(rim), .001);

    // the back of the glass
    over(col, vec3(.95, .98, 1.), .16 * shape);
    over(col, vec3(.10, .13, .17), .5 * smoothstep(2. * ry, 0., abs(rim - 1.)) * step(tall, up));

    if (inside > 0.) {
      // what the head leaves on the sides
      vec2 ft = froth(vec2(lx * .11 + 40., up * .075)); float left = texture(lace, vec2(u * .5 + .5, up / tall)).r;
      float web = smoothstep(.30, .0, ft.y) * .55 * smoothstep(.25, .7, noise(vec2(lx, up) * .06 + 5.)) + .55 * smoothstep(.35, .85, noise(vec2(lx * .5, up) * .07));
      over(col, vec3(1., .975, .9), left * web * .8 * inside);

      // look slightly inwards, so the beer always reaches the glass
      float tx = lx * (1. - gap * 1.5 / w), tu = max(up, gap * 1.5); vec2 q = at + vec2(tx * c + tu * s, tx * s - tu * c);
      vec4 B = den4(q); float dens = B.b + B.r * smoothstep(tall - 30., tall - 4., up), cream = (B.a + B.g * step(tall - 30., up)) / max(dens, .01);
      float wet = smoothstep(LINE - .1, LINE + .1, dens) * inside;
      if (wet > 0.) {
        float t = up / tall, r = pow(round, .75);
        vec3 beer = mix(vec3(.50, .17, .0), mix(vec3(.93, .50, .03), vec3(1., .74, .17), smoothstep(-.1, .9, t + .25 * u)), r);
        beer += vec3(.30, .20, .06) * exp(-pow((u - .34) * 4.2, 2.)) * (.5 + .5 * t); // light bending through
        beer += vec3(.20, .12, .02) * exp(-pow((u + .5) * 7., 2.));
        beer *= mix(.80, 1.06, smoothstep(0., .3, t));
        float shaft = noise(vec2(lx * .035 + sin(up * .006 + time * .25) * .8, up * .004 - time * .05)); beer *= .94 + .12 * shaft;
        float fizz = bubbles(vec2(lx, up), 15., 62., .5) + .8 * bubbles(vec2(lx + 7., up), 9., 40., .4) + .7 * bubbles(vec2(lx + 99., up), 24., 88., .32);
        beer += vec3(1., .9, .62) * fizz * .5 * r;
        vec2 f1 = froth(vec2(lx, up) * .2), f2 = froth(vec2(lx, up) * .5 + 9.); float big = step(.72, noise(vec2(lx, up) * .09 + 30.));
        float body = 1. - .045 * smoothstep(.25, .0, f2.y) - .07 * big * smoothstep(.2, .0, f1.y) + .05 * smoothstep(.3, .0, length(f2.x)) + .09 * (noise(vec2(lx, up) * .035) - .5);
        vec3 head = mix(vec3(.80, .66, .42), vec3(1., .965, .875), smoothstep(.0, .75, round)) * body;
        float isFoam = smoothstep(.30, .56, cream + .10 * (noise(vec2(lx, up) * .12) - .5));
        head = mix(head * vec3(1., .86, .58), head, smoothstep(.45, .85, cream)); // goes golden where it meets the beer
        vec3 inGlass = mix(beer, head, isFoam);
        // a bright edge along the top of the liquid
        inGlass += vec3(.25, .22, .15) * smoothstep(LINE + .7, LINE, dens) * (1. - isFoam) * .6;
        over(col, inGlass, wet * mix(.965, 1., isFoam));
      }
    }

    // the glass itself: thick at the foot, bright and dark lines where it bends the light
    float e = W - abs(lx), inWall = shape * (1. - smoothstep(-aa, aa, eIn));
    vec3 amber = vec3(.92, .52, .08);
    if (up < 0. && shape > 0.) {
      float b = -up / base, uu = lx / W; vec3 thick = mix(vec3(.90, .95, .98), mix(vec3(1., .80, .34), amber, b * .7), min(1., level * 3.) * (.85 - .45 * abs(uu)));
      thick *= .80 + .34 * exp(-pow((b - .32) * 5., 2.)) + .26 * exp(-pow((uu + .45) * 5., 2.)) - .34 * exp(-pow((b - .78) * 6., 2.)) * (1. - uu * uu);
      over(col, thick, .84 * shape);
      over(col, vec3(1.), .8 * shape * band(b, .16, .24, .04) * band(uu, -.72, -.2, .1));
      over(col, vec3(.12, .10, .08), .5 * shape * smoothstep(2.4, 0., abs(up + 1.)) * (1. - .5 * uu * uu));
    } else {
      over(col, mix(vec3(.88, .94, .97), amber, min(1., level * 2.) * step(up / tall, level + .02) * .5), .55 * inWall);
      over(col, vec3(1.), .75 * inWall * exp(-pow((e - wall * .62) / 1.3, 2.)));
    }
    over(col, vec3(.07, .09, .12), shape * (.82 * smoothstep(2.6, .4, e) + .30 * exp(-pow((e - wall) / 1.2, 2.)) * step(0., up)));
    over(col, vec3(.07, .09, .12), .7 * shape * smoothstep(2.6, .4, up + base));

    // cold droplets on the outside
    if (cold > .01 && shape > .5 && up > -base * .3) {
      float reach = cold * smoothstep(level + .06, level - .12, up / tall) * smoothstep(0., .12, e / W);
      vec2 g = vec2(asin(clamp(lx / W, -1., 1.)) * W, up);
      vec4 w1 = beads(g, 19., .55 * reach), w2 = beads(g + 31., 10., .6 * reach), w3 = beads(g + 77., 5.5, .5 * reach);
      vec4 k = w1.w > 0. ? w1 : w2.w > 0. ? w2 : w3;
      if (k.w > 0.) {
        vec3 L = normalize(vec3(-.5, .6, .62)); float lit = dot(k.xyz, L);
        over(col, vec3(1., .95, .85), k.w * .30 * smoothstep(.1, -.7, k.y + k.x * -.4));
        over(col, vec3(.18, .08, .0), k.w * .38 * smoothstep(.15, .95, k.y - k.x * .5) );
        over(col, vec3(1.), k.w * smoothstep(.90, .985, lit));
      }
      over(col, vec3(.95, .97, 1.), .10 * reach * noise(g * .09)); // misted up
    }

    // the window's reflection, and the front of the rim
    float tt = up / tall, tallBand = band(tt, .05, .74, .03);
    over(col, vec3(1.), shape * tallBand * (.50 * band(u, -.80, -.63, .025) + .26 * band(u, -.575, -.545, .012)) * (1. - .7 * band(tt, .40, .415, .004)));
    over(col, vec3(1.), shape * band(tt, .10, .92, .04) * .30 * band(u, .74, .80, .02));
    over(col, vec3(1.), shape * .5 * exp(-pow((tt - .81) * 26., 2.)) * band(u, -.86, -.5, .06));
    float front = step(up, tall) * step(.0, 1.06 - abs(rimX));
    over(col, vec3(1.), front * .85 * smoothstep(5. * ry, 1. * ry, abs(rim - 1.)));
    over(col, vec3(.07, .09, .12), front * .75 * smoothstep(1.6 * ry, .3 * ry, abs(rim - 1.06)));
  }

  // beer on the loose
  float out1 = smoothstep(LINE - .09, LINE + .09, D.r) * (1. - inside);
  if (out1 > 0.) {
    float k = 2.2; vec2 g = vec2(den4(p + vec2(k, 0)).r - den4(p - vec2(k, 0)).r, den4(p + vec2(0, k)).r - den4(p - vec2(0, k)).r);
    float deep = smoothstep(LINE, LINE + 3., D.r); vec3 n = normalize(vec3(-g * 1.5, .55 + deep * 1.6)), L = normalize(vec3(-.45, -.7, .55));
    float slope = length(n.xy), lit = max(0., dot(n, L));
    vec3 beer = mix(vec3(1., .80, .30), vec3(.98, .62, .07), deep);
    beer = mix(beer, vec3(.66, .30, .01), .75 * smoothstep(.45, .95, slope) * smoothstep(-.3, .6, n.y)); // dark where it curves away
    beer += vec3(.35, .27, .10) * smoothstep(.4, .9, slope) * smoothstep(.1, -.7, n.y); // light catching the top
    beer *= .94 + .12 * noise(p * .018 + vec2(time * .1, 0.));
    beer += vec3(1., .85, .5) * bubbles(vec2(p.x, -p.y), 17., 26., .3) * .3 * deep;
    float cream = D.g / max(D.r, .01), sud = smoothstep(.25, .6, cream + .16 * (noise(p * .15) - .5));
    vec2 f = froth(p * .42); beer = mix(beer, vec3(1., .965, .885) * (1. - .06 * smoothstep(.25, 0., f.y)) * (.80 + .22 * lit), sud);
    beer += vec3(1., .98, .92) * smoothstep(.93, .985, dot(reflect(-L, n), vec3(0, 0, 1))) * .9;
    over(col, beer, out1 * mix(.80, .93, max(deep, sud)));
  }
  o = col;
}`;

const TALLEST = 0.905; // how much of the spot's height is the inside of the glass
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const LW = 40, LH = 72; // the lacing is remembered on a small grid

export function createPint(canvas: HTMLCanvasElement, section: HTMLElement, spot: HTMLElement, hit: HTMLElement, bits: HTMLCanvasElement, hand: HTMLElement, on: PintEvents) {
  const c2 = bits.getContext("2d");
  const g = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!g) return null;
  const make = (vs: string, fs: string) => {
    const p = g.createProgram()!;
    for (const [t, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) {
      const s = g.createShader(t)!;
      g.shaderSource(s, src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.warn("pint:", g.getShaderInfoLog(s));
      g.attachShader(p, s);
    }
    g.linkProgram(p);
    return g.getProgramParameter(p, g.LINK_STATUS) ? p : null;
  };
  const drops = make(DROPS_V, DROPS_F), look = make(QUAD, LOOK);
  if (!drops || !look) return null;
  const soft = Boolean(g.getExtension("EXT_color_buffer_half_float") || g.getExtension("EXT_color_buffer_float"));
  const gain = soft ? 1 : 0.11; // without fine-grained textures, squeeze it into 256 steps
  const U = (p: WebGLProgram, n: string) => g.getUniformLocation(p, n);
  const du = { view: U(drops, "view"), size: U(drops, "size"), gain: U(drops, "gain") };
  const names = ["den", "lace", "view", "at", "px", "tilt", "tall", "wall", "base", "gap", "gain", "time", "cold", "level", "shelf"] as const;
  const lu = Object.fromEntries(names.map((n) => [n, U(look, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;

  const small = innerWidth < 760, FULL = small ? 1000 : 1700, MAX = Math.round(FULL * 1.75);
  const posBuf = g.createBuffer(), infoBuf = g.createBuffer(), quad = g.createBuffer();
  const pos = new Float32Array(MAX * 2), info = new Float32Array(MAX * 2);
  const va = g.createVertexArray(), qa = g.createVertexArray();
  g.bindVertexArray(va);
  for (const [b, n, data] of [[posBuf, "p", pos], [infoBuf, "info", info]] as const) {
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
    const l = g.getAttribLocation(drops, n);
    g.enableVertexAttribArray(l);
    g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
  }
  g.bindVertexArray(qa);
  g.bindBuffer(g.ARRAY_BUFFER, quad);
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const ql = g.getAttribLocation(look, "p");
  g.enableVertexAttribArray(ql);
  g.vertexAttribPointer(ql, 2, g.FLOAT, false, 0, 0);
  const texture = () => {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  };
  const den = texture(), lace = texture(), fbo = g.createFramebuffer();
  const lacing = new Uint8Array(LW * LH);

  // ---- the glass can break ----
  let shards: Shard[] = [], loose = false, gone = 0, sliding = 0, tinkled = 0, bare = false, wiped = true, ground = 1e9;
  let clear: Box[] = []; // what the glass was already in front of when it was let go
  // ---- sizes ----
  let W = 0, H = 0, px = 1, dw = 1, dh = 1, homeX = 0, homeY = 0, tall = 1, spoutY = 0;
  let fluid = createFluid(MAX, 6);
  const glass: Vessel = { x: 0, y: 0, a: 0, tall: 1, wall: 6, base: 20, wide: (h) => { const t = h / glass.tall, q = (t - 0.8) / 0.075; return glass.tall * (0.196 + 0.054 * t + 0.02 * Math.exp(-q * q)); } };
  let was = { ...glass };
  // the middle of the glass: where the hand is
  let mx = 0, my = 0, mvx = 0, mvy = 0, a = 0, va2 = 0;
  const words: Box[] = [];
  const button = section.querySelector<HTMLElement>("a");
  const tapEl = section.querySelector<HTMLElement>(".tap");
  let lastTap = "";
  const bar = section.querySelector<HTMLElement>(".pint-bar");

  const place = () => {
    glass.a = a;
    glass.x = mx - Math.sin(a) * tall * 0.5;
    glass.y = my + Math.cos(a) * tall * 0.5;
  };
  const boxOf = (r: DOMRect, s: DOMRect): Box => ({ l: r.left - s.left, t: r.top - s.top, r: r.right - s.left, b: r.bottom - s.top });
  /** every letter of the heading is something for the beer to land on */
  const readWords = () => {
    words.length = 0;
    const s = section.getBoundingClientRect(), h2 = section.querySelector("h2"), c = document.createElement("canvas").getContext("2d");
    if (bar) words.push(boxOf(bar.getBoundingClientRect(), s));
    if (!h2 || !c) return;
    const css = getComputedStyle(h2), range = document.createRange(), node = h2.firstChild as Text | null;
    c.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    if (node?.nodeType !== 3) return;
    for (let i = 0; i < node.data.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(), m = c.measureText(node.data[i]);
      const line = r.top + r.height / 2 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
      words.push({ l: r.left - s.left + 1, r: r.right - s.left - 1, t: line - m.actualBoundingBoxAscent - s.top, b: line + m.actualBoundingBoxDescent - s.top });
    }
  };
  const size = () => {
    const s = section.getBoundingClientRect(), r = spot.getBoundingClientRect(), w = Math.round(section.clientWidth), h = Math.round(section.clientHeight);
    const same = w === W && h === H && Math.abs(r.left - s.left + r.width / 2 - homeX) < 1;
    if (!same) {
      W = w; H = h;
      px = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H)));
      canvas.width = Math.round(W * px);
      canvas.height = Math.round(H * px);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      bits.width = canvas.width;
      bits.height = canvas.height;
      bits.style.width = `${W}px`;
      bits.style.height = `${H}px`;
      shards = []; loose = false; gone = sliding = 0;
      dw = Math.ceil(W / 2);
      dh = Math.ceil(H / 2);
      g.bindTexture(g.TEXTURE_2D, den);
      if (soft) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, dw, dh, 0, g.RGBA, g.HALF_FLOAT, null);
      else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, dw, dh, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.bindFramebuffer(g.FRAMEBUFFER, fbo);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, den, 0);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      tall = glass.tall = r.height * TALLEST;
      glass.wall = tall * 0.0155;
      glass.base = r.height - tall;
      let area = 0;
      for (let k = 0; k < tall; k++) area += 2 * glass.wide(k);
      fluid = createFluid(MAX, Math.sqrt((area * 0.985) / FULL / 0.866));
      fluid.resize(W, H);
      homeX = r.left - s.left + r.width / 2;
      homeY = r.top - s.top + tall / 2;
      spoutY = r.top - s.top - tall * 0.055;
      mx = homeX; my = homeY; a = mvx = mvy = va2 = 0;
      place();
      was = { ...glass };
      lacing.fill(0);
      if (poured) fill();
    }
    readWords();
  };
  /** no pouring: it's just full */
  const fill = () => {
    fluid.clear();
    const s = fluid.gap;
    for (let row = 0, up = s * 0.5; up < tall * 0.94 && fluid.n < FULL; row++, up += s * 0.866) for (let q = -glass.wide(up) + s * (row % 2 ? 1 : 0.5); q < glass.wide(up) - s * 0.4; q += s) fluid.add(homeX + q, glass.y - up, 0, 0, up > tall * 0.8 ? 1 : 0, true);
    full = true;
  };

  // ---- what's going on ----
  let held: { x: number; y: number; dx: number; dy: number } | null = null;
  let poured = false, full = false, auto = false, handle = false, open = 0, owed = 0, row = 0, cold = 0, level = 0, inside = 0, empty = 0, resting = 0;
  let lean = 0, leanTo = 0, raf = 0, last = 0, spare = 0, seen = false, dead = false, t0 = 0, sloshed = 0, dripped = 0, cost = 0.5, falling = false, skip = 0;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const measure = () => {
    inside = 0;
    let high = 0;
    const c = Math.cos(glass.a), s = Math.sin(glass.a), seenAt = new Uint8Array(LW * LH);
    for (let i = 0; i < fluid.n; i++) {
      if (fluid.where[i] !== 1) continue;
      inside++;
      const dx = fluid.x[i] - glass.x, dy = fluid.y[i] - glass.y, up = dx * s - dy * c, lx = dx * c + dy * s;
      high += up;
      const col = clamp(((lx / glass.wide(up)) * 0.5 + 0.5) * LW, 0, LW - 1) | 0, row = clamp((up / tall) * LH, 0, LH - 1) | 0, k = row * LW + col;
      if (fluid.foam[i] > 0.5) { if (lacing[k] < 235) lacing[k] += 20; seenAt[k] = 2; } else if (!seenAt[k]) seenAt[k] = 1;
    }
    level += ((inside ? (high / inside) * 2 / tall : 0) - level) * 0.12;
    for (let k = 0; k < LW * LH; k++) if (seenAt[k] === 1) lacing[k] = Math.max(0, lacing[k] - 60); else if (lacing[k] > 90 && Math.random() < 0.02) lacing[k]--; // beer washes it off
  };

  /** where the edge of the glass is: the rim, the middle and the foot, both sides */
  const edge = () => {
    const c = Math.cos(a), s = Math.sin(a);
    return [tall, tall * 0.8, tall * 0.4, 0, -glass.base].flatMap((up) => [-1, 1].map((k) => { const lx = k * (glass.wide(Math.max(0, up)) + glass.wall); return { x: glass.x + lx * c + up * s, y: glass.y + lx * s - up * c }; }));
  };
  const has = (b: Box, p: { x: number; y: number }) => p.x > b.l && p.x < b.r && p.y > b.t && p.y < b.b;
  const things = () => { const b = button && boxOf(button.getBoundingClientRect(), section.getBoundingClientRect()); return b && b.t < H ? [...words, b] : words; };
  const away = () => { glass.x = -1e5; glass.y = 1e5; glass.a = 0; was = { ...glass }; hit.style.pointerEvents = "none"; };

  const breakIt = (x: number, y: number, speed: number) => {
    const pose = { ...glass }, c = Math.cos(a), s = Math.sin(a);
    // a picture of the empty glass, standing up straight, to cut the pieces out of
    const pad = tall * 0.06, pw = tall * 0.62, ph = tall + glass.base + pad * 2, pic = document.createElement("canvas");
    pic.width = Math.ceil(pw * px); pic.height = Math.ceil(ph * px);
    glass.x = W / 2; glass.y = H / 2 + tall / 2; glass.a = 0;
    const lv = level; level = 0; bare = true; draw(); bare = false; level = lv;
    pic.getContext("2d")!.drawImage(canvas, (W / 2 - pw / 2) * px, (glass.y - tall - pad) * px, pic.width, pic.height, 0, 0, pic.width, pic.height);
    Object.assign(glass, pose);
    const dx = x - glass.x, dy = y - glass.y, hx = dx * c + dy * s, hy = dx * s - dy * c;
    shards = shatter({ outline: (up) => glass.wide(clamp(up, 0, tall)) + glass.wall, tall, base: glass.base, hx, hy, pic, left: -pw / 2, top: tall + pad, scale: px, pieces: small ? 34 : 58 });
    for (const k of shards) {
      const wx = k.cx * c + k.cy * s, wy = k.cx * s - k.cy * c; // from the glass to the page
      k.x = glass.x + wx; k.y = glass.y + wy; k.a = a;
      const ox = k.x - x, oy = k.y - y, d = Math.hypot(ox, oy) || 1, kick = (0.25 + Math.random() * 0.75) * speed * 0.42 * Math.exp(-d / (tall * 0.7));
      k.vx = mvx * 0.35 + (ox / d) * kick + (Math.random() - 0.5) * 160;
      k.vy = -Math.abs(mvy) * 0.12 + (oy / d) * kick - Math.random() * 190;
      k.va = (Math.random() - 0.5) * (k.r > tall * 0.08 ? 6 : 22); k.vf = (Math.random() - 0.5) * 15;
    }
    for (let i = 0; i < fluid.n; i++) if (fluid.where[i] === 1) {
      const ox = fluid.x[i] - x, oy = fluid.y[i] - y, d = Math.hypot(ox, oy) || 1, kick = Math.random() * speed * 0.55 * Math.exp(-d / (tall * 0.5));
      fluid.where[i] = 0;
      fluid.vx[i] = fluid.vx[i] * 0.5 + (ox / d) * kick;
      fluid.vy[i] = fluid.vy[i] * 0.3 + (oy / d) * kick - Math.random() * speed * 0.16;
      if (Math.random() < 0.3) fluid.foam[i] = 0.9;
    }
    loose = falling = full = auto = false;
    gone = 1.9; empty = 0; cold = 0; level = 0;
    lacing.fill(0);
    mvx = mvy = va2 = a = 0;
    away();
    if (!handle) { on.pour(-1); on.tap(false); }
    on.smash(clamp(speed / 1500, 0.3, 1));
  };

  /** the pieces: they fall, bounce off the words, and lie there for a bit */
  const tumble = (dt: number, boxes: Box[]) => {
    const now = performance.now();
    for (const k of shards) {
      k.age += dt;
      if (k.still > 0.3) continue;
      const vy0 = k.vy;
      k.vy += tall * 5.4 * dt; k.vx *= 1 - 0.3 * dt;
      k.x += k.vx * dt; k.y += k.vy * dt; k.a += k.va * dt; k.f += k.vf * dt;
      const rest = k.r * 0.45;
      let down = false;
      if (k.y > ground - rest) { k.y = ground - rest; down = true; }
      else for (const b of boxes) {
        if (k.x < b.l - 2 || k.x > b.r + 2 || k.y < b.t - rest || k.y > b.b) continue;
        if (k.y - vy0 * dt * 2 < b.t + rest) { k.y = b.t - rest; down = true; }
        else if (k.age > 0.12) { const l = k.x - b.l < b.r - k.x; k.x = l ? b.l - 2 : b.r + 2; k.vx = (l ? -1 : 1) * Math.abs(k.vx) * 0.4; }
        break;
      }
      if (k.x < 4 || k.x > W - 4) { k.x = clamp(k.x, 4, W - 4); k.vx *= -0.4; }
      if (down) {
        if (k.vy > 170) { if (now - tinkled > 34) { tinkled = now; on.bit(k.vy / 1500); } k.vy *= -(0.16 + Math.random() * 0.18); k.vx = k.vx * 0.62 + (Math.random() - 0.5) * 70; k.va = k.va * 0.5 + (Math.random() - 0.5) * 7; k.vf *= 0.5; k.still = 0; }
        else { k.vy = 0; k.vx *= 1 - Math.min(1, 9 * dt); k.va *= 1 - Math.min(1, 14 * dt); k.vf = 0; k.f += (Math.round(k.f / Math.PI) * Math.PI - k.f) * Math.min(1, dt * 12); if (Math.abs(k.vx) < 14) k.still += dt; }
      }
    }
    shards = shards.filter((k) => k.age < k.life);
  };

  const drawBits = () => {
    if (!c2 || (!shards.length && wiped)) return;
    c2.setTransform(1, 0, 0, 1, 0, 0);
    c2.clearRect(0, 0, bits.width, bits.height);
    wiped = !shards.length;
    for (const k of shards) {
      const turn = Math.cos(k.f), thin = Math.abs(turn) < 0.09 ? 0.09 : turn;
      c2.setTransform(px, 0, 0, px, k.x * px, k.y * px);
      c2.rotate(k.a);
      c2.scale(thin, 1);
      c2.globalAlpha = clamp((k.life - k.age) / 0.8, 0, 1);
      c2.save();
      c2.clip(k.shape);
      c2.drawImage(k.pic, k.ix, k.iy, k.pic.width / px, k.pic.height / px);
      c2.fillStyle = `rgba(240,250,255,${(0.10 + 0.55 * Math.pow(Math.abs(Math.sin(k.f + 0.5)), 6)).toFixed(3)})`;
      c2.fill(k.shape);
      c2.restore();
      c2.lineJoin = "round";
      c2.strokeStyle = "rgba(20,28,38,.55)"; c2.lineWidth = 2.2; c2.stroke(k.shape);
      c2.strokeStyle = "rgba(255,255,255,.92)"; c2.lineWidth = 1; c2.stroke(k.shape);
    }
    c2.globalAlpha = 1;
  };

  const run = (steps: number) => {
    const dt = steps / 240;
    was = { ...glass };
    const boxes = loose || shards.length ? things() : words;
    if (shards.length) tumble(dt, boxes);
    // ---- the glass ----
    if (gone > 0) {
      gone -= dt;
      if (gone <= 0) { gone = 0; sliding = 1e-4; mx = -tall * 0.4; my = homeY; mvx = mvy = a = va2 = 0; place(); was = { ...glass }; on.slide(); }
    } else if (sliding > 0) {
      // somebody slides you a new one
      sliding += dt;
      const t = Math.min(1, sliding / 1.05), from = -tall * 0.4, to = from + (homeX - from) * (1 - Math.pow(1 - t, 2.6));
      mvx = (to - mx) / dt; mx = to; a = -0.035 * Math.sin(Math.min(1, t * 1.15) * Math.PI) * (1 - t);
      const nose = mx + tall * 0.24, top = homeY + tall / 2 + glass.base;
      if (t < 1) for (const k of shards) if (k.x < nose && k.x > mx - tall && k.y > top - tall * 0.5 && k.y < top + 2) { k.x = nose; k.vx = mvx * (0.7 + Math.random() * 0.5) + 60; k.vy = Math.min(k.vy, -Math.random() * 130); k.still = 0; }
      if (t >= 1) { mx = homeX; mvx = 0; a = 0; hit.style.pointerEvents = ""; }
      const pull = clamp((sliding - 1.2) / 0.55, 0, 1), back = pull * pull * (homeX + tall * 0.6);
      hand.style.transform = `translateX(${(mx - homeX - back).toFixed(1)}px)`;
      hand.style.visibility = "visible";
      if (sliding > 1.8) { sliding = 0; hand.style.visibility = "hidden"; if (!held) { auto = true; on.tap(true); } }
    }
    if (gone > 0) { /* nothing to hold */ }
    else if (sliding > 0 && !held) { /* already moved */ }
    else if (loose) {
      mvy += tall * 5.7 * dt;
      va2 += (Math.sign(a) || (mvx > 0 ? 1 : -1)) * 5 * dt;
      if ((mx < tall * 0.15 && mvx < 0) || (mx > W - tall * 0.15 && mvx > 0)) mvx *= -0.3;
      mx += mvx * dt; my += mvy * dt; a += va2 * dt;
      place();
      for (const p of edge()) if (p.y > ground - 2 || boxes.some((b) => !clear.some((k) => k.t === b.t && k.l === b.l) && has(b, p))) { breakIt(p.x, Math.min(p.y, ground - 2), Math.hypot(mvx, mvy)); break; }
    } else if (held) {
      falling = true;
      const reach = Math.min(150, W * 0.15), over = held.dx - clamp(held.dx, -reach, reach), room = Math.min(330, W * 0.33);
      const tx = clamp(homeX + held.dx, tall * 0.2, W - tall * (small ? 0.5 : 0.2)), ty = clamp(homeY + held.dy, tall * 0.35, homeY + 0);
      mvx += ((tx - mx) * 420 - mvx * 34) * dt;
      mvy += ((ty - my) * 420 - mvy * 34) * dt;
      const aim = clamp((over / room) * 2.3, -2.5, 2.5) + clamp(mvx * 0.00016, -0.16, 0.16);
      va2 += ((aim - a) * 130 - va2 * 19) * dt;
    } else {
      mvx += ((homeX - mx) * 130 - mvx * 20) * dt;
      va2 += (-a * 170 - va2 * 22) * dt;
      const off = Math.abs(homeX - mx) + Math.abs(a) * 200;
      if (off > 40 && my < homeY) mvy += ((homeY - 40 - my) * 60 - mvy * 12) * dt; // back over its spot first
      else mvy += 2600 * dt;
    }
    if (!loose && !gone && (!sliding || held)) { mx += mvx * dt; my += mvy * dt; a += va2 * dt; }
    if (!held && !loose && !gone && !sliding && my >= homeY) {
      if (falling && mvy > 30) { on.down(clamp(mvy / 900, 0.1, 1)); if (mvy < 140) falling = false; }
      my = homeY;
      mvy = mvy > 140 ? -mvy * 0.16 : 0;
    }
    if (!gone) place();
    // ---- the tap ----
    const want = auto || handle;
    open += ((want ? 1 : 0) - open) * Math.min(1, dt * 14);
    if (want && open > 0.35) {
      // laid down in neat rows: drops made on top of each other would burst apart
      const speed = tall * 2.3, space = fluid.gap * 0.95, across = Math.max(2, Math.round((tall * 0.045) / fluid.gap));
      owed += (speed * dt) / space;
      while (owed >= 1) {
        owed--;
        row++;
        for (let i = 0; i < across; i++) fluid.add(homeX + (i - (across - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * fluid.gap, spoutY + owed * space, (Math.random() - 0.5) * 6, speed, Math.random() < 0.12 ? 1 : 0);
      }
      on.pour(clamp(level, 0, 1));
      if (auto && inside >= FULL * 0.985) { auto = false; full = true; on.tap(handle); if (!handle) on.pour(-1); }
    }
    // ---- the beer ----
    if (fluid.n > inside) fluid.solids(things()); // the button moves about, so ask where it is
    lean += (leanTo - lean) * Math.min(1, dt * 9);
    const G = tall * 3.7, crowded = fluid.n > MAX * 0.93;
    fluid.tick(glass, was, Math.sin(lean) * G, Math.cos(lean) * G, crowded ? 20 : 3, steps);
    measure();
    if (inside > FULL * 0.5) full = true;
    cold = clamp(cold + (level > 0.3 ? 0.10 : -0.06) * dt, 0, 1);
    const now = performance.now(), jolt = Math.hypot(mvx, mvy);
    if (held && fluid.energy > 330 && jolt > 420 && inside > 200 && now - sloshed > 330) { sloshed = now; on.slosh(clamp(fluid.energy / 1100, 0.1, 1)); }
    if (fluid.hits.count && now - dripped > 70) { dripped = now; on.drip(); fluid.hits.count = fluid.hits.hard = 0; }
    if (full && inside < FULL * 0.035) { full = false; empty = 1.5; on.empty(); }
    if (empty > 0 && !held && !falling && !handle) { empty -= dt; if (empty <= 0) { auto = true; on.tap(true); } }
    resting = !held && !want && !loose && !gone && !sliding && shards.every((k) => k.still > 0.3 && k.age < k.life - 1) && fluid.energy < 16 && fluid.n - inside < 4 && Math.abs(leanTo - lean) < 0.002 && Math.abs(mvx) + Math.abs(va2) < 0.05 ? resting + dt : 0;
  };

  const draw = () => {
    if (!W) return;
    const n = bare ? 0 : fluid.n;
    for (let i = 0; i < n; i++) { pos[i * 2] = fluid.x[i]; pos[i * 2 + 1] = fluid.y[i]; info[i * 2] = fluid.where[i] === 1 ? 1 : 0; info[i * 2 + 1] = fluid.foam[i]; }
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.viewport(0, 0, dw, dh);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    if (n) {
      g.useProgram(drops);
      g.bindVertexArray(va);
      g.bindBuffer(g.ARRAY_BUFFER, posBuf);
      g.bufferSubData(g.ARRAY_BUFFER, 0, pos, 0, n * 2);
      g.bindBuffer(g.ARRAY_BUFFER, infoBuf);
      g.bufferSubData(g.ARRAY_BUFFER, 0, info, 0, n * 2);
      g.uniform2f(du.view, W, H);
      g.uniform1f(du.size, (fluid.gap * 4.5 * dw) / W);
      g.uniform1f(du.gain, gain);
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      g.drawArrays(g.POINTS, 0, n);
      g.disable(g.BLEND);
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.useProgram(look);
    g.bindVertexArray(qa);
    g.activeTexture(g.TEXTURE1);
    g.bindTexture(g.TEXTURE_2D, lace);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, LW, LH, 0, g.RED, g.UNSIGNED_BYTE, lacing);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, den);
    g.uniform1i(lu.den, 0);
    g.uniform1i(lu.lace, 1);
    g.uniform2f(lu.view, W, H);
    g.uniform2f(lu.at, glass.x, glass.y);
    for (const [k, v] of [["px", px], ["tilt", glass.a], ["tall", tall], ["wall", glass.wall], ["base", glass.base], ["gap", fluid.gap], ["gain", gain], ["time", ((performance.now() - t0) / 1000) % 600], ["cold", cold], ["level", level], ["shelf", homeY + tall / 2 + glass.base]] as const) g.uniform1f(lu[k], v);
    g.drawArrays(g.TRIANGLES, 0, 3);
    if (bare) return;
    drawBits();
    hit.style.transform = `translate(${mx - homeX}px, ${my - homeY}px) rotate(${a}rad)`;
    const turned = open.toFixed(2);
    if (turned !== lastTap) tapEl?.style.setProperty("--tap", (lastTap = turned));
  };

  const frame = (now: number) => {
    raf = 0;
    if (dead || !seen) return;
    raf = requestAnimationFrame(frame);
    const dtReal = (now - last) / 1000;
    spare = Math.min(0.034, spare + dtReal);
    last = now;
    if (resting > 0.6) for (const k of shards) k.age += Math.min(0.1, dtReal);
    if (resting > 0.6 && !shards.some((k) => k.age > k.life - 1)) { spare = 0; if (skip++ % 2) return; draw(); return; } // settled: only the bubbles move
    // on a slow device do fewer steps: the beer goes a touch slower, but the page never stutters
    const steps = Math.min(Math.floor(spare * 240), Math.max(2, Math.floor(9 / cost)));
    if (steps) {
      const t = performance.now();
      run(steps);
      cost += ((performance.now() - t) / steps - cost) * 0.1;
      spare = Math.min(spare - steps / 240, 1 / 120);
    }
    draw();
  };
  const wake = () => { resting = 0; if (!raf && seen && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  t0 = performance.now();
  size();
  const ro = new ResizeObserver(() => { size(); wake(); if (calm) draw(); });
  ro.observe(section);
  void document.fonts?.ready.then(() => !dead && readWords());
  const io = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (!seen) { on.pour(-1); handle = false; return; }
    if (calm) { if (!poured) { poured = true; cold = 1; fill(); for (let i = 0; i < 60; i++) { was = { ...glass }; fluid.tick(glass, was, 0, tall * 3.7, 0, 4); measure(); } } draw(); return; }
    if (!poured && e.intersectionRatio > 0.35) { poured = true; auto = true; on.tap(true); }
    wake();
  }, { threshold: [0, 0.36] });
  io.observe(spot);
  window.addEventListener("zt-snapshot", draw);

  return {
    grab: (x: number, y: number) => { if (gone || loose || sliding) return; held = { x, y, dx: mx - homeX, dy: my - homeY }; held.x -= held.dx; held.y -= held.dy; if (auto) { auto = false; on.pour(-1); on.tap(false); full = inside > FULL * 0.05; } wake(); },
    move: (x: number, y: number) => { if (held) { held.dx = x - held.x; held.dy = y - held.y; wake(); } },
    /** let go. Up in the air it falls; near the bar (or `gently`) it's put back down */
    drop: (gently = false) => {
      if (held && !gently && (Math.abs(mx - homeX) > tall * 0.3 || homeY - my > tall * 0.36)) {
        loose = true;
        // it lands on the floor, or on the bottom of the screen if the floor is further down than you can see
        const seen = window.innerHeight - section.getBoundingClientRect().top;
        ground = seen > my + tall ? Math.min(H, seen) : H;
        const pts = edge();
        clear = things().filter((b) => pts.some((p) => has(b, p)) || (glass.x > b.l && glass.x < b.r && my > b.t && my < b.b));
      }
      held = null;
      wake();
    },
    /** hold the tap open, or let it go */
    pull: (o: boolean) => { if (o === handle) return; handle = o; if (o) poured = true; if (!o && !auto) on.pour(-1); on.tap(o || auto); wake(); },
    /** the phone is tilted this far */
    lean: (v: number) => { const to = clamp(v, -1.4, 1.4); if (Math.abs(to - leanTo) > 0.01) { leanTo = to; wake(); } },
    nudge: () => { if (!held && !loose && !gone && !sliding) { mvy = -190; falling = true; wake(); } },
    level: () => level,
    stats: () => ({ n: fluid.n, inside, FULL, energy: fluid.energy, level, resting, gap: fluid.gap }),
    destroy: () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); window.removeEventListener("zt-snapshot", draw); on.pour(-1); for (const t of [den, lace]) g.deleteTexture(t); },
  };
}
