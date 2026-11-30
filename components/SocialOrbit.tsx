"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Social } from "@/lib/site";
import { iconShape } from "./Icons";
import Logo from "./Logo";
import { useCopy } from "./SocialCard";
import { pop, swoosh } from "@/lib/sfx";

// "Where to find me" as a full-screen solar system.
// - Each social is a shaded 3D planet (some with Saturn rings or moons) on a tilted ring,
//   passing in front of / behind a glowing sun with a spinning corona.
// - Grab a planet and fling it: it slingshots around the sun with a comet trail, then gets
//   pulled back into orbit.
// - Hover (or keyboard focus) slows everything down and pops out a card with the details.
// - Click = warp-speed zoom, then the profile opens. Discord copies the username instead.
// - The whole system shifts a little with the mouse (depth), stars twinkle behind it.
// - Phones: tap a planet to show its card, then tap "Open". Reduced motion: still planets, no warp.

type Body = {
  ring: number; phase: number;
  mode: "orbit" | "held" | "free";
  x: number; y: number; vx: number; vy: number; freeAt: number;
  ox: number; oy: number; // leftover offset after a fling, fades to 0
  depth: number; // -1 (behind) .. 1 (in front)
  trail: { x: number; y: number }[];
};

const RING_TILT = [-14, 9, -4]; // degrees each ring is rotated, so they cross like a real system
const RING_SPEED = [0.42, 0.27, 0.18]; // radians per second (inner rings are faster)
const RING_SIZE = [0.5, 0.76, 1]; // ring radius as a share of the outer ring

// how each 3D logo looks: size, face colour (or gradient), the darker colour of its sides,
// how long one spin takes (seconds, negative = spins the other way) and its trail colour
type Look = { size: number; face: string | string[]; side: string; spin: number; trail: string };
const LOOK: Record<string, Look> = {
  instagram: { size: 1.12, face: ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"], side: "#7a1747", spin: 9, trail: "225,48,108" },
  snapchat: { size: 1.0, face: "#fffc00", side: "#8f8c00", spin: -7.5, trail: "255,252,0" },
  discord: { size: 0.9, face: "#7983f5", side: "#323c99", spin: 8.5, trail: "121,131,245" },
  x: { size: 0.92, face: "#f2f2f0", side: "#5c5c58", spin: -10, trail: "242,242,240" },
  tiktok: { size: 1.0, face: "#ffffff", side: "#c4163a", spin: 7, trail: "254,44,85" },
  youtube: { size: 1.2, face: "#ff1f45", side: "#7d0a1c", spin: -8, trail: "255,51,85" },
};
const LAYERS = 12; // slices that make up each 3D logo

// The ZTM logo as a solid 3D block, spinning, with the Z raised off both faces.
export function CoreBlock() {
  return (
    <div className="orbit-core" aria-hidden="true">
      <span className="oc-glow" />
      <span className="oc-shadow" />
      <div className="oc-tilt">
        <div className="oc-block">
          <span className="oc-face oc-front"><Logo size={64} /></span>
          <span className="oc-face oc-back"><Logo size={64} /></span>
          <span className="oc-side oc-right" />
          <span className="oc-side oc-left" />
          <span className="oc-side oc-top" />
          <span className="oc-side oc-bottom" />
          {/* rounded corners: each corner of the edge is a curve made of thin strips */}
          {CORNERS.map((c, k) => (
            <span
              key={k}
              className="oc-corner"
              style={{
                left: `calc(var(--S) * ${c.ax} + var(--r) * ${c.bx.toFixed(4)} - var(--seg) / 2)`,
                top: `calc(var(--S) * ${c.ay} + var(--r) * ${c.by.toFixed(4)} - var(--D) / 2)`,
                transform: `rotateZ(${c.rot.toFixed(2)}deg) rotateX(90deg)`,
              }}
            />
          ))}
          {/* raised Z on BOTH faces, so it has the same depth from the back */}
          {["front", "back"].map((side) =>
            Array.from({ length: Z_LAYERS }, (_, i) => (
              <svg key={`${side}${i}`} className={`oc-z oc-z-${side}${i === Z_LAYERS - 1 ? " is-top" : ""}`} viewBox="0 0 64 64" style={{ ["--i" as string]: i + 1 }}>
                <polygon points={Z_POINTS} />
              </svg>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// One social logo as a solid 3D object: the same shape stacked in thin slices.
// Front and back slices are the bright face, the ones between are the darker sides.
function Logo3D({ icon, id }: { icon: string; id: string }) {
  const shape = iconShape(icon);
  const l = look(icon);
  if (!shape) return null;
  const grad = Array.isArray(l.face);
  return (
    <span className="op-spin" style={{ ["--spin" as string]: `${Math.abs(l.spin)}s`, ["--dir" as string]: l.spin < 0 ? "reverse" : "normal" }}>
      {Array.from({ length: LAYERS }, (_, i) => {
        const face = i === 0 || i === LAYERS - 1;
        const fill = face ? (grad ? `url(#${id}-g)` : (l.face as string)) : l.side;
        return (
          <svg key={i} className={`op-layer${face ? " is-face" : ""}`} viewBox="0 0 24 24" style={{ ["--z" as string]: i - (LAYERS - 1) / 2 }}>
            {face && grad && (
              <defs>
                <linearGradient id={`${id}-g`} x1="0" y1="1" x2="1" y2="0">
                  {(l.face as string[]).map((c, k, all) => <stop key={k} offset={k / (all.length - 1)} stopColor={c} />)}
                </linearGradient>
              </defs>
            )}
            <path d={shape.d} transform={shape.transform} fill={fill} />
          </svg>
        );
      })}
    </span>
  );
}

// the Z from the logo (same shape as Logo.tsx), used for the raised 3D letter in the middle
const Z_POINTS = "11,14 43,14 43,22 22,42 43,42 43,50 11,50 11,42 32,22 11,22";
const Z_LAYERS = 9;

// The logo tile has rounded corners (radius r = 3/64 of its size), so the block's edge wraps
// round each corner as a curve of thin strips. ax/ay = which side of the block the corner is on
// (0 or 1 × size); bx/by = where on the curve this strip sits (× r); rot = which way it faces.
const SEGS = 5;
const CORNERS = [
  { ax: 0, ay: 0, cx: 1, cy: 1, from: 180 }, // top-left
  { ax: 1, ay: 0, cx: -1, cy: 1, from: 270 }, // top-right
  { ax: 1, ay: 1, cx: -1, cy: -1, from: 0 }, // bottom-right
  { ax: 0, ay: 1, cx: 1, cy: -1, from: 90 }, // bottom-left
].flatMap((c) =>
  Array.from({ length: SEGS }, (_, s) => {
    const deg = c.from + ((s + 0.5) / SEGS) * 90;
    const t = (deg * Math.PI) / 180;
    return { ax: c.ax, ay: c.ay, bx: c.cx + Math.cos(t), by: c.cy + Math.sin(t), rot: deg + 90 };
  })
);
const look = (icon: string): Look => LOOK[icon] ?? { size: 1, face: "#c6ff2e", side: "#5d7a0c", spin: 8, trail: "198,255,46" };

function parseCount(s?: string) {
  if (!s) return null;
  const m = s.trim().toLowerCase().match(/^([\d.,]+)\s*([km]?)$/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? { n: n * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1), unit: m[2] } : null;
}
function fmt(v: number, unit: string) {
  if (unit === "m") return `${(v / 1e6).toFixed(1)}m`;
  if (unit === "k") return `${(v / 1e3).toFixed(1)}k`;
  return Math.round(v).toLocaleString();
}

export default function SocialOrbit({ socials }: { socials: Social[] }) {
  const box = useRef<HTMLDivElement>(null);
  const fx = useRef<HTMLCanvasElement>(null); // stars + comet trails
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const countEl = useRef<HTMLElement>(null);
  const warp = useRef<HTMLCanvasElement>(null);
  const bodies = useRef<Body[]>([]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [active, setActive] = useState<number | null>(null); // planet whose card is showing
  const [pinned, setPinned] = useState(false); // card opened by a tap (phones) – stays until closed
  const activeRef = useRef<number | null>(null);
  activeRef.current = active;
  const { copied, copy } = useCopy();

  // ---- the animation loop ----
  useEffect(() => {
    const el = box.current, cv = fx.current;
    if (!el || !cv) return;
    const g = cv.getContext("2d")!;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = socials.length;
    bodies.current = socials.map((_, i) => ({
      ring: i % 3,
      phase: (i / n) * Math.PI * 2 + (i % 3) * 0.9,
      mode: "orbit", x: 0, y: 0, vx: 0, vy: 0, freeAt: 0, ox: 0, oy: 0, depth: 0, trail: [],
    }));
    // stars: position 0–1, size, twinkle phase, how far away (parallax)
    const stars = Array.from({ length: 240 }, () => ({
      x: Math.random(), y: Math.random(), r: Math.random() < 0.08 ? 1.8 : 0.5 + Math.random() * 0.9,
      tw: Math.random() * Math.PI * 2, d: 0.2 + Math.random() * 0.8, lime: Math.random() < 0.1,
    }));

    let W = 0, H = 0, rx = 0, k = 0.42, wide = true, dpr = 1;
    const size = () => {
      W = el.clientWidth;
      H = el.clientHeight;
      wide = W > 760;
      const edge = wide ? 110 : 52; // room for the bigger planets at the ends of the rings
      if (wide) {
        k = 0.42; // tilted, flat rings
        rx = Math.min(W / 2 - edge, (H / 2 - edge * 0.6) / k);
      } else {
        // phones are tall and narrow: stand the rings up so they fill the height
        rx = W / 2 - edge;
        k = Math.min(1.9, (H / 2 - edge) / rx);
      }
      el.style.setProperty("--rx", `${rx}px`);
      el.style.setProperty("--k", String(k));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr;
      cv.height = H * dpr;
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);

    // mouse parallax: -1..1 in each direction, eased
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      tmx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      tmy = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onLeave = () => { tmx = 0; tmy = 0; };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);

    const ringPoint = (ring: number, a: number) => {
      const r = rx * RING_SIZE[ring];
      const lx = Math.cos(a) * r, ly = Math.sin(a) * r * k;
      const t = (RING_TILT[ring] * Math.PI) / 180;
      return { x: W / 2 + lx * Math.cos(t) - ly * Math.sin(t), y: H / 2 + lx * Math.sin(t) + ly * Math.cos(t), depth: Math.sin(a) };
    };

    let time = 0, speed = 1, last = performance.now(), raf = 0, running = false;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const want = activeRef.current !== null ? 0.1 : 1; // everything slows to a crawl while a card is open
      speed += (want - speed) * Math.min(1, dt * 6);
      if (!calm) time += dt * speed;
      mx += (tmx - mx) * Math.min(1, dt * 3);
      my += (tmy - my) * Math.min(1, dt * 3);
      el.style.setProperty("--px", mx.toFixed(3));
      el.style.setProperty("--py", my.toFixed(3));

      // background: stars (drawn every frame so they twinkle and drift with the mouse)
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const s of stars) {
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s.tw + now / 900 * (0.6 + s.d)));
        g.fillStyle = s.lime ? `rgba(198,255,46,${a * 0.8})` : `rgba(242,242,240,${a * 0.7})`;
        g.beginPath();
        g.arc(s.x * W - mx * 18 * s.d, s.y * H - my * 12 * s.d, s.r, 0, Math.PI * 2);
        g.fill();
      }

      bodies.current.forEach((b, i) => {
        const node = els.current[i];
        if (!node) return;
        const a = b.phase + time * RING_SPEED[b.ring] * (b.ring === 1 ? -1 : 1);
        const home = ringPoint(b.ring, a);

        if (b.mode === "orbit") {
          const fade = Math.exp(-dt * 5); // any gap left over from a fling shrinks to nothing
          b.ox *= fade; b.oy *= fade;
          b.x = home.x + b.ox; b.y = home.y + b.oy;
          b.depth += (home.depth - b.depth) * Math.min(1, dt * 5);
        } else if (b.mode === "free") {
          // gravity towards the sun (the slingshot) + a pull back home that gets stronger over time
          const since = (now - b.freeAt) / 1000;
          const ramp = Math.min(1, since / 1.8) ** 2;
          const dx = W / 2 - b.x, dy = H / 2 - b.y;
          const d = Math.max(90, Math.hypot(dx, dy));
          const gr = 9e7 / (d * d * d) * (1 - ramp * 0.8);
          const spring = 34 * ramp, damp = 0.6 + 5 * ramp;
          b.vx += (dx * gr + (home.x - b.x) * spring - b.vx * damp) * dt;
          b.vy += (dy * gr + (home.y - b.y) * spring - b.vy * damp) * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          const m = node.offsetWidth / 2;
          if (b.x < m) { b.x = m; b.vx = Math.abs(b.vx) * 0.7; }
          if (b.x > W - m) { b.x = W - m; b.vx = -Math.abs(b.vx) * 0.7; }
          if (b.y < m) { b.y = m; b.vy = Math.abs(b.vy) * 0.7; }
          if (b.y > H - m) { b.y = H - m; b.vy = -Math.abs(b.vy) * 0.7; }
          b.depth += (1 - b.depth) * dt * 4;
          if (ramp >= 1 && Math.hypot(home.x - b.x, home.y - b.y) < 40 && Math.hypot(b.vx, b.vy) < 260) {
            b.mode = "orbit";
            b.ox = b.x - home.x; b.oy = b.y - home.y;
          }
        }

        const isActive = activeRef.current === i;
        const lifted = b.mode !== "orbit" || isActive;
        const near = (b.depth + 1) / 2; // 0 far .. 1 near
        // closer planets move more with the mouse = depth
        const px = lifted ? 0 : mx * (10 + 22 * near), py = lifted ? 0 : my * (6 + 12 * near);
        const sx = b.x + px, sy = b.y + py;
        const sc = lifted ? (isActive ? 1.22 : 1.1) : 0.62 + 0.42 * near;
        node.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
        node.style.zIndex = String(lifted ? 40 : b.depth > 0 ? 20 + Math.round(b.depth * 10) : 5 + Math.round(near * 4));
        node.style.filter = lifted ? "" : `brightness(${(0.55 + 0.45 * near).toFixed(2)})`;
        node.classList.toggle("is-flying", b.mode !== "orbit");

        // comet trail
        b.trail.push({ x: sx, y: sy });
        const max = b.mode === "orbit" ? 16 : 42;
        while (b.trail.length > max) b.trail.shift();
        if (b.trail.length > 2) {
          // a smooth tapered comet tail: one filled shape, wide at the planet and thin at the end
          const col = look(socials[i].icon).trail;
          const w0 = (node.offsetWidth / 2) * sc * (b.mode === "orbit" ? 0.45 : 0.9);
          const pts = b.trail;
          const left: { x: number; y: number }[] = [], right: { x: number; y: number }[] = [];
          for (let j = 0; j < pts.length; j++) {
            const p0 = pts[Math.max(0, j - 1)], p1 = pts[Math.min(pts.length - 1, j + 1)];
            let nx = -(p1.y - p0.y), ny = p1.x - p0.x;
            const len = Math.hypot(nx, ny) || 1;
            nx /= len; ny /= len;
            const w = w0 * (j / (pts.length - 1));
            left.push({ x: pts[j].x + nx * w, y: pts[j].y + ny * w });
            right.push({ x: pts[j].x - nx * w, y: pts[j].y - ny * w });
          }
          const tail = pts[0], head = pts[pts.length - 1];
          const grad = g.createLinearGradient(tail.x, tail.y, head.x, head.y);
          grad.addColorStop(0, `rgba(${col},0)`);
          grad.addColorStop(1, `rgba(${col},${b.mode === "orbit" ? 0.22 : 0.6})`);
          g.fillStyle = grad;
          g.beginPath();
          g.moveTo(left[0].x, left[0].y);
          for (const p of left) g.lineTo(p.x, p.y);
          for (let j = right.length - 1; j >= 0; j--) g.lineTo(right[j].x, right[j].y);
          g.closePath();
          g.fill();
        }

        // the card follows its planet
        if (isActive && card.current) {
          const right = sx < W * 0.6;
          const off = (node.offsetWidth / 2) * sc + 18;
          card.current.style.transform = `translate(${right ? sx + off : sx - off}px, ${sy}px) translate(${right ? "0" : "-100%"}, -50%)`;
        }
      });
      raf = running ? requestAnimationFrame(step) : 0;
    };

    const io = new IntersectionObserver(([e]) => {
      running = e.isIntersecting; // only animate while the section is on screen
      if (running && !raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    });
    io.observe(el);
    step(performance.now()); // place everything once straight away

    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [socials]);

  // ---- warp speed, then open ----
  const go = (s: Social, from: HTMLElement) => {
    if (s.copy) {
      copy(s.handle);
      pop();
      return;
    }
    const open = () => {
      const w = window.open(s.url, "_blank");
      if (w) w.opener = null;
      else window.location.href = s.url; // popup blocked: open here instead
    };
    const c = warp.current;
    if (!c || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return open();
    swoosh();
    const r = from.getBoundingClientRect();
    const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    c.classList.add("is-on");
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const stars = Array.from({ length: 280 }, () => ({
      a: Math.random() * Math.PI * 2, d: Math.random() * 40, v: 200 + Math.random() * 900, lime: Math.random() < 0.35,
    }));
    const start = performance.now();
    const DUR = 560;
    const frame = (now: number) => {
      const t = (now - start) / DUR;
      g.fillStyle = `rgba(10,10,10,${Math.min(1, 0.25 + t)})`;
      g.fillRect(0, 0, innerWidth, innerHeight);
      const boost = 1 + t * t * 14;
      for (const s2 of stars) {
        const d0 = s2.d;
        s2.d += s2.v * boost * 0.016;
        g.strokeStyle = s2.lime ? "#c6ff2e" : "rgba(242,242,240,.9)";
        g.lineWidth = s2.lime ? 2 : 1.2;
        g.beginPath();
        g.moveTo(ox + Math.cos(s2.a) * d0, oy + Math.sin(s2.a) * d0);
        g.lineTo(ox + Math.cos(s2.a) * s2.d, oy + Math.sin(s2.a) * s2.d);
        g.stroke();
      }
      if (t < 1) requestAnimationFrame(frame);
      else { open(); c.classList.remove("is-on"); }
    };
    requestAnimationFrame(frame);
  };

  // ---- grabbing + flinging ----
  const down = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const el = box.current, node = e.currentTarget, b = bodies.current[i];
    if (!el || !b) return;
    const r = el.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, t0 = performance.now();
    let px = sx, py = sy, pt = t0, moved = false, vx = 0, vy = 0;
    node.setPointerCapture(e.pointerId);

    const move = (m: PointerEvent) => {
      if (!moved && Math.hypot(m.clientX - sx, m.clientY - sy) > 6) {
        moved = true;
        b.mode = "held";
        setActive(null);
        setPinned(false);
        node.classList.add("is-held");
      }
      if (!moved) return;
      const now = performance.now(), dt = Math.max(1, now - pt) / 1000;
      vx = vx * 0.4 + ((m.clientX - px) / dt) * 0.6;
      vy = vy * 0.4 + ((m.clientY - py) / dt) * 0.6;
      px = m.clientX; py = m.clientY; pt = now;
      b.x = m.clientX - r.left;
      b.y = m.clientY - r.top;
    };
    const up = () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      node.classList.remove("is-held");
      if (moved) {
        const cap = (v: number) => Math.max(-3600, Math.min(3600, v));
        b.vx = cap(vx); b.vy = cap(vy);
        b.mode = "free";
        b.freeAt = performance.now();
        if (Math.hypot(vx, vy) > 600) swoosh();
        return;
      }
      if (e.pointerType === "mouse") go(socials[i], node); // a click, not a drag
      else if (activeRef.current === i && pinned) go(socials[i], node);
      else { setActive(i); setPinned(true); }
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
  };

  // tap outside a planet closes a pinned card (phones)
  useEffect(() => {
    if (!pinned) return;
    const off = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest(".orbit-planet, .orbit-card")) { setActive(null); setPinned(false); }
    };
    window.addEventListener("pointerdown", off);
    return () => window.removeEventListener("pointerdown", off);
  }, [pinned]);

  // follower count rolls up when a card opens
  const cur = active !== null ? socials[active] : null;
  useEffect(() => {
    const target = parseCount(cur?.followers);
    const el = countEl.current;
    if (!target || !el) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      el.textContent = t < 1 ? fmt(target.n * (1 - Math.pow(1 - t, 3)), target.unit) : cur!.followers!;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cur]);

  return (
    <>
    {/* DESKTOP: the orbit (hidden on phones by CSS) */}
    <div className="orbit" ref={box}>
      <span className="orbit-bigtext" aria-hidden="true">FIND ME</span>
      <canvas className="orbit-fx" ref={fx} aria-hidden="true" />

      {/* the rings – sized from the same --rx / --k the planets use */}
      {RING_SIZE.map((m, r) => (
        <span key={r} className="orbit-ring" style={{ ["--m" as string]: m, ["--tilt" as string]: `${RING_TILT[r]}deg` }} aria-hidden="true" />
      ))}

      <CoreBlock />

      {socials.map((s, i) => {
        const l = look(s.icon);
        return (
          <button
            key={s.name}
            ref={(n) => { els.current[i] = n; }}
            type="button"
            className={`orbit-planet brand-${s.icon}`}
            style={{ ["--size" as string]: l.size }}
            aria-label={s.copy ? `Copy ${s.name} username ${s.handle}` : `${s.name}: ${s.handle} (opens in a new tab)`}
            onPointerDown={down(i)}
            onPointerEnter={(e) => { if (e.pointerType === "mouse" && !pinned) setActive(i); }}
            onPointerLeave={(e) => { if (e.pointerType === "mouse" && !pinned) setActive(null); }}
            onFocus={() => setActive(i)}
            onBlur={() => { if (!pinned) setActive(null); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(s, e.currentTarget); } }}
          >
            <span className="op-glow" aria-hidden="true" />
            <span className="op-tilt" aria-hidden="true">
              <Logo3D icon={s.icon} id={`orb-${s.icon}`} />
            </span>
            <span className="op-name" aria-hidden="true">{s.name}</span>
          </button>
        );
      })}

      <div className={`orbit-card ${cur ? "is-on" : ""} ${cur ? `brand-${cur.icon}` : ""}`} ref={card} aria-hidden={!cur}>
        {cur && (
          <>
            <span className="ocd-name">{cur.name}</span>
            <span className="ocd-handle">{copied && cur.copy ? "Copied ✓" : cur.handle}</span>
            {cur.followers ? (
              <span className="ocd-count">
                <b ref={countEl}>{cur.followers}</b> {cur.followersLabel ?? "followers"}
              </span>
            ) : null}
            {pinned ? (
              <button type="button" className="ocd-go" onClick={(e) => go(cur, els.current[active!] ?? e.currentTarget)}>
                {cur.copy ? "Copy username" : "Open ↗"}
              </button>
            ) : (
              <span className="ocd-hint">{cur.copy ? "Click to copy" : "Click to warp there"} · or fling it</span>
            )}
          </>
        )}
      </div>

    </div>

    {/* PHONES: the spinning ZTM block on top, then a grid of big spinning 3D logos.
        One tap warps straight to the profile (Discord copies the username). */}
    <div className="soc-stack">
      <span className="ss-bigtext" aria-hidden="true">FIND ME</span>
      <div className="ss-hero">
        <CoreBlock />
      </div>
      <div className="ss-grid">
        {socials.map((s, i) => (
          <button
            key={s.name}
            type="button"
            className={`ss-item brand-${s.icon}`}
            style={{ ["--d" as string]: `${i * -0.7}s` }}
            onClick={(e) => go(s, e.currentTarget)}
            aria-label={s.copy ? `Copy ${s.name} username ${s.handle}` : `${s.name}: ${s.handle} (opens in a new tab)`}
          >
            <span className="ss-logo" aria-hidden="true">
              <span className="op-glow" />
              <span className="op-tilt">
                <Logo3D icon={s.icon} id={`stk-${s.icon}`} />
              </span>
            </span>
            <span className="ss-name">{s.name}</span>
            <span className="ss-handle">{copied && s.copy ? "Copied ✓" : s.handle}</span>
            {s.followers ? <span className="ss-count"><b>{s.followers}</b> {s.followersLabel ?? "followers"}</span> : null}
            <span className="ss-go" aria-hidden="true">{s.copy ? "Tap to copy" : "Open ↗"}</span>
          </button>
        ))}
      </div>
    </div>

    {mounted && createPortal(<canvas className="warp" ref={warp} aria-hidden="true" />, document.body)}
    </>
  );
}
