// The website as a sheet of glass you can put a hammer through. It works the way glass does:
//  - a hit sends cracks out from that point, and they stop when they meet an older crack
//  - each hit loosens what's around it, and any piece that isn't joined to the frame any more falls
//  - lumps fall in one piece, break up on the floor and lie where they land
// Every piece keeps its bit of the page (the picture from pagepic.ts).
import { smash, tinkle, thud } from "./sfx";

type P = [number, number];
type V = [number, number, number];
/** tags[k] says which hit made the edge from point k to the next one. -1 = the edge of the screen */
type Piece = { poly: P[]; tags: number[]; cx: number; cy: number; r: number; area: number; body: Body; tilt: P; lit: number; rnd: number };
type Body = { pieces: Piece[]; rx: number; ry: number; r: number; p: V; q: [number, number, number, number]; v: V; w: V; held: boolean; at: number; calm: number; asleep: boolean; pad: number };

export type Glass = {
  /** null = there's no glass left there, "down" = that was the last straw */
  hit: (x: number, y: number) => "hit" | "down" | null;
  destroy: () => void;
};

const MOST = 1500; // pieces
const BACK = 160; // how far behind the glass the wall is
const G = 2700;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const hash = (x: number, y: number) => { const s = Math.sin(Math.round(x) * 12.9898 + Math.round(y) * 78.233) * 43758.5453; return s - Math.floor(s); };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** the camera, the floor and the wall, shared with the page so its floor lines up */
export function room(W: number, H: number) {
  const D = Math.max(1000, W, H) * 1.05, floor = H * 0.94;
  return { D, floor, line: H / 2 + ((floor - H / 2) * D) / (D + BACK) };
}

/** Cuts a piece into the parts nearest to each point */
export function carve(poly: P[], tags: number[], sites: P[], tag: number): { poly: P[]; tags: number[] }[] {
  const out: { poly: P[]; tags: number[] }[] = [];
  for (let i = 0; i < sites.length; i++) {
    let cell = poly, marks = tags;
    const [sx, sy] = sites[i];
    for (let j = 0; j < sites.length && cell.length > 2; j++) {
      if (j === i) continue;
      const nx = sites[j][0] - sx, ny = sites[j][1] - sy, m = (nx * (sites[j][0] + sx) + ny * (sites[j][1] + sy)) / 2;
      let cut = false;
      for (const p of cell) if (p[0] * nx + p[1] * ny > m) { cut = true; break; }
      if (!cut) continue;
      const next: P[] = [], nt: number[] = [];
      for (let k = 0; k < cell.length; k++) {
        const p = cell[k], q = cell[(k + 1) % cell.length], a = p[0] * nx + p[1] * ny - m, b = q[0] * nx + q[1] * ny - m;
        if (a <= 0) { next.push(p); nt.push(marks[k]); }
        if (a < 0 !== b < 0) {
          const t = a / (a - b);
          next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
          nt.push(a <= 0 ? tag : marks[k]); // leaving: the cut starts here. coming back in: the old edge carries on
        }
      }
      cell = next; marks = nt;
    }
    if (cell.length > 2 && size(cell) > 3) out.push({ poly: cell, tags: marks });
  }
  return out;
}
const size = (p: P[]) => { let a = 0; for (let k = 0; k < p.length; k++) { const q = p[(k + 1) % p.length]; a += p[k][0] * q[1] - q[0] * p[k][1]; } return Math.abs(a) / 2; };
const holds = (p: P[], x: number, y: number) => { let s = 0; for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (Math.abs(c) < 1e-6) continue; if (s && c > 0 !== s > 0) return false; s = c; } return true; };
const toEdge = (a: P, b: P, x: number, y: number) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
const toPoly = (p: P[], x: number, y: number) => holds(p, x, y) ? 0 : Math.min(...p.map((a, k) => toEdge(a, p[(k + 1) % p.length], x, y)));

const HITS = 28;
const VERT = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec4 a; layout(location=1) in vec4 b; // x, y, distance to edge, side | which way the edge faces, piece, hit
uniform sampler2D info; uniform vec2 size; uniform float D, floorY, soft; uniform int mode;
out vec2 page; out vec3 N, W3; out float ed, side; flat out vec2 en; flat out float tag; flat out vec4 more; flat out float open;
vec3 turn(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  int row = int(b.z + .5);
  vec4 t0 = texelFetch(info, ivec2(0,row),0), t1 = texelFetch(info, ivec2(1,row),0), q = texelFetch(info, ivec2(2,row),0);
  more = texelFetch(info, ivec2(3,row),0);
  float z = a.w == 0. ? 0. : a.w == 1. ? -7. : (a.w == 2. ? 0. : -7.);
  vec3 w = t1.xyz + turn(q, vec3(a.xy - t0.xy, z));
  N = turn(q, a.w == 0. ? vec3(more.xy * .1, 1.) : a.w == 1. ? vec3(0,0,-1) : vec3(b.xy, 0.));
  if (mode == 1) { float d = w.z + ${BACK}.; w = vec3(w.x + d * .3 * soft, w.y + d * .42 * soft, -${BACK}.); }
  if (mode == 2) { float h = floorY - w.y; w = vec3(w.x + h * .22, floorY, w.z - h * .12); }
  page = a.xy; ed = a.z; side = a.w; en = b.xy; tag = b.w; open = fract(b.z) > .1 ? 1. : 0.; W3 = w;
  float e = (D - w.z) / D;
  gl_Position = vec4((w.x - size.x*.5) / (size.x*.5), -(w.y - size.y*.5) / (size.y*.5), 1.04 * e - .1, e);
}`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 page; in vec3 N, W3; in float ed, side; flat in vec2 en; flat in float tag; flat in vec4 more; flat in float open;
uniform sampler2D pic; uniform vec2 size; uniform vec3 hits[${HITS}]; uniform int count, mode; uniform float now, floorY, dark;
out vec4 o;
float rnd(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1,0)), f.x), mix(rnd(i + vec2(0,1)), rnd(i + vec2(1,1)), f.x), f.y); }
// the room in front of the glass, as it shows up in the reflection: a tall window with bars, and a lamp
vec3 room(vec2 d){
  vec2 w = mat2(.985,-.174,.174,.985) * (d - vec2(-.42,-.3));
  vec2 q = smoothstep(vec2(.24,.4), vec2(.19,.33), abs(w));
  float bars = smoothstep(.006, .03, abs(w.x)) * smoothstep(.006, .03, abs(w.y + .04));
  float lamp = exp(-dot((d - vec2(.62,.1)) * vec2(1.,1.8), (d - vec2(.62,.1)) * vec2(1.,1.8)) * 9.);
  return vec3(.86,.95,1.) * q.x * q.y * bars * (.75 - .5 * w.y) + vec3(1.,.9,.76) * lamp * .8 + vec3(.55,.65,.7) * max(0., .22 - .3 * d.y);
}
vec3 look(vec2 at, vec2 bend){ // glass splits the colours a little where it bends them
  vec2 u = at / size;
  return vec3(texture(pic, clamp(u + bend * .86 / size, 0., 1.)).r, texture(pic, clamp(u + bend / size, 0., 1.)).g, texture(pic, clamp(u + bend * 1.16 / size, 0., 1.)).b);
}
void main(){
  if (mode > 0) {
    if (mode == 1 && W3.y > floorY) discard;
    if (mode == 2 && W3.z < -${BACK}.) discard;
    o = vec4(0,0,0, dark); return;
  }
  vec3 n = normalize(N);
  vec2 at = (W3.xy / size - .5) * vec2(1.5, 1.25);
  if (side > 1.5) { // the thick edge: green, with light trapped in it
    float g = soft(vec2(dot(W3.xy, vec2(.05,.035)) + more.w * 20., more.w * 9.)), f = pow(1. - abs(n.z), 2.);
    vec3 e = mix(vec3(.05,.24,.21), vec3(.42,.78,.70), g);
    o = vec4(e + room(at + n.xy * 1.2) * .55 + vec3(.9,1.,.97) * smoothstep(.72,.95,g) * .55 * f, 1); return;
  }
  float held = smoothstep(.985, 1., n.z), lit = min(1., more.z);
  if (more.z > 1.5) { // a splinter: clear, so you see what's behind it, bent
    vec3 c = look(W3.xy, n.xy * 34.) * .8 + vec3(.05,.10,.09);
    c += room(at + n.xy * 1.6) * .7 + vec3(.8,1.,.95) * smoothstep(1.4, .2, ed) * .55 + pow(abs(n.z), 24.) * .3;
    o = vec4(c, 1); return;
  }
  // has the crack got this far yet?
  float shown = 0., r = 0., way = dot(en, vec2(.92,.39)) < 0. ? -1. : 1.;
  if (tag >= 0.) { vec3 h = hits[int(tag)]; r = fract(tag); shown = smoothstep(0., 40., (now - h.z) * 7000. - distance(page, h.xy)); }
  // cracks aren't ruler-straight
  float wob = ((soft(page * .06) - .5) * 3.4 + (soft(page * .31) - .5) * 1.3) * held * (1. - open);
  float e = abs(ed - way * wob);
  float along = dot(page, vec2(-en.y, en.x));
  float life = smoothstep(.12, .85, soft(vec2(along * .017, r * 90.))) * .75 + soft(vec2(along * .13, r * 40.)) * .25;
  // the crack goes through at a slant, so from the front one side of it is a thin mirror
  float slant = (1.6 + 9. * r * r) * (.55 + .9 * soft(vec2(along * .03, r * 17.))), face = way * (fract(r * 7.) - .5) > 0. ? 1. : 0.;
  float band = shown * face * held * (1. - open) * smoothstep(slant, slant - 1.2, e);
  vec2 bend = more.xy * 4.2 * lit + en * exp(-ed / 4.) * 5. * shown - en * band * 9.;
  vec3 c = look(page, bend);
  if (side > .5) { c = mix(c * .82, vec3(.30,.62,.56), .16) + room(at - n.xy * 1.4) * .4; }
  else {
    float lamp = clamp(dot(n, normalize(vec3(-.45,-.7,.75))), 0., 1.), edgeOn = pow(1. - abs(n.z), 3.);
    c *= mix(mix(.42, 1.1, lamp), 1. - .05 * lit * more.w, held);
    c += room(at + n.xy * 1.5) * lit * mix(.42 + .5 * edgeOn, .15, held);
  }
  // light caught in the crack comes and goes along it
  float glint = pow(abs(dot(en, normalize(vec2(-.55,-.83)))), 1.5), bright = clamp(.12 + .55 * glint * life + .75 * life * life * step(.45, fract(r * 13.)), 0., 1.);
  c = mix(c, c * 1.18 + vec3(.05,.10,.09) + room(at + en * .7) * .3, band * .8);
  c *= 1. - .5 * shown * smoothstep(1.4, 0., abs(e - slant)) * band;
  c *= 1. - .42 * shown * smoothstep(2.8, 1., e) * (1. - .5 * bright);
  c = mix(c, vec3(.93,1.,.985), shown * smoothstep(1.25, .25, e) * bright);
  c += vec3(.7,.9,.86) * shown * exp(-e / 6.) * .13 * bright;
  // a broken edge with nothing next to it: you see into the thickness of the glass
  if (open > .5 && side < .5) {
    float t = clamp(ed / 5.5, 0., 1.), g = soft(vec2(along * .06, r * 50.));
    vec3 cut = mix(vec3(.62,.93,.86), vec3(.07,.30,.26), smoothstep(.1, .8, t)) * (.65 + .6 * g) + smoothstep(.72,.9,g) * .35;
    c = mix(cut, c, smoothstep(.8, 1., t));
  }
  // where the hammer landed: crushed white in the middle, bruised round it, with fine hairs running out
  for (int i = 0; i < count; i++) {
    vec3 h = hits[i]; if (h.z < 0.) continue;
    vec2 d = page - h.xy; float l = length(d);
    if (l > 95.) continue;
    float a = atan(d.y, d.x), grit = rnd(floor(page * 1.3) + h.xy), rough = soft(page * .35 + h.xy);
    float hair = soft(vec2(a * 17., h.x)) * soft(vec2(a * 41., h.y));
    float reach = 22. + 70. * soft(vec2(a * 9., h.x * .1));
    c = mix(c, vec3(.90,.97,.95) * (.72 + .4 * grit), smoothstep(12., 4., l + rough * 8.) * .92);
    c = mix(c, vec3(.88,.96,.94), smoothstep(34., 8., l + rough * 16.) * (.18 + .34 * grit));
    c += vec3(.85,1.,.96) * smoothstep(.34, .52, hair) * smoothstep(reach, 6., l) * .5;
    c *= 1. - .45 * smoothstep(3.6, 1.6, l + rough * 2.);
  }
  o = vec4(c, 1);
}`;

export function createGlass(cv: HTMLCanvasElement, pic: HTMLCanvasElement, W: number, H: number, tough: number, onDone: (pieces: number) => void): Glass | null {
  const gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const q = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * q);
  cv.height = Math.round(H * q);
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const at = (n: string) => gl.getUniformLocation(prog, n);
  const u = { hits: at("hits"), count: at("count"), mode: at("mode"), now: at("now"), floorY: at("floorY"), dark: at("dark"), soft: at("soft") };
  const { D, floor } = room(W, H);
  gl.uniform2f(at("size"), W, H);
  gl.uniform1f(at("D"), D);
  gl.uniform1i(at("pic"), 0);
  gl.uniform1i(at("info"), 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
  gl.viewport(0, 0, cv.width, cv.height);

  const s = Math.max(0.55, Math.min(1.1, Math.min(W, H) / 900)); // smaller cracks on a small screen
  const t0 = performance.now(), clock = () => (performance.now() - t0) / 1000;
  const hits: { x: number; y: number; at: number; R: number; w: number }[] = [];
  const give = rnd(0.22, 0.5); // how much can fall out before the rest goes
  let pieces: Piece[] = [], bodies: Body[] = [], verts = 0, stale = true, fallen = 0, falling = false, done = false, doneAt = 0, raf = 0, last = 0, chime = 0;

  const newBody = (own: Piece[], held: boolean): Body => {
    let rx = 0, ry = 0, sum = 0, r = 0;
    for (const p of own) { rx += p.cx * p.area; ry += p.cy * p.area; sum += p.area; }
    rx /= sum; ry /= sum;
    const b: Body = { pieces: own, rx, ry, r: 0, p: [rx, ry, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], held, at: 0, calm: 0, asleep: false, pad: rnd(0, 6) };
    for (const p of own) { p.body = b; r = Math.max(r, Math.hypot(p.cx - rx, p.cy - ry) + p.r * 0.7); }
    b.r = Math.max(6, r);
    return b;
  };
  const newPiece = (poly: P[], tags: number[], lit = 1): Piece => {
    let cx = 0, cy = 0, r = 0;
    for (const p of poly) { cx += p[0] / poly.length; cy += p[1] / poly.length; }
    for (const p of poly) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
    return { poly, tags, cx, cy, r, area: Math.max(1, size(poly)), body: null as unknown as Body, tilt: [rnd(-1, 1), rnd(-1, 1)], lit, rnd: Math.random() };
  };
  const pane = newBody([newPiece([[0, 0], [W, 0], [W, H], [0, H]], [-1, -1, -1, -1], 0)], true);
  pieces = [...pane.pieces];

  // ---- what's still holding on ----
  const harm = (x: number, y: number) => hits.reduce((a, h) => a + h.w * Math.exp(-(((x - h.x) ** 2 + (y - h.y) ** 2) / (h.R * h.R))), 0);
  const broken = (x: number, y: number) => harm(x, y) > 0.72 + 0.5 * hash(x, y);
  const loosen = (hx: number, hy: number) => {
    const up = pieces.filter((p) => p.body === pane), n = up.length, near: number[][] = up.map(() => []), box = up.map((p) => [Math.min(...p.poly.map((a) => a[0])), Math.min(...p.poly.map((a) => a[1])), Math.max(...p.poly.map((a) => a[0])), Math.max(...p.poly.map((a) => a[1]))]);
    const safe = new Uint8Array(n), todo: number[] = [];
    for (let i = 0; i < n; i++) {
      const A = up[i].poly;
      if (up[i].tags.some((t, k) => { const a = A[k], b = A[(k + 1) % A.length]; return t === -1 && !broken((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); })) { safe[i] = 1; todo.push(i); }
      for (let j = i + 1; j < n; j++) {
        if (box[i][0] > box[j][2] + 1 || box[j][0] > box[i][2] + 1 || box[i][1] > box[j][3] + 1 || box[j][1] > box[i][3] + 1) continue;
        const B = up[j].poly;
        // do they share an edge? the middle of one of them lies along the other
        let mid: P | null = null;
        for (const [X, Y] of [[A, B], [B, A]]) for (let k = 0; k < X.length && !mid; k++) {
          const a = X[k], b = X[(k + 1) % X.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2) continue;
          for (let l = 0; l < Y.length; l++) if (toEdge(Y[l], Y[(l + 1) % Y.length], mx, my) < 0.4) { mid = [mx, my]; break; }
        }
        if (mid && !broken(mid[0], mid[1])) { near[i].push(j); near[j].push(i); }
      }
    }
    while (todo.length) for (const j of near[todo.pop()!]) if (!safe[j]) { safe[j] = 1; todo.push(j); }
    // everything left over comes away, in lumps that are still joined together
    for (let i = 0; i < n; i++) {
      if (safe[i]) continue;
      const lump = [i]; safe[i] = 1;
      for (let k = 0; k < lump.length; k++) for (const j of near[lump[k]]) if (!safe[j]) { safe[j] = 1; lump.push(j); }
      drop(lump.map((k) => up[k]), hx, hy, 0);
    }
    pane.pieces = pieces.filter((p) => p.body === pane);
  };
  const drop = (own: Piece[], hx: number, hy: number, wait: number) => {
    const b = newBody(own, false), dx = b.rx - hx, dy = b.ry - hy, d = Math.hypot(dx, dy) || 1, punch = Math.exp(-d / (190 * s)), light = Math.min(1, 40 / b.r);
    for (const p of own) fallen += p.area;
    b.at = clock() + wait;
    b.v = [(dx / d) * 420 * punch * Math.random() + rnd(-30, 30), (dy / d) * 300 * punch * Math.random(), wait ? rnd(-20, 170) : rnd(-420, 760) * punch + rnd(0, 60)];
    b.w = [rnd(-1, 0.3) * (0.7 + 7 * punch * light), rnd(-1, 1) * (0.35 + 7 * punch * light), rnd(-1, 1) * (0.25 + 5 * punch * light)];
    bodies.push(b);
  };
  const collapse = (hx: number, hy: number) => {
    falling = true;
    const seeds: P[] = Array.from({ length: Math.round(9 + (W * H) / 110000) }, () => [Math.random() * W, Math.random() * H]), lumps = seeds.map(() => [] as Piece[]);
    for (const p of pane.pieces) { let best = 0, far = 1e9; seeds.forEach((c, i) => { const d = Math.hypot(c[0] - p.cx, c[1] - p.cy); if (d < far) { far = d; best = i; } }); lumps[best].push(p); }
    let longest = 0;
    lumps.forEach((l, i) => { if (!l.length) return; const wait = 0.3 + Math.hypot(seeds[i][0] - hx, seeds[i][1] - hy) / 1150 + rnd(0, 0.22); longest = Math.max(longest, wait); drop(l, hx, hy, wait); });
    pane.pieces = [];
    doneAt = clock() + longest + 1.5;
    for (let k = 0; k < 5; k++) setTimeout(() => raf && smash(0.35 + k * 0.12), 330 + k * 210);
  };

  // ---- the pattern a hit makes ----
  // Long cracks run out from the middle and fork, with short ones across between them, each at its own distance.
  type Bit = { poly: P[]; tags: number[] };
  const slice = (c: Bit, nx: number, ny: number, m: number, tag: number): [Bit | null, Bit | null] => {
    const lo: Bit = { poly: [], tags: [] }, hi: Bit = { poly: [], tags: [] }, n = c.poly.length;
    for (let k = 0; k < n; k++) {
      const p = c.poly[k], o = c.poly[(k + 1) % n], a = p[0] * nx + p[1] * ny - m, b = o[0] * nx + o[1] * ny - m;
      const mine = a <= 0 ? lo : hi, other = a <= 0 ? hi : lo;
      mine.poly.push(p); mine.tags.push(c.tags[k]);
      if (a <= 0 !== b <= 0) {
        const t = a / (a - b), x: P = [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t];
        mine.poly.push(x); mine.tags.push(tag);
        other.poly.push(x); other.tags.push(c.tags[k]);
      }
    }
    const ok = (b: Bit) => (b.poly.length > 2 && size(b.poly) > 1.5 ? b : null);
    return [ok(lo), ok(hi)];
  };
  const spider = (x: number, y: number, first: boolean) => {
    const rays = Math.round(first ? rnd(11, 17) : rnd(7, 12)), turn = Math.random() * 7;
    const angles = Array.from({ length: rays }, (_, i) => turn + ((i + rnd(-0.32, 0.32)) / rays) * Math.PI * 2);
    const wedges = angles.map((a, i) => {
      const b = i + 1 < rays ? angles[i + 1] : angles[0] + Math.PI * 2, rings: { d: number; lean: number }[] = [];
      let d = rnd(7, 15) * s;
      const stop = (first ? rnd(140, 480) : rnd(70, 230)) * s;
      while (d < stop) { rings.push({ d, lean: rnd(-0.32, 0.32) }); d *= rnd(1.55, 2.9); }
      return { a, b, mid: (a + b) / 2, rings, fork: Math.random() < 0.75 ? rnd(40, first ? 330 : 170) * s : 0, off: rnd(-0.3, 0.3) * (b - a) };
    });
    return (poly: P[], tags: number[], tag: number): Bit[] => {
      const out: Bit[] = [];
      for (const w of wedges) {
        // between this long crack and the next
        let c: Bit | null = { poly, tags };
        c = slice(c, Math.sin(w.a), -Math.cos(w.a), x * Math.sin(w.a) - y * Math.cos(w.a), tag)[0];
        if (c) c = slice(c, -Math.sin(w.b), Math.cos(w.b), -x * Math.sin(w.b) + y * Math.cos(w.b), tag)[0];
        if (!c) continue;
        let rest: Bit[] = [c], forked = !w.fork;
        const fork = (at: number) => {
          forked = true;
          const px = x + Math.cos(w.mid) * at, py = y + Math.sin(w.mid) * at, t = w.mid + w.off, nx = -Math.sin(t), ny = Math.cos(t);
          rest = rest.flatMap((r) => slice(r, nx, ny, px * nx + py * ny, tag).filter((v): v is Bit => !!v));
        };
        for (const r of w.rings) {
          rest = rest.flatMap((b, i) => {
            const t = w.mid + r.lean * (i ? -1 : 1), nx = Math.cos(t), ny = Math.sin(t), far = r.d * (i ? 1.22 : 1);
            const [near, on] = slice(b, nx, ny, (x + Math.cos(w.mid) * far) * nx + (y + Math.sin(w.mid) * far) * ny, tag);
            if (near) out.push(near);
            return on ? [on] : [];
          });
          if (!forked && r.d >= w.fork) fork(r.d);
        }
        out.push(...rest);
      }
      return out;
    };
  };

  // ---- a hit ----
  const hit = (x: number, y: number) => {
    let target = pane.pieces.find((p) => holds(p.poly, x, y));
    if (!target) { // a near miss still catches the edge
      let far = 26;
      for (const p of pane.pieces) { const d = toPoly(p.poly, x, y); if (d < far) { far = d; target = p; } }
      if (!target) return null;
    }
    const n = hits.length, first = n === 0, id = Math.min(n, HITS - 1);
    hits[id] = { x, y, at: clock(), R: (72 + (150 / tough) * n) * s, w: first ? 0.95 : 1.45 };
    const next: Piece[] = [], reach = (first ? 1e9 : (150 + 420 / tough) * s), web = spider(x, y, first);
    for (const p of pieces) {
      const far = p.body === pane && p.area > 130 ? toPoly(p.poly, x, y) : 1e9;
      // a crack mostly stops when it meets an older one
      if (far > reach || (far > 0 && far > reach * 0.5 && p.rnd < 0.7) || pieces.length + next.length > MOST * 1.5) { next.push(p); continue; }
      const cut = web(p.poly, p.tags, id);
      if (cut.length < 2) { next.push(p); continue; }
      for (const c of cut) {
        const k = newPiece(c.poly, c.tags), dx = k.cx - x, dy = k.cy - y, d = Math.hypot(dx, dy) || 1, dent = Math.exp(-d / (150 * s));
        k.tilt = [k.tilt[0] * 0.55 + (dx / d) * dent * 1.5, k.tilt[1] * 0.55 + (dy / d) * dent * 1.5]; // pushed in round the hit
        k.body = pane;
        next.push(k);
      }
    }
    pieces = next;
    pane.pieces = pieces.filter((p) => p.body === pane);
    loosen(x, y);
    // splinters
    for (let k = 0; k < (first ? 26 : 34); k++) {
      const a = Math.random() * 7, d = Math.random() * 16 * s, r = rnd(1.5, 4 + 5 * Math.random()) * s, cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d, t = Math.random() * 7;
      const p = newPiece([0, 2.1, 4.1].map((o) => [cx + Math.cos(t + o) * r * rnd(0.6, 1.3), cy + Math.sin(t + o) * r] as P), [id, id, id], 2), b = newBody([p], false), v = rnd(120, 760);
      b.p[2] = 6; b.v = [Math.cos(a) * v, Math.sin(a) * v - 200, rnd(80, 900)]; b.w = [rnd(-16, 16), rnd(-16, 16), rnd(-16, 16)];
      pieces.push(p); bodies.push(b);
    }
    const last = !falling && n > 0 && (fallen > W * H * give || n + 1 >= tough);
    if (last) collapse(x, y);
    stale = true;
    wake();
    return last ? "down" : "hit";
  };

  // ---- falling and landing ----
  const spin = (o: Body["q"], v: V): V => { const a: V = [o[0], o[1], o[2]], c = cross(a, v), t: V = [c[0] + o[3] * v[0], c[1] + o[3] * v[1], c[2] + o[3] * v[2]], e = cross(a, t); return [v[0] + 2 * e[0], v[1] + 2 * e[1], v[2] + 2 * e[2]]; };
  const push = (b: Body, r: V, n: V, bounce: number, rub: number) => {
    const I = 0.3 * b.r * b.r, c = cross(b.w, r), v: V = [b.v[0] + c[0], b.v[1] + c[1], b.v[2] + c[2]], vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    if (vn >= 0) return 0;
    const give = (d: V, j: number) => { const k = cross(r, d); for (let i = 0; i < 3; i++) { b.v[i] += d[i] * j; b.w[i] += (k[i] * j) / I; } }, ease = (d: V) => { const k = cross(r, d); return 1 + (k[0] ** 2 + k[1] ** 2 + k[2] ** 2) / I; };
    const j = (-(1 + (vn < -120 ? bounce : 0)) * vn) / ease(n);
    give(n, j);
    const t: V = [v[0] - n[0] * vn, v[1] - n[1] * vn, v[2] - n[2] * vn], len = Math.hypot(t[0], t[1], t[2]);
    if (len > 1) { const d: V = [-t[0] / len, -t[1] / len, -t[2] / len]; give(d, Math.min(rub * j, len / ease(d))); }
    return -vn;
  };
  const breakUp = (b: Body) => {
    const out: Body[] = [];
    for (const p of b.pieces) {
      let bits = [p];
      if (p.r > 62 * s && pieces.length < MOST) { // big ones smash again
        const pts: P[] = Array.from({ length: Math.min(9, 3 + Math.round(p.r / (45 * s))) }, () => { const k = p.poly[(Math.random() * p.poly.length) | 0], f = Math.random() * 0.8; return [p.cx + (k[0] - p.cx) * f + rnd(-3, 3), p.cy + (k[1] - p.cy) * f + rnd(-3, 3)]; });
        const cut = carve(p.poly, p.tags, pts, 0);
        if (cut.length > 1) { bits = cut.map((c) => newPiece(c.poly, c.tags)); pieces.splice(pieces.indexOf(p), 1, ...bits); stale = true; }
      }
      for (const k of bits) {
        const r = spin(b.q, [k.cx - b.rx, k.cy - b.ry, 0]), c = cross(b.w, r), n = newBody([k], false);
        n.p = [b.p[0] + r[0], b.p[1] + r[1], b.p[2] + r[2]];
        n.q = [...b.q];
        n.v = [b.v[0] + c[0] * 0.6 + rnd(-110, 110), b.v[1] * rnd(0.5, 1) + c[1] * 0.6, b.v[2] + c[2] * 0.6 + rnd(-90, 190)];
        n.w = [b.w[0] + rnd(-3, 3), b.w[1] + rnd(-3, 3), b.w[2] + rnd(-3, 3)];
        out.push(n);
      }
    }
    return out;
  };
  const step = (dt: number, now: number) => {
    const extra: Body[] = [];
    let gone = false;
    for (const b of bodies) {
      if (b.asleep || b.at > now) continue;
      b.v[1] += G * dt;
      for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
      const [x, y, z] = b.w, o = b.q, h = dt / 2;
      const nq: Body["q"] = [o[0] + h * (x * o[3] + y * o[2] - z * o[1]), o[1] + h * (y * o[3] + z * o[0] - x * o[2]), o[2] + h * (z * o[3] + x * o[1] - y * o[0]), o[3] - h * (x * o[0] + y * o[1] + z * o[2])];
      const len = Math.hypot(...nq);
      b.q = [nq[0] / len, nq[1] / len, nq[2] / len, nq[3] / len];
      if (b.p[1] > H * 2.2 || b.p[2] > D * 0.86) { b.asleep = true; b.p[1] = H * 9; gone = true; continue; }
      const ground = floor - b.pad;
      let touching = false, worst = 0, deep = 0, inWall = 0;
      if (b.p[1] + b.r * 1.5 > ground || b.p[2] - b.r * 1.5 < -BACK) for (const p of b.pieces) for (const k of p.poly) {
        const r = spin(b.q, [k[0] - b.rx, k[1] - b.ry, 0]), under = b.p[1] + r[1] - ground, behind = -BACK + 6 - b.p[2] - r[2];
        if (under > 0) { touching = true; deep = Math.max(deep, under); worst = Math.max(worst, push(b, r, [0, -1, 0], 0.22, 0.45)); }
        if (behind > 0) { inWall = Math.max(inWall, behind); push(b, r, [0, 0, 1], 0.3, 0.2); }
      }
      b.p[1] -= deep;
      b.p[2] += inWall;
      if (worst > 260) {
        if (now - chime > 0.035) { chime = now; if (b.r > 70 * s && worst > 600) smash(Math.min(0.8, b.r / 300)); else tinkle(Math.min(1, (worst * b.r) / 40000)); }
        if (b.pieces.length > 1 || b.r > 62 * s) { b.asleep = true; b.pieces.length && extra.push(...breakUp(b)); b.pieces = []; continue; }
      }
      const slow = Math.exp(-dt * (touching ? 7 : 0.25));
      for (let i = 0; i < 3; i++) b.w[i] *= slow;
      if (touching) { const f = Math.exp(-dt * 3); b.v[0] *= f; b.v[2] *= f; }
      b.calm = touching && Math.hypot(...b.v) < 60 && Math.hypot(...b.w) * b.r < 60 ? b.calm + dt : 0;
      if (b.calm > 0.22) {
        // lie flat, not balanced on an edge
        const up = spin(b.q, [0, 0, 1]);
        if (Math.abs(up[1]) > 0.94) b.asleep = true; else { b.w[0] += rnd(-3, 3); b.w[2] += rnd(-3, 3); b.calm = 0; }
      }
    }
    if (extra.length || gone) bodies = [...bodies.filter((b) => b.pieces.length), ...extra];
  };

  // ---- drawing ----
  let info = new Float32Array(16);
  const mesh = () => {
    let n = 0;
    for (const p of pieces) n += p.poly.length * 12;
    const d = new Float32Array(n * 8);
    // is there still glass next to this edge?
    const up = pane.pieces.map((p) => ({ p, r: p.r + 1 })), beside = (x: number, y: number) => up.some(({ p, r }) => Math.abs(p.cx - x) < r && Math.abs(p.cy - y) < r && holds(p.poly, x, y));
    let i = 0;
    const put = (x: number, y: number, e: number, side: number, nx: number, ny: number, row: number, tag: number) => { d[i++] = x; d[i++] = y; d[i++] = e; d[i++] = side; d[i++] = nx; d[i++] = ny; d[i++] = row; d[i++] = tag; };
    pieces.forEach((p, row) => {
      for (let k = 0; k < p.poly.length; k++) {
        const a = p.poly[k], b = p.poly[(k + 1) % p.poly.length], tag = p.tags[k];
        let nx = b[1] - a[1], ny = a[0] - b[0];
        const l = Math.hypot(nx, ny) || 1;
        nx /= l; ny /= l;
        let e = (a[0] - p.cx) * nx + (a[1] - p.cy) * ny;
        if (e < 0) { nx = -nx; ny = -ny; e = -e; }
        // both sides of a crack get the same number, so they draw the same crack
        const flip = nx * 0.92 + ny * 0.39 < 0 ? -1 : 1, mark = tag < 0 ? -1 : tag + 0.02 + 0.96 * hash(Math.atan2(ny * flip, nx * flip) * 300, (a[0] * nx + a[1] * ny) * flip * 0.5);
        const open = row + (tag >= 0 && p.body === pane && !beside((a[0] + b[0]) / 2 + nx * 1.5, (a[1] + b[1]) / 2 + ny * 1.5) ? 0.25 : 0);
        for (const f of [0, 1]) { put(p.cx, p.cy, e, f, nx, ny, open, mark); put(a[0], a[1], 0, f, nx, ny, open, mark); put(b[0], b[1], 0, f, nx, ny, open, mark); }
        for (const [c, f] of [[a, 2], [b, 2], [a, 3], [a, 3], [b, 2], [b, 3]] as [P, number][]) put(c[0], c[1], 0, f, nx, ny, row, tag);
      }
    });
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
    verts = i / 8;
    info = new Float32Array(pieces.length * 16);
    stale = false;
  };
  const marks = new Float32Array(HITS * 3);
  const draw = (now: number) => {
    if (stale) mesh();
    pieces.forEach((p, row) => { const b = p.body; info.set([b.rx, b.ry, 0, 0, b.p[0], b.p[1], b.p[2], 0, ...b.q, p.tilt[0], p.tilt[1], p.lit, p.rnd], row * 16); });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, pieces.length, 0, gl.RGBA, gl.FLOAT, info);
    hits.forEach((h, k) => marks.set([h.x, h.y, h.at], k * 3));
    gl.uniform3fv(u.hits, marks);
    gl.uniform1i(u.count, hits.length);
    gl.uniform1f(u.now, now);
    gl.uniform1f(u.floorY, floor);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // shadows first: on the wall, then on the floor. MAX keeps overlapping ones from piling up
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.uniform1i(u.mode, 1);
    for (const [k, dark] of [[1.08, 0.06], [1.055, 0.12], [1.03, 0.18], [1.005, 0.23], [0.98, 0.28], [0.955, 0.32], [0.93, 0.35]]) { gl.uniform1f(u.soft, k); gl.uniform1f(u.dark, dark); gl.drawArrays(gl.TRIANGLES, 0, verts); }
    gl.uniform1i(u.mode, 2); gl.uniform1f(u.dark, 0.3); gl.drawArrays(gl.TRIANGLES, 0, verts);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1i(u.mode, 0); gl.drawArrays(gl.TRIANGLES, 0, verts);
  };
  const frame = (ms: number) => {
    raf = 0;
    const dt = Math.min(0.034, (ms - (last || ms)) / 1000), now = clock();
    last = ms;
    for (let k = 0; k < 3; k++) step(dt / 3, now);
    draw(now);
    if (falling && !done && now > doneAt) { done = true; thud(0.5); onDone(pieces.length); }
    const lastHit = hits[hits.length - 1];
    if ((falling && !done) || bodies.some((b) => !b.asleep) || (lastHit && now - lastHit.at < 0.6)) raf = requestAnimationFrame(frame); else last = 0;
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  draw(0);
  return {
    hit,
    destroy: () => { cancelAnimationFrame(raf); raf = 0; bodies = []; pieces = []; gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
