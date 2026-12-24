// Draws one sticker as a bendy sheet with a white back, so it can be peeled off and stuck down.
// The sheet rolls round an invisible tube lying across it: everything past `line` wraps round it
// and folds back over the top, which is what a sticker does when you pull a corner.

export type Sheet = {
  x: number; y: number; // middle of the sticker
  w: number; h: number; rot: number; scale: number;
  dir: [number, number]; // which way the peeled edge faces, in the sticker's own directions
  line: number; // where the roll starts, measured along dir from the middle
  tube: number; // radius of the roll: small = tight curl, big = a gentle bend
  lift: number; // how far off the page
};
export type Peeler = NonNullable<ReturnType<typeof createPeeler>>;

export const EDGE = 8; // spare room round the picture for the white outline
const GRID = 26;

const VERT = `
attribute vec2 g; uniform vec2 view, size, at, dir, drop; uniform float line, tube, rot, scale, lift, back;
varying vec2 vUv; varying vec3 vN;
void main() {
  vec2 p = (g - .5) * size; float t = dot(p, dir), a = (t - line) / tube, along = t, z = 0.; vec2 n = vec2(0., 1.);
  if (a > 0.) {
    if (a < 3.14159) { along = line + tube * sin(a); z = tube * (1. - cos(a)); n = vec2(-sin(a), cos(a)); }
    else { along = line - (t - line - 3.14159 * tube); z = 2. * tube; n = vec2(0., -1.); }
  }
  p += dir * (along - t); z = z * scale + lift;
  float c = cos(rot), s = sin(rot);
  vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c) * scale + at;
  vec2 nd = vec2(dir.x * c - dir.y * s, dir.x * s + dir.y * c) * n.x;
  if (back > .5) q += drop * (1. + z * .08); 
  float w = back > .5 ? 1. : 1. - z / 1100.;
  gl_Position = vec4((q.x / view.x * 2. - 1.), (1. - q.y / view.y * 2.), -z / 1200., 1.);
  gl_Position.xy += (at / view * vec2(2., -2.) + vec2(-1., 1.) - gl_Position.xy) * (1. - 1. / w);
  vUv = g; vN = vec3(nd, n.y);
}`;
const FRAG = `
precision highp float; varying vec2 vUv; varying vec3 vN; uniform sampler2D tex; uniform float back, soft;
void main() {
  vec4 t = texture2D(tex, vUv);
  if (back > .5) { gl_FragColor = vec4(0., 0., 0., t.a * soft); return; }
  if (t.a < .3) discard;
  vec3 n = normalize(vN); vec3 L = normalize(vec3(-.4, -.55, .74));
  if (n.z < 0.) { // the backing: matt white, a touch of the print showing through
    float lit = dot(-n, L) - L.z;
    vec3 c = mix(vec3(.965, .955, .93), t.rgb / t.a, .05) * clamp(1. + lit * .55 - (1. - abs(n.z)) * .22, .5, 1.05);
    gl_FragColor = vec4(c * t.a, t.a); return;
  }
  float lit = dot(n, L) - L.z;
  float shine = pow(max(0., dot(n, normalize(vec3(-.25, -.35, .9)))), 40.) * (1. - n.z) * 5.;
  vec3 c = t.rgb * clamp(1. + lit * .7, .55, 1.12) + shine * t.a;
  gl_FragColor = vec4(c, t.a);
}`;

export function createPeeler(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!g) return null;
  const prog = g.createProgram()!;
  for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  const U = (n: string) => g.getUniformLocation(prog, n);
  const u = { view: U("view"), size: U("size"), at: U("at"), dir: U("dir"), drop: U("drop"), line: U("line"), tube: U("tube"), rot: U("rot"), scale: U("scale"), lift: U("lift"), back: U("back"), soft: U("soft") };
  const verts: number[] = [];
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) verts.push((i + a) / GRID, (j + b) / GRID);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array(verts), g.STATIC_DRAW);
  const loc = g.getAttribLocation(prog, "g");
  g.enableVertexAttribArray(loc);
  g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  g.enable(g.BLEND);
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  g.depthFunc(g.LEQUAL);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const tex = g.createTexture();
  g.bindTexture(g.TEXTURE_2D, tex);
  for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
  let W = 0, H = 0;
  return {
    size: (w: number, h: number) => {
      const q = Math.min(devicePixelRatio || 1, 2);
      W = w; H = h;
      canvas.width = Math.round(w * q);
      canvas.height = Math.round(h * q);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    },
    picture: (src: HTMLCanvasElement) => g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src),
    clear: () => { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); },
    draw: (s: Sheet) => {
      g.viewport(0, 0, canvas.width, canvas.height);
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.uniform2f(u.view, W, H);
      g.uniform2f(u.size, s.w + EDGE * 2, s.h + EDGE * 2);
      g.uniform2f(u.at, s.x, s.y);
      g.uniform2f(u.dir, s.dir[0], s.dir[1]);
      g.uniform1f(u.line, s.line);
      g.uniform1f(u.tube, Math.max(2, s.tube));
      g.uniform1f(u.rot, s.rot);
      g.uniform1f(u.scale, s.scale);
      g.uniform1f(u.lift, s.lift);
      const n = verts.length / 2;
      // shadow: one hard one when it's stuck down (like the others), softer as it lifts
      g.disable(g.DEPTH_TEST);
      g.uniform1f(u.back, 1);
      const copies = s.lift > 1 ? 6 : 1;
      g.uniform1f(u.soft, (0.28 - Math.min(0.1, s.lift * 0.003)) / copies);
      for (let i = 0; i < copies; i++) {
        g.uniform2f(u.drop, 3 + (i % 3) * 0.5 * Math.min(1, s.lift / 8), 5 + (i % 2) * 1.1 * Math.min(1, s.lift / 8));
        g.drawArrays(g.TRIANGLES, 0, n);
      }
      g.enable(g.DEPTH_TEST);
      g.uniform1f(u.back, 0);
      g.drawArrays(g.TRIANGLES, 0, n);
    },
  };
}

// ---- turning the sticker on the page into a picture the sheet can wear ----
const pictures = new Map<string, HTMLCanvasElement>();

/** Resolves to a picture of the sticker, white outline included. Remembered until its look changes. */
export async function takePicture(id: string, node: HTMLElement): Promise<HTMLCanvasElement | null> {
  const inner = node.firstElementChild as HTMLElement | null;
  if (!inner) return null;
  const w = node.offsetWidth, h = node.offsetHeight, root = getComputedStyle(document.documentElement), css = getComputedStyle(inner);
  const key = `${id}|${w}x${h}|${root.getPropertyValue("--acid")}|${inner.textContent}`;
  const had = pictures.get(id);
  if (had && had.dataset.key === key) return had;
  const q = Math.min(3, Math.max(2, devicePixelRatio || 1));
  const cv = document.createElement("canvas");
  cv.width = Math.round((w + EDGE * 2) * q);
  cv.height = Math.round((h + EDGE * 2) * q);
  cv.dataset.key = key;
  const c = cv.getContext("2d")!;
  c.scale(q, q);
  c.translate(EDGE, EDGE);
  const img = inner.querySelector("img"), svg = inner.querySelector("svg");
  if (img) {
    await img.decode().catch(() => {});
    if (!img.naturalWidth) return null;
    // white shape first, nudged round in a circle to make the outline
    const white = document.createElement("canvas");
    white.width = cv.width;
    white.height = cv.height;
    const wc = white.getContext("2d")!;
    wc.scale(q, q);
    wc.drawImage(img, 0, 0, w, h);
    wc.globalCompositeOperation = "source-in";
    wc.fillStyle = "#fff";
    wc.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) c.drawImage(white, Math.cos((i / 20) * 6.283) * 2.1, Math.sin((i / 20) * 6.283) * 2.1, cv.width / q, cv.height / q);
    c.drawImage(img, 0, 0, w, h);
  } else if (svg) {
    if (css.backgroundColor !== "rgba(0, 0, 0, 0)") { c.fillStyle = css.backgroundColor; c.fillRect(0, 0, w, h); }
    const copy = svg.cloneNode(true) as SVGElement;
    const from = svg.querySelectorAll("*"), to = copy.querySelectorAll<SVGElement>("*");
    from.forEach((n, i) => { const s = getComputedStyle(n); to[i].style.fill = s.fill; to[i].style.stroke = s.stroke; });
    const pad = parseFloat(css.paddingLeft) || 0, sw = w - pad * 2, sh = h - pad * 2;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(sw * q));
    copy.setAttribute("height", String(sh * q));
    const pic = new Image();
    pic.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    try { await pic.decode(); } catch { return null; }
    c.drawImage(pic, pad, pad, sw, sh);
  } else {
    // a label made of text
    const b = parseFloat(css.borderLeftWidth) || 0;
    c.fillStyle = css.borderLeftColor;
    c.fillRect(0, 0, w, h);
    c.fillStyle = css.backgroundColor;
    c.fillRect(b, b, w - b * 2, h - b * 2);
    let y = b + (parseFloat(css.paddingTop) || 0);
    const x = b + (parseFloat(css.paddingLeft) || 0), room = w - x * 2;
    for (const el of Array.from(inner.children) as HTMLElement[]) {
      const s = getComputedStyle(el), size = parseFloat(s.fontSize), line = el.offsetHeight || size * 1.3;
      const wide = parseFloat(s.fontStretch) > 106 ? "semi-expanded " : "";
      c.font = `${s.fontWeight} ${wide}${size}px "Archivo Variable", Arial, sans-serif`;
      c.fillStyle = s.color;
      c.textBaseline = "middle";
      let text = el.textContent ?? "";
      const natural = el.scrollWidth > el.clientWidth + 1 || c.measureText(text).width > room + 6;
      if (natural) { while (text.length > 1 && c.measureText(text + "…").width > room) text = text.slice(0, -1); text += "…"; }
      c.fillText(text, x, y + line / 2 + size * 0.06, room);
      y += line;
    }
  }
  pictures.set(id, cv);
  return cv;
}
