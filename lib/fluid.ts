// The beer itself: a couple of thousand little blobs of liquid that push each other apart when
// they're squashed and drag each other along when they move ("double density relaxation").
// Nothing here draws anything. lib/pint.ts moves the glass, and draws the result.

export type Box = { l: number; t: number; r: number; b: number };
/** The glass. x,y = middle of the inside of its base, a = tilt. Heights are measured up from there. */
export type Vessel = {
  x: number; y: number; a: number;
  tall: number; wall: number; base: number; // inside height, wall and base thickness
  wide: (h: number) => number; // half the inside width at a height
};
export type Fluid = ReturnType<typeof createFluid>;
const LOOSE = 0, IN = 1, BESIDE = 2; // in the glass, outside right next to it, or anywhere else

export function createFluid(max: number, gap: number) {
  const x = new Float32Array(max), y = new Float32Array(max), vx = new Float32Array(max), vy = new Float32Array(max);
  const ox = new Float32Array(max), oy = new Float32Array(max); // where it was
  const foam = new Float32Array(max), age = new Float32Array(max), where = new Uint8Array(max);
  const rho = new Float32Array(max), near = new Float32Array(max), froth = new Float32Array(max), ax = new Float32Array(max), ay = new Float32Array(max);
  const R = gap * 2.2, R1 = 1 / R, skin = gap * 0.45, REST = 2.12;
  const most = max * 14, pa = new Int32Array(most), pb = new Int32Array(most), pq = new Float32Array(most), pu = new Float32Array(most), pv = new Float32Array(most);
  let cells = new Int32Array(1), heads = new Int32Array(1);
  const cellOf = new Int32Array(max), order = new Int32Array(max), sx = new Float32Array(max), sy = new Float32Array(max);
  let W = 1, H = 1, n = 0, columns = 1, rows = 1, energy = 0;
  let boxes: Box[] = [];
  const hits = { count: 0, hard: 0 }; // drops landing since last asked, for the sound

  const DT = 1 / 240;
  const STIFF = gap * 0.3, NEAR = gap * 0.15, STICK = 0.07, FROTHY = 0.04, FAST = 2300, CAP = 0.12;

  const step = (g: Vessel, was: Vessel, gx: number, gy: number, k1: number) => {
    const x1 = was.x + (g.x - was.x) * k1, y1 = was.y + (g.y - was.y) * k1, a1 = was.a + (g.a - was.a) * k1;
    // ---- move everything, then work out who's near whom ----
    for (let i = 0; i < n; i++) {
      const lift = foam[i] * (1 - froth[i]) * 0.8; // bubbles float up through beer
      vx[i] += (gx * (1 - lift)) * DT + ax[i];
      vy[i] += (gy * (1 - lift)) * DT + ay[i];
      const sp = vx[i] * vx[i] + vy[i] * vy[i];
      if (sp > FAST * FAST) { const k = FAST / Math.sqrt(sp); vx[i] *= k; vy[i] *= k; }
      ox[i] = x[i]; oy[i] = y[i];
      x[i] += vx[i] * DT; y[i] += vy[i] * DT;
      rho[i] = near[i] = froth[i] = ax[i] = ay[i] = 0;
    }
    heads.fill(0);
    for (let i = 0; i < n; i++) {
      const cx = Math.max(0, Math.min(columns - 1, (x[i] * R1) | 0)), cy = Math.max(0, Math.min(rows - 1, ((y[i] + 200) * R1) | 0));
      heads[(cellOf[i] = cy * columns + cx) + 1]++;
    }
    for (let c = 1; c < heads.length; c++) heads[c] += heads[c - 1];
    cells.set(heads);
    for (let i = 0; i < n; i++) order[cells[cellOf[i]]++] = i;
    let pairs = 0;
    const RR = R * R;
    for (let k = 0; k < n; k++) { const i = order[k]; sx[k] = x[i]; sy[k] = y[i]; }
    for (let k = 0; k < n; k++) {
      const i = order[k], cell = cellOf[i], px = sx[k], py = sy[k], col = cell % columns, wi = where[i], fi = foam[i];
      let r = 0, nr = 0, fr = 0;
      // the rest of this cell and the one to the right, then the three below
      const below = cell + columns, last = columns * rows;
      for (let part = 0; part < 2; part++) {
        let from = k + 1, to = heads[cell + (col < columns - 1 ? 2 : 1)];
        if (part) { if (below >= last) break; from = heads[below - (col ? 1 : 0)]; to = heads[below + (col < columns - 1 ? 2 : 1)]; }
        for (let m = from; m < to; m++) {
          const dx = sx[m] - px, dy = sy[m] - py, d2 = dx * dx + dy * dy;
          if (d2 >= RR) continue;
          const j = order[m];
          if (wi !== where[j] && wi + where[j] === 3) continue; // there's glass between them
          if (pairs >= most) break;
          const d = Math.sqrt(d2) + 0.001, q = 1 - d * R1, qq = q * q, inv = 1 / d;
          pa[pairs] = i; pb[pairs] = j; pq[pairs] = q; pu[pairs] = dx * inv; pv[pairs++] = dy * inv;
          r += qq; nr += qq * q; fr += qq * foam[j];
          rho[j] += qq; near[j] += qq * q; froth[j] += qq * fi;
        }
      }
      rho[i] += r; near[i] += nr; froth[i] += fr;
    }
    for (let i = 0; i < n; i++) froth[i] = rho[i] > 0.01 ? froth[i] / rho[i] : 1;
    // ---- push apart where it's squashed, and drag neighbours along ----
    const gl = Math.hypot(gx, gy) || 1, ux = -gx / gl, uy = -gy / gl;
    for (let k = 0; k < pairs; k++) {
      const i = pa[k], j = pb[k], q = pq[k];
      let push = STIFF * (rho[i] + rho[j] - REST * 2) * 0.5 * q;
      const crowd = Math.min(1, (REST * 2) / (rho[i] + rho[j])); // many neighbours share the work, or it blows up
      if (push < 0) push *= 0.03; // only clings together a little
      push = Math.min(gap * CAP, (push + NEAR * (near[i] + near[j]) * 0.5 * q * q) * crowd);
      // bubbles work their way up by swapping places with the beer above them
      const rise = pu[k] * ux + pv[k] * uy, fi = foam[i], fj = foam[j];
      if (rise > 0.12 ? fi > fj + 0.1 : rise < -0.12 && fj > fi + 0.1) if (where[i] === IN && Math.random() < 0.07) { foam[i] = fj; foam[j] = fi; }
      const mx = pu[k] * push * 0.5, my = pv[k] * push * 0.5;
      x[i] -= mx; y[i] -= my; x[j] += mx; y[j] += my;
      const s = (STICK + FROTHY * foam[i] * foam[j]) * q * crowd, dvx = (vx[j] - vx[i]) * s, dvy = (vy[j] - vy[i]) * s;
      ax[i] += dvx; ay[i] += dvy; ax[j] -= dvx; ay[j] -= dvy;
    }
    // ---- the glass, the words on the page, the floor ----
    const c = Math.cos(a1), s = Math.sin(a1), far = g.tall + g.base + 60;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - x1, dy = y[i] - y1;
      let grip = 0;
      if (where[i] === IN || dx * dx + dy * dy < far * far) {
        let lx = dx * c + dy * s, up = dx * s - dy * c;
        if (where[i] !== IN) {
          where[i] = LOOSE;
          if (up > -g.base - skin && up < g.tall) {
            const w = g.wide(up), out = w + g.wall + skin;
            if (Math.abs(lx) < w && up > g.tall - 16) where[i] = IN;
            else if (Math.abs(lx) < out) {
              if (out - Math.abs(lx) < up + g.base + skin) lx = lx < 0 ? -out : out; else up = -g.base - skin;
              where[i] = BESIDE; grip = 0.03;
            } else if (Math.abs(lx) < out + R) where[i] = BESIDE;
          }
        }
        if (where[i] === IN) {
          if (up > g.tall + 1) where[i] = LOOSE;
          else {
            if (up < skin) { up = skin; grip = 0.02; }
            const lim = g.wide(up) - skin;
            if (lx > lim) { lx = lim; grip = 0.02; } else if (lx < -lim) { lx = -lim; grip = 0.02; }
          }
        }
        if (grip) { x[i] = x1 + lx * c + up * s; y[i] = y1 + lx * s - up * c; }
      } else where[i] = LOOSE;
      if (where[i] !== IN) {
        for (let b = 0; b < boxes.length; b++) {
          const o = boxes[b];
          if (x[i] < o.l - skin || x[i] > o.r + skin || y[i] < o.t - skin || y[i] > o.b + skin) continue;
          const l = x[i] - o.l + skin, r = o.r + skin - x[i], t = y[i] - o.t + skin, d = o.b + skin - y[i], m = Math.min(l, r, t, d);
          if (m === t) { if (vy[i] > 260) { hits.count++; hits.hard = Math.max(hits.hard, vy[i]); } y[i] = o.t - skin; } else if (m === l) x[i] = o.l - skin; else if (m === r) x[i] = o.r + skin; else y[i] = o.b + skin;
          grip = 0.035;
        }
        if (y[i] > H - skin) { if (vy[i] > 260) { hits.count++; hits.hard = Math.max(hits.hard, vy[i]); } y[i] = H - skin - Math.random() * 0.2; grip = 0.012; }
        if (x[i] < skin) x[i] = skin; else if (x[i] > W - skin) x[i] = W - skin;
      }
      const keep = (1 - grip) / DT;
      vx[i] = (x[i] - ox[i]) * keep;
      vy[i] = (y[i] - oy[i]) * keep;
    }
  };

  const drop = (i: number) => { // take one away: the last one moves into its place
    n--;
    if (i === n) return;
    x[i] = x[n]; y[i] = y[n]; vx[i] = vx[n]; vy[i] = vy[n]; foam[i] = foam[n]; age[i] = age[n]; where[i] = where[n]; ax[i] = ax[n]; ay[i] = ay[n]; froth[i] = froth[n];
  };

  return {
    x, y, vx, vy, foam, where, gap, hits,
    get n() { return n; },
    /** how lively it is: 0 = still */
    get energy() { return energy; },
    resize: (w: number, h: number) => { W = w; H = h; columns = Math.ceil(w * R1) + 1; rows = Math.ceil((h + 200) * R1) + 1; heads = new Int32Array(columns * rows + 2); cells = new Int32Array(columns * rows + 2); },
    solids: (b: Box[]) => { boxes = b; },
    add: (px: number, py: number, vxx: number, vyy: number, f: number, inside = false) => {
      if (n >= max) return false;
      x[n] = px; y[n] = py; vx[n] = vxx; vy[n] = vyy; foam[n] = f; age[n] = 0; where[n] = inside ? IN : LOOSE; ax[n] = ay[n] = 0; froth[n] = 1; n++;
      return true;
    },
    inGlass: () => { let k = 0; for (let i = 0; i < n; i++) if (where[i] === IN) k++; return k; },
    clear: () => { n = 0; },
    /** Runs `count` steps of 1/240 of a second, while the glass goes from `was` to `g`. */
    tick: (g: Vessel, was: Vessel, gx: number, gy: number, drain: number, count: number) => {
      for (let s = 1; s <= count; s++) step(g, was, gx, gy, s / count);
      let sum = 0, gone = drain;
      for (let i = n - 1; i >= 0; i--) {
        const sp = Math.abs(vx[i]) + Math.abs(vy[i]);
        sum += sp;
        age[i] += count * DT;
        if (where[i] === IN) {
          foam[i] = Math.max(0, foam[i] - 0.000028 * count);
          if (sp > 620 && rho[i] < 1.9 && Math.random() < 0.0015 * count) foam[i] = Math.max(foam[i], 0.9); // knock it about and it froths
        } else {
          foam[i] *= 1 - 0.0015 * count;
          if (gone > 0 && age[i] > 3 && y[i] > H - gap * 1.6 && Math.random() < 0.25) { drop(i); gone--; }
        }
      }
      energy = n ? sum / n : 0;
    },
  };
}
