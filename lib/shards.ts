// Breaks the pint glass into pieces. Points are scattered over it, thickest where it was hit, and each
// piece is the part of the glass nearest to its point, which is roughly how glass really cracks.
export type Shard = {
  shape: Path2D; pic: HTMLCanvasElement; ix: number; iy: number; // its outline, and where the picture goes behind it
  cx: number; cy: number; r: number; // middle (across, up) in the glass's own directions, and size
  x: number; y: number; a: number; f: number; // on the page: place, turn, and how far it has flipped over
  vx: number; vy: number; va: number; vf: number;
  age: number; life: number; still: number;
};
type P = [number, number];

export function shatter(o: { outline: (up: number) => number; tall: number; base: number; hx: number; hy: number; pic: HTMLCanvasElement; left: number; top: number; scale: number; pieces: number }): Shard[] {
  const { outline, tall, base } = o, hull: P[] = [];
  for (let k = 0; k <= 16; k++) { const up = -base + ((tall + base) * k) / 16; hull.push([outline(up), up]); }
  for (let k = 16; k >= 0; k--) { const up = -base + ((tall + base) * k) / 16; hull.push([-outline(up), up]); }
  const sites: P[] = [], hy = Math.max(-base, Math.min(tall, o.hy));
  for (let k = 0; k < o.pieces; k++) {
    let up = -base + Math.random() * (tall + base);
    if (k % 5 > 1) up = hy + (Math.random() + Math.random() - 1) * tall * 0.34;
    up = Math.max(-base * 0.5, Math.min(tall, up));
    if (up < 0 && Math.random() < 0.6) up = -up; // the thick foot breaks into a few big lumps
    sites.push([(Math.random() * 2 - 1) * outline(up), up]);
  }
  const out: Shard[] = [];
  sites.forEach(([sx, sy], i) => {
    let cell = hull;
    for (let j = 0; j < sites.length && cell.length > 2; j++) {
      if (j === i) continue;
      const nx = sites[j][0] - sx, ny = sites[j][1] - sy, m = (nx * (sites[j][0] + sx) + ny * (sites[j][1] + sy)) / 2, next: P[] = [];
      for (let k = 0; k < cell.length; k++) {
        const p = cell[k], q = cell[(k + 1) % cell.length], a = p[0] * nx + p[1] * ny - m, b = q[0] * nx + q[1] * ny - m;
        if (a <= 0) next.push(p);
        if (a < 0 !== b < 0) { const t = a / (a - b); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      cell = next;
    }
    if (cell.length < 3) return;
    let cx = 0, cy = 0, r = 0;
    for (const p of cell) { cx += p[0] / cell.length; cy += p[1] / cell.length; }
    const shape = new Path2D();
    cell.forEach((p, k) => { const x = p[0] - cx, y = cy - p[1]; r = Math.max(r, Math.hypot(x, y)); if (k) shape.lineTo(x, y); else shape.moveTo(x, y); });
    shape.closePath();
    if (r < 2) return;
    out.push({ shape, pic: o.pic, ix: o.left - cx, iy: cy - o.top, cx, cy, r, x: 0, y: 0, a: 0, f: 0, vx: 0, vy: 0, va: 0, vf: 0, age: 0, life: 6.5 + Math.random() * 2.5, still: 0 });
  });
  return out;
}
