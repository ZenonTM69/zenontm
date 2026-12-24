// Simulated paper for the tear-off strips on the "Have you seen this man?" poster.
//
// Every strip is a sheet made of 9 × 21 points joined by links that barely stretch. The top row is
// pinned to the poster. Pulling moves a tear along the dotted line from one side to the other;
// pins behind the tear let go, so the strip swings from whatever is still attached. Once the last
// bit goes it's a loose sheet, pushed around by air as it falls, like real paper.
// Drawn with WebGL so it can bend, catch the light and have a ragged, white, fibrous edge.

export type StripInfo = {
  handle: string;
  label: string;
  icon: { d: string; transform?: string } | null;
  brand: string; // colour it turns when hovered
  brandInk: string; // text colour on top of that
};
export type PaperEvents = {
  tearing: (speed: number) => void; // 0..1, called every frame while a tear is moving
  torn: (i: number) => void; // the strip has come off completely
  back: (i: number) => void; // a fresh strip is in place
};
/** Extras for a sheet that comes out of a printer (the listening receipt). */
export type PaperOptions = {
  paint?: (c: CanvasRenderingContext2D, w: number, h: number) => void; // draw your own print, in black
  feed?: { line: number; every: number; tick: () => void }; // comes out this many px at a time, every n seconds
};
export type Paper = ReturnType<typeof createPaper>;

const NX = 9, NY = 21; // points across / down
const GRAVITY = 2300;
const PULL_START = 16, PULL_LENGTH = 130; // how far (px) you pull before it starts / to rip it right off

type Strip = {
  x: Float32Array; p: Float32Array; rest: Float32Array; // now, one step ago, resting shape (x,y,z…)
  nrm: Float32Array; stale: boolean; calm: number; asleep: boolean; left: number; w: number; h: number; tex: WebGLTexture | null;
  crack: number; side: number; seed: number; free: boolean; gone: boolean; goneAt: number;
  hover: number; hot: boolean; slide: number; curl: number; used: boolean;
  brand: number[]; brandInk: number[]; rest0?: Float32Array;
};
type Hand = { i: number; pts: { k: number; ox: number; oy: number; w: number }[]; gx: number; gy: number; sx: number; sy: number; x: number; y: number; auto: number; dir: number };

const VERT = `
attribute vec3 pos; attribute vec2 uv; attribute vec3 nrm;
uniform vec2 view; uniform vec2 off; uniform vec2 drop;
varying vec2 vUv; varying vec3 vN; varying float vY; varying float vZ;
void main() {
  vec3 q = pos; q.xy += off + drop * (6. + pos.z * .55);
  vec2 c = vec2(q.x / view.x * 2. - 1., 1. - q.y / view.y * 2.);
  float w = 1. - (drop.x > 0. ? 0. : pos.z) / 1500.;
  gl_Position = vec4(c, -pos.z / 3000. * w, w);
  vUv = uv; vN = nrm; vY = pos.y; vZ = pos.z;
}`;
const FRAG = `
precision highp float;
varying vec2 vUv; varying vec3 vN; varying float vY; varying float vZ;
uniform sampler2D tex; uniform vec2 size; uniform float crack, side, seed, hover, mode, soft;
uniform vec3 brand, brandInk, sheet;
float h1(float n) { return fract(sin(n * 127.1 + seed * 31.7) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
// where the rip runs, in px below the dotted line
float ragged(float x) { return 1.5 + 6. * n1(x / 31.) + 3.2 * n1(x / 9. + 40.) + 1.6 * n1(x / 3. + 90.) + .8 * n1(x * 1.1 + 200.); }
void main() {
  if (vY < 0. && mode < 1.5 && crack < .001) discard; // a fresh strip slides out from behind the poster
  if (mode > .5 && mode < 1.5 && crack < .001) { gl_FragColor = vec4(0., 0., 0., soft); return; }
  vec2 px = vUv * size;
  float e = px.y - ragged(px.x);
  float torn = side > 0. ? step(vUv.x, crack) : step(1. - crack, vUv.x);
  float a = 1.;
  if (torn > .5) a = smoothstep(-.6, .6, e);
  if (a < .01 && mode < 1.5) discard;
  if (mode > .5 && mode < 1.5) { gl_FragColor = vec4(0., 0., 0., a * soft * (1. - clamp(vZ / 300., 0., .8))); return; }
  float fibre = n2(px * vec2(.9, .35)) * .6 + n2(px * 2.3) * .4;
  if (mode > 1.5) { // the stub left on the poster
    float s = smoothstep(.6, -.6, e);
    vec3 c = mix(sheet, vec3(1.), smoothstep(-5., -1., e)) - smoothstep(-1.6, 0., e) * .1 * fibre;
    gl_FragColor = vec4(c * s, s); return;
  }
  vec3 n = normalize(vN);
  float back = step(n.z, 0.); n *= back > .5 ? -1. : 1.;
  float ink = texture2D(tex, vUv).a;
  vec3 front = mix(mix(sheet, brand, hover), mix(vec3(.086, .082, .07), brandInk, hover), ink);
  vec3 rear = mix(sheet * .965, brand, hover * .16) - ink * .07;
  vec3 c = mix(front, rear, back);
  // cut lines between strips, and the dotted line along the top
  float cut = (1. - smoothstep(.5, 1.4, min(px.x, size.x - px.x))) * .42;
  float dots = step(mod(px.x + 2., 10.), 5.5) * (1. - smoothstep(1., 2., px.y)) * .5 * (1. - torn);
  c *= 1. - max(cut * (1. - hover * .5), dots);
  // the rip shows the white inside of the paper, thicker in some places than others
  if (torn > .5) {
    float band = 2.2 + 5.5 * n1(px.x / 13. + 300.) + 2. * n1(px.x / 2.5 + 500.);
    float core = 1. - smoothstep(band * .55, band, e + (fibre - .5) * 3.);
    c = mix(c, vec3(1.) - (1. - fibre) * .1, core * (1. - back * .4));
    c *= 1. - .16 * (1. - smoothstep(0., 1.3, e));
  }
  vec3 L = normalize(vec3(-.42, -.5, .76));
  float lit = dot(n, L) - L.z;
  c *= clamp(1. + lit * .7, .62, 1.1);
  c += (fibre - .5) * .022;
  gl_FragColor = vec4(c * a, a);
}`;

function rgb(css: string): number[] {
  const c = document.createElement("canvas").getContext("2d")!;
  c.fillStyle = "#161512";
  c.fillStyle = css.trim();
  const n = parseInt(String(c.fillStyle).slice(1, 7), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The colour the paper is on this page (--sheet in globals.css), as a plain rgb() colour. It's read
 *  off a real CSS property, so the browser has already worked out all the colour mixing. */
export const tint = (el: Element) => {
  const [r, gr, b] = pixel(getComputedStyle(el).columnRuleColor);
  return `rgb(${r} ${gr} ${b})`;
};
let dot: CanvasRenderingContext2D | null = null;
function pixel(css: string) {
  dot ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  dot.fillStyle = "#f4f3ee";
  dot.fillStyle = css;
  dot.fillRect(0, 0, 1, 1);
  return dot.getImageData(0, 0, 1, 1).data;
}

export function createPaper(canvas: HTMLCanvasElement, host: HTMLElement, infos: StripInfo[], on: PaperEvents, more: PaperOptions = {}) {
  const g = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!g) return null;
  const sh = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, sh(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, sh(g.FRAGMENT_SHADER, FRAG));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  const U = (n: string) => g.getUniformLocation(prog, n);
  const u = { view: U("view"), off: U("off"), drop: U("drop"), size: U("size"), crack: U("crack"), side: U("side"), seed: U("seed"), hover: U("hover"), mode: U("mode"), soft: U("soft"), brand: U("brand"), brandInk: U("brandInk"), sheet: U("sheet") };
  const buf = (name: string, size: number) => {
    const b = g.createBuffer();
    const loc = g.getAttribLocation(prog, name);
    g.bindBuffer(g.ARRAY_BUFFER, b);
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, size, g.FLOAT, false, 0, 0);
    return b;
  };
  const posB = buf("pos", 3), uvB = buf("uv", 2), nrmB = buf("nrm", 3);
  const N = NX * NY;
  const uvs = new Float32Array(N * 2);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    uvs[(j * NX + i) * 2] = i / (NX - 1);
    uvs[(j * NX + i) * 2 + 1] = j / (NY - 1);
  }
  g.bindBuffer(g.ARRAY_BUFFER, uvB);
  g.bufferData(g.ARRAY_BUFFER, uvs, g.STATIC_DRAW);
  const idx: number[] = [];
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i;
    if ((i + j) % 2) idx.push(a, a + 1, a + NX, a + 1, a + NX + 1, a + NX);
    else idx.push(a, a + 1, a + NX + 1, a, a + NX + 1, a + NX);
  }
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
  g.enable(g.BLEND);
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  g.depthFunc(g.LEQUAL);

  let W = 0, H = 0, padX = 0, padTop = 0, angle = 0, cw = 0, ch = 0, dpr = 1;
  let strips: Strip[] = [];
  // every strip is the same size, so they share one list of links: from, to, length, stiffness
  let linkA = new Uint16Array(0), linkB = linkA, linkL = new Float32Array(0), linkS = linkL;
  let hand: Hand | null = null;
  let grabX = 0, grabY = 0;
  let paperCss = "", fading = 0; // the paper takes the site's colour, and fades along with it
  let raf = 0, last = 0, still = 0, visible = true, dead = false;
  let feeding = false, fed = 0; // printing: under way?, and time since the last line

  // ---- drawing the printed text and icon of a strip ----
  const print = async (s: Strip, info: StripInfo) => {
    const small = s.w < 90;
    const c = document.createElement("canvas");
    const q = Math.min(3, Math.max(2, dpr));
    c.width = Math.round(s.w * q);
    c.height = Math.round(s.h * q);
    const x = c.getContext("2d")!;
    const iconSize = small ? 24 : 34;
    let size = small ? 25 : Math.min(42, s.w * 0.24);
    const font = (px: number) => `900 condensed ${px}px "Archivo Variable", "Arial Narrow", Arial, sans-serif`;
    await Promise.all([document.fonts.load(font(size)), document.fonts.load(`500 14px "Archivo Variable"`)]).catch(() => {});
    if (dead) return;
    x.scale(q, q);
    if (more.paint) return upload(s, c, () => more.paint!(x, s.w, s.h));
    x.font = font(size);
    const room = s.h - iconSize - (small ? 48 : 76);
    size *= Math.min(1, room / x.measureText(info.handle).width);
    x.save();
    x.translate(s.w / 2, small ? 18 : 28);
    x.rotate(Math.PI / 2);
    x.textBaseline = "alphabetic";
    x.font = font(size);
    x.fillText(info.handle, 0, size * (small ? 0.1 : 0.16));
    x.font = `500 ${small ? 13 : 16}px "Archivo Variable", Arial, sans-serif`;
    x.fillText(info.label, 1, size * (small ? 0.1 : 0.16) + (small ? 16 : 23));
    x.restore();
    if (info.icon) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><path d="${info.icon.d}"${info.icon.transform ? ` transform="${info.icon.transform}"` : ""}/></svg>`;
      const img = new Image();
      img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      await img.decode().catch(() => {});
      if (dead) return;
      x.drawImage(img, (s.w - iconSize) / 2, s.h - iconSize - (small ? 14 : 22), iconSize, iconSize);
    }
    upload(s, c);
  };
  const upload = (s: Strip, c: HTMLCanvasElement, paint?: () => void) => {
    paint?.();
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    if (s.tex) g.deleteTexture(s.tex);
    s.tex = t;
  };

  const reset = (s: Strip) => {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = (j * NX + i) * 3, v = j / (NY - 1);
      s.rest[k] = s.left + (i / (NX - 1)) * s.w;
      s.rest[k + 1] = v * s.h - s.curl * s.curl * v * v * v * s.h * 0.5;
      s.rest[k + 2] = s.curl * v * v * s.h; // hangs with a slight curl towards you
    }
    s.x.set(s.rest);
    s.p.set(s.rest);
    s.crack = 0;
    s.free = s.gone = s.used = false;
    s.slide = 0;
    s.asleep = false;
    s.calm = 0;
    s.stale = true;
  };

  const build = () => {
    W = host.clientWidth;
    H = host.clientHeight;
    const poster = host.closest(".mp");
    angle = poster ? ((parseFloat(getComputedStyle(poster).rotate) || 0) * Math.PI) / 180 : 0;
    padX = more.feed ? Math.max(16, Math.min(460, host.getBoundingClientRect().left)) : Math.min(200, Math.max(16, (innerWidth - W) / 2 + 30));
    padTop = 200;
    // loose strips fall over the footer, right down to the end of the page (but never make it longer)
    const foot = document.querySelector("footer")?.getBoundingClientRect().bottom ?? 0;
    const below = Math.max(60, Math.min(760, foot - host.getBoundingClientRect().bottom - 14));
    cw = W + padX * 2;
    ch = padTop + H + below;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(5e6 / (cw * ch)));
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    Object.assign(canvas.style, { left: `${-padX}px`, top: `${-padTop}px`, width: `${cw}px`, height: `${ch}px` });
    strips.forEach((s) => s.tex && g.deleteTexture(s.tex));
    hand = null;
    const w = W / infos.length;
    const links: number[][] = [];
    const dx = w / (NX - 1), dy = H / (NY - 1);
    const link = (i: number, j: number, di: number, dj: number, stiff: number) => {
      if (i + di < 0 || i + di >= NX || j + dj >= NY) return;
      links.push([(j * NX + i) * 3, ((j + dj) * NX + i + di) * 3, Math.hypot(di * dx, dj * dy), stiff]);
    };
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      link(i, j, 1, 0, 1); link(i, j, 0, 1, 1); // paper doesn't stretch…
      link(i, j, 1, 1, 0.8); link(i, j, -1, 1, 0.8); // …or shear
      link(i, j, 2, 0, 0.5); link(i, j, 4, 0, 0.5); // and it resists being folded
      link(i, j, 0, 2, 0.4); link(i, j, 0, 5, 0.42); link(i, j, 0, 10, 0.2);
    }
    linkA = Uint16Array.from(links, (l) => l[0]);
    linkB = Uint16Array.from(links, (l) => l[1]);
    linkL = Float32Array.from(links, (l) => l[2]);
    linkS = Float32Array.from(links, (l) => l[3] * 0.5);
    strips = infos.map((info, n) => {
      const s: Strip = {
        x: new Float32Array(N * 3), p: new Float32Array(N * 3), rest: new Float32Array(N * 3), nrm: new Float32Array(N * 3), stale: true, calm: 0, asleep: false,
        left: n * w, w, h: H, tex: null, crack: 0, side: 1, seed: Math.random() * 50, free: false, gone: false, goneAt: 0,
        hover: 0, hot: false, slide: 0, curl: 0.05 + ((n * 37) % 11) * 0.008, used: false, brand: rgb(info.brand), brandInk: rgb(info.brandInk),
      };
      reset(s);
      if (more.feed) s.slide = -s.h * 1.02; // waiting inside the printer
      return s;
    });
    return Promise.all(strips.map((s, i) => print(s, infos[i])));
  };

  // screen position → position on the (slightly tilted) poster, measured from the dotted line
  const local = (cx: number, cy: number) => {
    const r = host.getBoundingClientRect();
    const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    const c = Math.cos(-angle), s = Math.sin(-angle);
    return { x: dx * c - dy * s + W / 2, y: dx * s + dy * c + H / 2 };
  };

  const pinned = (s: Strip, i: number) => {
    if (s.free) return false;
    const at = i / (NX - 1);
    return s.side > 0 ? at >= s.crack - 1e-4 || s.crack === 0 : 1 - at >= s.crack - 1e-4 || s.crack === 0;
  };

  const take = (i: number, x: number, y: number, auto: boolean) => {
    const s = strips[i];
    if (!s || s.gone || s.free || s.slide) return false;
    const pts: Hand["pts"] = [];
    const reach = Math.min(46, s.w * 0.45);
    for (let k = NX; k < N; k++) {
      const ox = s.x[k * 3] - x, oy = s.x[k * 3 + 1] - y, d = Math.hypot(ox, oy);
      if (d < reach) pts.push({ k: k * 3, ox, oy, w: 1 - d / reach });
    }
    if (!pts.length) return false;
    const from = x - s.left < s.w / 2 ? -1 : 1;
    hand = { i, pts, gx: x, gy: y, sx: x, sy: y, x, y, auto: auto ? 1e-6 : 0, dir: from };
    s.used = true;
    s.asleep = false;
    wake();
    return true;
  };

  const step = (dt: number) => {
    let speed = 0;
    if (hand) {
      const s = strips[hand.i];
      if (hand.auto) { // clicked or tapped: an invisible hand does the pulling
        hand.auto += dt;
        const t = Math.min(1, hand.auto / 0.7), e = t * t * (3 - 2 * t);
        hand.x = hand.sx + hand.dir * 78 * e;
        hand.y = hand.sy + 150 * e;
      }
      const dx = hand.x - hand.sx, dy = hand.y - hand.sy, pull = Math.hypot(dx, Math.max(dy, dy * -0.6));
      if (!s.free) {
        if (s.crack === 0) s.side = Math.abs(dx) > 5 ? Math.sign(dx) : hand.dir;
        const want = Math.min(1, Math.max(0, (pull - PULL_START) / PULL_LENGTH));
        const next = Math.max(s.crack, Math.min(want, s.crack + dt * 4.2)); // it can't rip instantly
        speed = (next - s.crack) / dt;
        s.crack = next;
        if (s.crack >= 1) { s.free = true; on.torn(hand.i); }
      }
      if (hand.auto > 0.76 && s.free) hand = null;
    }

    for (let n = 0; n < strips.length; n++) {
      const s = strips[n], { x, p } = s;
      if (s.gone || s.slide) continue;
      const held = hand?.i === n ? hand : null;
      if (s.asleep && !held) continue;
      s.stale = true;
      // the hand can't pull further than the paper reaches from whatever is still attached
      let hx = 0, hy = 0, hz = 0;
      if (held) {
        hx = held.x; hy = held.y;
        hz = 24 + Math.min(90, Math.hypot(held.x - held.sx, held.y - held.sy) * 0.5);
        if (!s.free) {
          const tip = s.left + (s.side > 0 ? s.crack + (1 - s.crack) * 0.35 : (1 - s.crack) * 0.65) * s.w;
          const max = Math.hypot(held.sx - tip, held.sy) * 1.004, d = Math.hypot(hx - tip, hy, hz * 0.6);
          if (d > max) { hx = tip + ((hx - tip) * max) / d; hy = (hy * max) / d; }
        }
      }
      const damp = Math.exp(-dt * (s.free ? 0.35 : held ? 2.6 : 4.2));
      for (let k = 0; k < N * 3; k += 3) {
        const vx = (x[k] - p[k]) * damp, vy = (x[k + 1] - p[k + 1]) * damp, vz = (x[k + 2] - p[k + 2]) * damp;
        p[k] = x[k]; p[k + 1] = x[k + 1]; p[k + 2] = x[k + 2];
        x[k] += vx; x[k + 1] += vy + (s.free ? GRAVITY * 0.62 : GRAVITY) * dt * dt; x[k + 2] += vz;
        if (!s.free) x[k + 2] += (s.rest[k + 2] - x[k + 2]) * 70 * dt * dt;
      }
      // air: moving flat-on is slow, moving edge-on is quick. That's what makes paper flutter.
      if (s.free || held) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
        const a = (j * NX + i) * 3, b = a + 3, c = a + NX * 3, d = c + 3;
        const ux = x[d] - x[a], uy = x[d + 1] - x[a + 1], uz = x[d + 2] - x[a + 2];
        const wx = x[c] - x[b], wy = x[c + 1] - x[b + 1], wz = x[c + 2] - x[b + 2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        const mx = (x[a] - p[a] + x[d] - p[d]) / 2, my = (x[a + 1] - p[a + 1] + x[d + 1] - p[d + 1]) / 2, mz = (x[a + 2] - p[a + 2] + x[d + 2] - p[d + 2]) / 2;
        const f = -(mx * nx + my * ny + mz * nz) * Math.min(0.24, 11 * dt) * (s.free && !held ? 1 : 0.6);
        for (const q of [a, b, c, d]) { x[q] += nx * f; x[q + 1] += ny * f; x[q + 2] += nz * f; }
      }
      for (let it = 0; it < (held || s.free ? 8 : 5); it++) {
        for (let l = 0; l < linkA.length; l++) {
          const a = linkA[l], b = linkB[l];
          const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2];
          const m = (1 - linkL[l] / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6)) * linkS[l];
          x[a] += dx * m; x[a + 1] += dy * m; x[a + 2] += dz * m;
          x[b] -= dx * m; x[b + 1] -= dy * m; x[b + 2] -= dz * m;
        }
        if (held) for (const q of held.pts) {
          const pull = 0.5 * q.w;
          x[q.k] += (hx + q.ox - x[q.k]) * pull;
          x[q.k + 1] += (hy + q.oy - x[q.k + 1]) * pull;
          x[q.k + 2] += (hz - x[q.k + 2]) * pull;
        }
        for (let i = 0; i < NX; i++) if (pinned(s, i)) { x[i * 3] = s.rest[i * 3]; x[i * 3 + 1] = 0; x[i * 3 + 2] = 0; }
      }
      if (s.free && !held) {
        let top = 1e9;
        for (let k = 1; k < N * 3; k += 3) if (x[k] < top) top = x[k];
        if (top > ch - padTop + 40) { s.gone = true; s.goneAt = performance.now(); }
      }
    }
    return speed;
  };

  const draw = () => {
    g.viewport(0, 0, canvas.width, canvas.height);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.uniform2f(u.view, cw, ch);
    const now = getComputedStyle(host).columnRuleColor;
    if (now !== paperCss) { const c = pixel(paperCss = now); g.uniform3f(u.sheet, c[0] / 255, c[1] / 255, c[2] / 255); }
    const order = strips.map((_, i) => i).sort((a, b) => (strips[a].used ? 1 : 0) - (strips[b].used ? 1 : 0));
    const sheet = (s: Strip, mode: number) => {
      const { x } = s;
      const nrm = s.nrm;
      if (s.stale && mode < 2) {
        s.stale = false;
        nrm.fill(0);
        for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2];
        const wx = x[c] - x[a], wy = x[c + 1] - x[a + 1], wz = x[c + 2] - x[a + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
          nrm[a] += nx; nrm[a + 1] += ny; nrm[a + 2] += nz;
          nrm[b] += nx; nrm[b + 1] += ny; nrm[b + 2] += nz;
          nrm[c] += nx; nrm[c + 1] += ny; nrm[c + 2] += nz;
        }
      }
      g.bindBuffer(g.ARRAY_BUFFER, nrmB);
      g.bufferData(g.ARRAY_BUFFER, nrm, g.DYNAMIC_DRAW);
      g.bindBuffer(g.ARRAY_BUFFER, posB);
      let at = x;
      if (s.slide && mode < 2) { // sliding in: move the points themselves, so anything above the line stays hidden
        at = new Float32Array(x);
        for (let k = 1; k < at.length; k += 3) at[k] += s.slide;
      }
      g.bufferData(g.ARRAY_BUFFER, at, g.DYNAMIC_DRAW);
      g.uniform1f(u.mode, mode);
    };
    const common = (s: Strip) => {
      g.uniform2f(u.size, s.w, s.h);
      g.uniform1f(u.crack, s.free ? 1.01 : s.crack);
      g.uniform1f(u.side, s.side);
      g.uniform1f(u.seed, s.seed);
      g.uniform1f(u.hover, s.hover);
      g.uniform3fv(u.brand, s.brand);
      g.uniform3fv(u.brandInk, s.brandInk);
      g.bindTexture(g.TEXTURE_2D, s.tex);
    };
    // 1. stubs left behind on the poster
    g.disable(g.DEPTH_TEST);
    g.uniform2f(u.drop, 0, 0);
    for (const s of strips) if (s.used) {
      const flat = s.x;
      s.x = s.rest0 ??= flatSheet(s);
      common(s);
      g.uniform2f(u.off, padX, padTop);
      sheet(s, 2);
      g.drawElements(g.TRIANGLES, (NX - 1) * 12, g.UNSIGNED_SHORT, 0); // only the first two rows
      s.x = flat;
    }
    // 2. soft shadows, 3. the sheets themselves
    for (const pass of [1, 0]) {
      if (pass === 0) g.enable(g.DEPTH_TEST);
      for (const i of order) {
        const s = strips[i];
        if (s.gone || !s.tex) continue;
        if (s.used && !pass) g.clear(g.DEPTH_BUFFER_BIT); // the one being ripped is always in front
        common(s);
        sheet(s, pass);
        const copies = s.used ? 9 : 4; // a few faint copies = one soft shadow
        g.uniform1f(u.soft, 0.306 / copies);
        if (pass) for (let k = 0; k < copies; k++) {
          g.uniform2f(u.off, padX + ((k % 3) - 1) * 3.2, padTop + (Math.floor(k / 3) - 1) * 3.2);
          g.uniform2f(u.drop, 0.3 + ((k * 5) % 9) * 0.012, 0.66 + ((k * 7) % 9) * 0.026);
          g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
        } else {
          g.uniform2f(u.off, padX, padTop);
          g.uniform2f(u.drop, 0, 0);
          g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
        }
      }
    }
  };
  const flatSheet = (s: Strip) => {
    const f = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) { f[k * 3] = s.left + uvs[k * 2] * s.w; f[k * 3 + 1] = uvs[k * 2 + 1] * s.h; }
    return f;
  };

  let spare = 0;
  const frame = (now: number) => {
    raf = 0;
    if (dead) return;
    const was = last;
    spare = Math.min(0.034, spare + (now - last) / 1000);
    last = now;
    let speed = 0;
    const dt = 1 / 120;
    while (spare >= dt) { speed = Math.max(speed, step(dt)); spare -= dt; }
    on.tearing(Math.min(1, speed / 4));
    let busy = Boolean(hand);
    for (let n = 0; n < strips.length; n++) {
      const s = strips[n];
      const target = s.hot || s.free || hand?.i === n ? 1 : 0;
      s.hover += (target - s.hover) * 0.2;
      if (Math.abs(target - s.hover) > 0.004) busy = true; else s.hover = target;
      if (s.gone) {
        busy = true;
        if (now - s.goneAt > 1300) {
          reset(s);
          s.used = true; // keep the old stub until the new strip covers it
          s.hot = false; s.hover = 0;
          s.slide = -s.h * 1.02;
          feeding = Boolean(more.feed);
        }
      } else if (s.slide && more.feed) {
        if (feeding) {
          busy = true;
          s.used = false;
          fed += Math.min(0.05, (now - was) / 1000);
          if (fed > more.feed.every) {
            fed = 0;
            s.slide += more.feed.line;
            more.feed.tick();
            if (s.slide > -1) { // all out: it swings a little as it settles
              s.slide = 0;
              feeding = false;
              s.seed = Math.random() * 50;
              for (let k = 2; k < N * 3; k += 3) s.p[k] -= (k / (N * 3)) * 1.6;
              on.back(n);
            }
          }
        }
      } else if (s.slide) {
        s.slide *= 0.88;
        busy = true;
        if (s.slide > -0.6) { s.slide = 0; s.used = false; s.seed = Math.random() * 50; on.back(n); }
      } else {
        if (hand?.i === n || s.free) s.calm = 0;
        else if (!s.asleep) {
          let e = 0;
          for (let k = (N - NX) * 3; k < N * 3; k++) e = Math.max(e, Math.abs(s.x[k] - s.p[k]));
          s.calm = e < 0.06 ? s.calm + 1 : 0;
          if (s.calm > 8) s.asleep = true; // hanging still: stop working it out until something touches it
        }
        if (!s.asleep) busy = true;
      }
    }
    draw();
    still = busy ? 0 : still + 1;
    if (visible && (still < 20 || performance.now() < fading)) raf = requestAnimationFrame(frame); // rests when nothing is moving
  };
  const wake = () => {
    still = 0;
    if (!raf && visible && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };

  const root = document.documentElement;
  const recolour = (e: Event) => { if (!(e instanceof TransitionEvent) || e.propertyName === "--mood") { fading = performance.now() + 1800; wake(); } };
  root.addEventListener("transitionrun", recolour);
  window.addEventListener("zt-accent", recolour);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); });
  io.observe(canvas);
  let size = "";
  const ro = new ResizeObserver(() => {
    const now = `${host.clientWidth}x${host.clientHeight}`;
    if (now === size) return;
    size = now;
    build().then(() => { if (!dead) { canvas.classList.add("is-ready"); wake(); } });
  });
  ro.observe(host);

  return {
    /** start printing (sheets that come out of a printer) */
    feed: () => { if (strips[0]?.slide) { feeding = true; wake(); } },
    /** draw right now, so a screenshot taken this instant can see it */
    redraw: () => { if (!dead) draw(); },
    /** the print changed */
    reprint: () => strips.forEach((s, i) => void print(s, infos[i]).then(wake)),
    /** the mouse grabbed a strip */
    grab: (i: number, cx: number, cy: number) => { grabX = cx; grabY = cy; const p = local(cx, cy); return take(i, p.x, p.y, false); },
    /** …and moved */
    move: (cx: number, cy: number) => {
      if (!hand || hand.auto) return;
      // only the mouse's own movement counts, so the page shifting as things load can't rip anything
      const dx = cx - grabX, dy = cy - grabY, c = Math.cos(-angle), s = Math.sin(-angle);
      hand.x = hand.sx + dx * c - dy * s;
      hand.y = hand.sy + dx * s + dy * c;
      wake();
    },
    /** …and let go. Tells you if the strip came off. */
    drop: () => { const off = hand ? strips[hand.i].free : false; if (hand && !hand.auto) hand = null; wake(); return off; },
    /** rip it without dragging (click, tap, keyboard) */
    pull: (i: number, cx?: number, cy?: number) => {
      const s = strips[i];
      if (!s) return false;
      const p = cx === undefined || cy === undefined ? { x: s.left + s.w * 0.6, y: s.h * 0.75 } : local(cx, cy);
      return take(i, p.x, Math.min(s.h * 0.92, Math.max(s.h * 0.45, p.y)), true);
    },
    hover: (i: number, hot: boolean) => { if (strips[i]) { strips[i].hot = hot; wake(); } },
    /** the mouse brushed past: push the paper */
    brush: (cx: number, cy: number, vx: number, vy: number) => {
      if (hand) return;
      const m = local(cx, cy);
      for (const s of strips) {
        if (s.gone || s.free || s.slide) continue;
        if (m.x < s.left - 95 || m.x > s.left + s.w + 95) continue;
        for (let k = NX * 3; k < N * 3; k += 3) {
          const d = Math.hypot(s.x[k] - m.x, s.x[k + 1] - m.y);
          if (d > 95) continue;
          s.asleep = false;
          s.calm = 0;
          const f = (1 - d / 95) ** 2;
          s.p[k] -= Math.max(-9, Math.min(9, vx)) * 0.05 * f;
          s.p[k + 2] += Math.min(14, Math.hypot(vx, vy)) * 0.045 * f;
        }
      }
      wake();
    },
    destroy: () => {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      root.removeEventListener("transitionrun", recolour);
      window.removeEventListener("zt-accent", recolour);
      ro.disconnect();
      strips.forEach((s) => s.tex && g.deleteTexture(s.tex));
    },
  };
}
