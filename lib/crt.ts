// The picture on the old telly: takes a video (or photo) and draws it the way a tube would. Curved glass,
// scan lines, colours that don't quite line up, static, and a picture that slips when the signal goes.
export type Screen = {
  source: HTMLVideoElement | HTMLImageElement | null; size: [number, number]; // the picture and its real size
  side: boolean; // upright clips are recorded sideways, so the telly has to go on its side to watch them
  snow: number; fuzz: number; jump: number; on: number; // 0 to 1
};
const VERT = `attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x, -p.y) * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `
precision highp float; varying vec2 uv;
uniform sampler2D pic, words; uniform vec2 view, size; uniform float side, time, snow, fuzz, jump, on, has;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wave(float y) { return sin(y * 9. + time * 2.1) * .5 + sin(y * 31. - time * 5.) * .3 + sin(y * 83. + time * 13.) * .2; }
vec2 turned(vec2 c) { return side > .5 ? vec2(-c.y, c.x) : c; } // from the tube to the picture
vec3 at(vec2 c) {
  vec2 q = turned(c); float room = side > .5 ? view.y / view.x : view.x / view.y, a = size.x / size.y;
  vec2 fit = a < room ? vec2(a / room, 1.) : vec2(1., room / a), fill = fit / min(fit.x, fit.y), k = mix(fit, fill, .38);
  vec2 u = q / k * .5 + .5;
  if (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) return texture2D(pic, u).rgb;
  vec3 s = vec3(0.); // no picture out here: a dim smear of what's next to it
  for (int i = 0; i < 6; i++) { float f = float(i) * 1.047; s += texture2D(pic, clamp(q / fill * .42 + .5 + vec2(cos(f), sin(f)) * .05, 0., 1.)).rgb; }
  return s / 6. * .34;
}
void main() {
  vec2 c = uv * 2. - 1.;
  c += c * (c.yx * c.yx) * vec2(.030, .050);
  vec2 e = abs(c) - vec2(.93, .90); float corner = length(max(e, 0.) / vec2(view.y / view.x, 1.)) - .10, inside = 1. - smoothstep(-.012, .004, corner);
  // switching on: a bright line that opens up
  float open = smoothstep(.12, 1., on), thin = max(.004, open); vec2 s = vec2(c.x / max(.02, smoothstep(0., .25, on)), c.y / thin);
  float lit = step(abs(s.x), 1.) * step(abs(s.y), 1.);
  // a bad signal: lines slide sideways, and the whole picture slips round
  float line = floor((s.y * .5 + .5) * 240.), bad = max(fuzz, jump);
  s.x += wave(s.y) * .022 * bad + (hash(vec2(line, floor(time * 24.))) - .5) * .05 * bad * bad;
  float tear = smoothstep(.10, 0., abs(fract(s.y * .5 - time * .23) - .5)) * bad; s.x += tear * .16;
  float slip = jump * 1.3 + smoothstep(.55, 1., fuzz) * fract(time * .31); s.y = mod(s.y + 1. + slip * 2., 2.) - 1.;
  float gap = smoothstep(.985, 1., abs(s.y)) * step(.02, slip);
  vec3 col = vec3(.012, .014, .02);
  if (has > .5) {
    float d = 1.6 / view.x + .008 * bad;
    vec3 m = at(s); col = vec3(at(s + vec2(d, 0.)).r, m.g, at(s - vec2(d, 0.)).b);
    vec3 smear = at(s - vec2(5. / view.x, 0.)) + at(s - vec2(10. / view.x, 0.)); col = mix(col, vec3(dot(col, vec3(.3, .59, .11))) + (smear * .5 - dot(smear * .5, vec3(.3, .59, .11))), .45);
    col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), .75 * smoothstep(.2, .9, bad));
    col = (col - .5) * 1.10 + .53; col *= vec3(1.03, 1.0, .97);
  }
  col *= 1. - gap;
  vec2 grain = floor((c * .5 + .5) * view / vec2(2.6, 2.));
  float n = hash(grain + mod(floor(time * 30.), 97.) * vec2(17.3, 31.7)), flake = n * n * (.55 + .45 * hash(vec2(grain.y, floor(time * 30.))));
  float bars = .75 + .25 * sin(s.y * 5. + time * 3.);
  col = mix(col, vec3(flake * 1.15 * bars) * vec3(.93, .98, 1.08), clamp(snow + bad * .38 + tear * .6, 0., 1.));
  col += (n - .5) * .055;
  vec4 w = texture2D(words, turned(s) * .5 + .5); col = mix(col, w.rgb, w.a * (1. - snow * .8));
  col *= lit * (1. + 5. * smoothstep(.5, .0, on));
  // lines and the coloured dots of the tube
  float rows = view.y / 2.6; col *= .80 + .28 * pow(.5 + .5 * cos((c.y * .5 + .5) * rows * 6.2832), .7);
  float t = mod(floor(uv.x * view.x), 3.); col *= vec3(t < .5 ? 1.13 : .95, t > .5 && t < 1.5 ? 1.13 : .95, t > 1.5 ? 1.13 : .95);
  col *= 1. - .34 * pow(length(c * vec2(.72, .78)), 3.2);
  // the glass in front: a window somewhere in the room
  vec2 g = turned(c); float pane = smoothstep(-.02, .03, g.x + g.y * .34 + .62) * smoothstep(.03, -.02, g.x + g.y * .34 + .30) * smoothstep(-.95, -.35, -g.y);
  col += vec3(.85, .93, 1.) * (.055 * pane + .05 * smoothstep(.4, -1.2, g.y)) + .02;
  gl_FragColor = vec4(col * inside, 1.);
}`;

export function createCrt(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!g) return null;
  const prog = g.createProgram()!;
  for (const [t, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) {
    const s = g.createShader(t)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.warn("crt:", g.getShaderInfoLog(s));
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const l = g.getAttribLocation(prog, "p");
  g.enableVertexAttribArray(l);
  g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
  const tex = () => {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  };
  const pic = tex(), words = tex(), U = (n: string) => g.getUniformLocation(prog, n);
  const u = { view: U("view"), size: U("size"), side: U("side"), time: U("time"), snow: U("snow"), fuzz: U("fuzz"), jump: U("jump"), on: U("on"), has: U("has"), pic: U("pic"), words: U("words") };
  let has = false, last: unknown = null;
  return {
    /** what the machine writes over the picture */
    write: (c: HTMLCanvasElement) => { g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, words); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); },
    draw: (s: Screen, time: number) => {
      const k = s.source, moving = k instanceof HTMLVideoElement;
      if (k !== last) { has = false; last = null; }
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, pic);
      if (k && (moving ? k.readyState > 1 : last !== k)) { try { g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, k); has = true; last = k; } catch { /* keep the static */ } }
      g.viewport(0, 0, canvas.width, canvas.height);
      g.uniform1i(u.pic, 0);
      g.uniform1i(u.words, 1);
      g.uniform2f(u.view, canvas.width, canvas.height);
      g.uniform2f(u.size, s.size[0], s.size[1]);
      g.uniform1f(u.side, s.side ? 1 : 0);
      g.uniform1f(u.time, time % 300);
      g.uniform1f(u.has, has ? 1 : 0);
      for (const n of ["snow", "fuzz", "jump", "on"] as const) g.uniform1f(u[n], s[n]);
      g.drawArrays(g.TRIANGLES, 0, 3);
    },
  };
}
