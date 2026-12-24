// A sheet of paper that can be screwed up into a ball and pulled open again.
// Used for binning the site (lib/binsite.ts) and for what's on the floor of the lost page.
const VERT = `#version 300 es
in vec3 p; in vec2 uv; uniform vec2 view, at; uniform mat3 turn; uniform float size; out vec2 vUv; out vec3 vP;
void main() {
  vec3 q = turn * p * size; vP = q; vUv = uv;
  float w = 1. - q.z / 2200.;
  vec2 s = (at + q.xy) / view * 2. - 1.;
  gl_Position = vec4(s.x, -s.y, -q.z / 2200., 1.); gl_Position.xy *= 1. ; gl_Position.xy = (gl_Position.xy - vec2(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2.)) / w + vec2(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2.);
}`;
const FRAG = `#version 300 es
precision highp float; in vec2 vUv; in vec3 vP; uniform sampler2D tex; uniform float amount, radius; out vec4 o;
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.z < 0.) n = -n;
  vec3 L = normalize(vec3(-.45, -.62, .64));
  float lit = 1. + (dot(n, L) - L.z) * .72;
  float round = mix(1., clamp(.72 + .42 * dot(normalize(vP + vec3(0, 0, .001)), L), .5, 1.1), smoothstep(.75, 1., amount));
  vec3 c = gl_FrontFacing ? texture(tex, vUv).rgb : vec3(.95, .94, .91);
  // creases rub the ink off
  c = mix(c, vec3(.95), .10 * amount);
  o = vec4(c * clamp(lit * round, .38, 1.2), 1.);
}`;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** picture: what's printed on it. W, H: the canvas on the page. w, h: the paper, flat. R: the ball. Null without WebGL. */
export function createSheet(cv: HTMLCanvasElement, picture: HTMLCanvasElement, W: number, H: number, w: number, h: number, R: number) {
  const g = cv.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!g) return null;
  const q = Math.min(2, devicePixelRatio || 1);
  cv.width = W * q;
  cv.height = H * q;
  const prog = g.createProgram()!;
  for (const [t, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const s = g.createShader(t)!; g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s); }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
  try { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, picture); } catch { return null; }
  g.generateMipmap(g.TEXTURE_2D);

  // ---- the sheet: a grid of slightly uneven squares, so creases don't line up ----
  const NX = w > h ? 66 : 40, NY = w > h ? 42 : 66, N = NX * NY;
  const uv = new Float32Array(N * 2), pos = new Float32Array(N * 3), flat = new Float32Array(N * 3), ball = new Float32Array(N * 3), rough = new Float32Array(N * 3);
  const folds = Array.from({ length: 9 }, (_, i) => { const a = rand(0, 6.3), l = rand(150, 420) / (i > 5 ? 2.2 : 1); return { x: Math.cos(a) / l, y: Math.sin(a) / l, o: rand(0, 1), h: l * rand(0.05, 0.1) }; });
  const tri = (v: number) => Math.abs(v - Math.floor(v) - 0.5) * 2;
  const faces = Array.from({ length: 26 }, () => { const z = rand(-1, 1), a = rand(0, 6.3), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z, rand(0.8, 0.94)]; });
  const dents = Array.from({ length: 6 }, () => [rand(-2, 2), rand(-2, 2), rand(-2, 2), rand(0, 1)]);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const n = j * NX + i, edgeX = i === 0 || i === NX - 1, edgeY = j === 0 || j === NY - 1;
    const u = (i + (edgeX ? 0 : rand(-0.36, 0.36))) / (NX - 1), v = (j + (edgeY ? 0 : rand(-0.36, 0.36))) / (NY - 1);
    uv.set([u, v], n * 2);
    const x = (u - 0.5) * w, y = (v - 0.5) * h;
    flat.set([x, y, 0], n * 3);
    let z = 0;
    for (const f of folds) z += (tri(x * f.x + y * f.y + f.o) - 0.5) * f.h;
    rough.set([x * 0.8, y * 0.8, z * 1.35], n * 3);
    // wrapped round the ball: the middle of the page ends up at the front, the edges meet at the back
    const a = u * 2 - 1, b = v * 2 - 1, r = Math.max(Math.abs(a), Math.abs(b)), th = Math.atan2(b, a), ph = Math.pow(r, 0.85) * 3.0;
    const d = [Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph)];
    let rad = 1.12;
    for (const f of faces) { const k = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (k > 0.05) rad = Math.min(rad, f[3] / k); }
    let dent = 0;
    for (const f of dents) dent += Math.pow(1 - tri(d[0] * f[0] + d[1] * f[1] + d[2] * f[2] + f[3]), 3);
    rad = (rad - dent * 0.055 + rand(-0.018, 0.018)) * R * 1.04;
    ball.set([d[0] * rad, d[1] * rad, d[2] * rad], n * 3);
  }
  const idx: number[] = [];
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; if (Math.random() < 0.5) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  const buf = (name: string, data: Float32Array, n: number) => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW); const l = g.getAttribLocation(prog, name); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0); return b; };
  buf("uv", uv, 2);
  const pb = buf("p", flat, 3);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
  g.enable(g.DEPTH_TEST);
  g.frontFace(g.CCW);
  const U = (n: string) => g.getUniformLocation(prog, n);
  const u = { view: U("view"), at: U("at"), turn: U("turn"), size: U("size"), amount: U("amount") };
  /** how screwed up it is: 0 flat, 1 a ball */
  const shape = (s: number) => {
    const wr = Math.min(1, s / 0.4), k = Math.max(0, (s - 0.22) / 0.78), e = k * k * (3 - 2 * k);
    for (let i = 0; i < N * 3; i++) { const a = flat[i] + (rough[i] - flat[i]) * wr; pos[i] = a + (ball[i] - a) * e; }
    g.bindBuffer(g.ARRAY_BUFFER, pb);
    g.bufferSubData(g.ARRAY_BUFFER, 0, pos);
  };


  let turn = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const roll = (ax: number, ay: number, az: number) => { // turn a little about each axis
    const m = turn, mul = (a: number[], c: number[]) => { const o = []; for (let col = 0; col < 3; col++) for (let row = 0; row < 3; row++) o.push(a[row] * c[col * 3] + a[3 + row] * c[col * 3 + 1] + a[6 + row] * c[col * 3 + 2]); return o; };
    const cz = Math.cos(az), sz = Math.sin(az), cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
    turn = mul([cz, sz, 0, -sz, cz, 0, 0, 0, 1], mul([cy, 0, -sy, 0, 1, 0, sy, 0, cy], mul([1, 0, 0, 0, cx, sx, 0, -sx, cx], m)));
  };

  return {
    shape, roll,
    /** face straight at you, then turned by this much */
    face: (ax: number, ay: number, az: number) => { turn = [1, 0, 0, 0, 1, 0, 0, 0, 1]; roll(ax, ay, az); },
    draw: (x: number, y: number, size: number, amount: number) => {
      g.viewport(0, 0, cv.width, cv.height);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniform2f(u.view, W, H);
      g.uniform2f(u.at, x, y);
      g.uniformMatrix3fv(u.turn, false, turn);
      g.uniform1f(u.size, size);
      g.uniform1f(u.amount, amount);
      g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
    },
    destroy: () => g.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
