"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { peel, slap, swoosh } from "@/lib/sfx";
import { createPeeler, takePicture, type Peeler } from "@/lib/peel";
import Logo from "./Logo";

// Stickers on the first screen that visitors can peel off, wave about, throw and stick back down.
// - Hover: the nearest corner lifts. Pull: it peels over from that side, then pops off.
// - Let go gently and it sticks where it is. Throw it and it bounces off the edges, then sticks.
// Only the sticker being touched is drawn as a bendy sheet (lib/peel.ts); the rest are plain.
// Pure decoration (hidden from screen readers). The "now playing" sticker only appears
// when Spotify really says a song is playing – it reuses the data LiveStatus already loads.

type NowPlaying = { playing?: boolean; isPlaying?: boolean; track?: { title: string; artists: string } };

type Body = { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; h: number };

const Star = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%">
    <path d="M50 3l13 31 33 3-25 22 8 33-29-18-29 18 8-33L4 37l33-3z" style={{ fill: "var(--acid)" }} stroke="#0a0a0a" strokeWidth="4" strokeLinejoin="round" />
  </svg>
);
const Smiley = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%">
    <circle cx="50" cy="50" r="46" fill="#f2f2f0" stroke="#0a0a0a" strokeWidth="4" />
    <circle cx="35" cy="40" r="6" fill="#0a0a0a" />
    <circle cx="65" cy="40" r="6" fill="#0a0a0a" />
    <path d="M28 60q22 22 44 0" fill="none" stroke="#0a0a0a" strokeWidth="6" strokeLinecap="round" />
  </svg>
);
const Bolt = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%">
    <path d="M58 4L16 58h28l-8 38 46-56H54z" style={{ fill: "var(--acid)" }} stroke="#0a0a0a" strokeWidth="4" strokeLinejoin="round" />
  </svg>
);
const Arrow = () => (
  <svg viewBox="0 0 100 100" width="100%" height="100%">
    <rect x="4" y="4" width="92" height="92" fill="#0a0a0a" stroke="#f2f2f0" strokeWidth="5" />
    <path d="M30 70L70 30M40 30h30v30" fill="none" style={{ stroke: "var(--acid)" }} strokeWidth="9" strokeLinecap="square" />
  </svg>
);

// Cut-out photo stickers (files live in /public/stickers)
const Pic = ({ src, w, h }: { src: string; w: number; h: number }) => (
  // width/height give the right shape before the picture has loaded
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} alt="" width={w} height={h} draggable={false} />
);

type Def = { id: string; at: [number, number]; atPhone: [number, number]; rot: number; cls: string; node: ReactNode };

const DEFS: Def[] = [
  { id: "logo", at: [0.225, 0.6], atPhone: [0.04, 0.3], rot: -12, cls: "stk-logo", node: <Logo size={64} tile /> },
  { id: "name", at: [0.985, 0.33], atPhone: [0.98, 0.0], rot: 6, cls: "stk-name", node: <span>ZENON™</span> },
  { id: "star", at: [0, 0.34], atPhone: [0.0, 0.0], rot: 14, cls: "stk-shape", node: <Star /> },
  { id: "smile", at: [0.7, 0.99], atPhone: [0.34, 0.35], rot: -10, cls: "stk-shape", node: <Smiley /> },
  { id: "bolt", at: [0.355, 0.4], atPhone: [0, 0], rot: -6, cls: "stk-shape", node: <Bolt /> },
  { id: "arrow", at: [0.86, 0.53], atPhone: [0, 0], rot: 10, cls: "stk-shape stk-small", node: <Arrow /> },
  { id: "fred", at: [0, 1], atPhone: [0.29, 0.0], rot: -7, cls: "stk-photo stk-fred", node: <Pic src="/stickers/fred.webp" w={742} h={420} /> },
  { id: "sam", at: [1, 1], atPhone: [0, 0], rot: 6, cls: "stk-photo stk-sam", node: <Pic src="/stickers/sam.webp" w={560} h={313} /> },
  { id: "cat", at: [0.125, 0.4], atPhone: [0.62, 0.0], rot: 9, cls: "stk-photo stk-cat", node: <Pic src="/stickers/cat.webp" w={318} h={440} /> },
  { id: "brain", at: [0.985, 0.5], atPhone: [0, 0], rot: -5, cls: "stk-photo stk-brain", node: <Pic src="/stickers/brain.webp" w={440} h={304} /> },
  // meme pack #2
  { id: "boomcat", at: [0, 0.66], atPhone: [0, 0], rot: -4, cls: "stk-photo stk-boomcat", node: <Pic src="/stickers/boomcat.webp" w={584} h={600} /> },
  { id: "rocker", at: [0.775, 0.98], atPhone: [0, 0], rot: 7, cls: "stk-photo stk-rocker", node: <Pic src="/stickers/rocker.webp" w={408} h={600} /> },
  { id: "fedora", at: [0.985, 0.74], atPhone: [0, 0], rot: 5, cls: "stk-photo stk-fedora", node: <Pic src="/stickers/fedora.webp" w={391} h={600} /> },
  { id: "jensen", at: [0.155, 0.98], atPhone: [0, 0], rot: -3, cls: "stk-photo stk-jensen", node: <Pic src="/stickers/jensen.webp" w={600} h={360} /> },
  { id: "crylaugh", at: [0.31, 0.99], atPhone: [0.86, 0.36], rot: 12, cls: "stk-photo stk-crylaugh", node: <Pic src="/stickers/crylaugh.webp" w={582} h={600} /> },
  { id: "cement", at: [0.79, 0.7], atPhone: [0, 0], rot: 4, cls: "stk-photo stk-cement", node: <Pic src="/stickers/cement.webp" w={600} h={575} /> },
  { id: "ps3", at: [0.885, 0.8], atPhone: [0, 0], rot: -6, cls: "stk-photo stk-ps3", node: <Pic src="/stickers/ps3.webp" w={600} h={352} /> },
  { id: "pulley", at: [0.72, 0.02], atPhone: [0, 0], rot: -8, cls: "stk-photo stk-pulley", node: <Pic src="/stickers/pulley.webp" w={480} h={600} /> },
  { id: "bbq", at: [0.245, 0.8], atPhone: [0, 0], rot: 3, cls: "stk-photo stk-bbq", node: <Pic src="/stickers/bbq.webp" w={505} h={600} /> },
  { id: "monkey", at: [0.115, 0.74], atPhone: [0, 0], rot: -6, cls: "stk-photo stk-monkey", node: <Pic src="/stickers/monkey.webp" w={497} h={550} /> },
];

// ---- Phones: a different random set every visit ----
// Logo + name always show. The other spots are filled at random (preferring stickers that
// weren't shown last visit), "wide" spots get landscape stickers, "small" spots the rest.
// Spots sit around the portrait, clear of the face, the speech bubble and the social buttons.
const PHONE_FIXED: Record<string, [number, number]> = { logo: [0.03, 0.46], name: [0.98, 0.37] };
const PHONE_SPOTS: { at: [number, number]; wide: boolean }[] = [
  { at: [0.99, 0.47], wide: false }, // beside the head
  { at: [0.0, 0.6], wide: false },
  { at: [1.0, 0.61], wide: false },
  { at: [0.0, 0.8], wide: true }, // on the shoulders
  { at: [1.0, 0.8], wide: true },
  { at: [0.0, 1], wide: false },
  { at: [0.36, 1], wide: true },
  { at: [1.0, 1], wide: false },
];
const WIDE = new Set(["fred", "sam", "jensen", "ps3", "brain"]);
const SQUARE = new Set(["name", "logo", "arrow", "song", "cement", "ps3", "boomcat", "fedora"]);
const LAST_KEY = "zt-phone-stickers";

let thisVisit: Record<string, [number, number]> | null = null; // pick once per page load

function pickPhone(): Record<string, [number, number]> {
  if (thisVisit) return thisVisit;
  let last: string[] = [];
  try { last = JSON.parse(localStorage.getItem(LAST_KEY) || "[]"); } catch {}
  const pool = DEFS.map((d) => d.id).filter((id) => !(id in PHONE_FIXED));
  // shuffle, then put last visit's stickers at the back of the queue
  const order = pool.map((id) => ({ id, r: Math.random() + (last.includes(id) ? 1 : 0) })).sort((a, b) => a.r - b.r).map((o) => o.id);
  const wide = order.filter((id) => WIDE.has(id));
  const small = order.filter((id) => !WIDE.has(id));
  const pick: Record<string, [number, number]> = { ...PHONE_FIXED };
  for (const spot of PHONE_SPOTS) {
    const id = (spot.wide ? wide : small).shift();
    if (id) pick[id] = spot.at;
  }
  try { localStorage.setItem(LAST_KEY, JSON.stringify(Object.keys(pick))); } catch {}
  return (thisVisit = pick);
}

export default function Stickers() {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<Record<string, HTMLDivElement | null>>({});
  const bodies = useRef<Record<string, Body>>({});
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);
  const [np, setNp] = useState<NowPlaying | null>(null);
  const [phonePick, setPhonePick] = useState<Record<string, [number, number]>>({});
  const pickRef = useRef<Record<string, [number, number]>>({});
  const kick = useRef<() => void>(() => {});
  const sheet = useRef<HTMLCanvasElement>(null);

  // Live song from LiveStatus (no extra Spotify requests)
  useEffect(() => {
    const on = (e: Event) => setNp((e as CustomEvent<NowPlaying>).detail);
    window.addEventListener("zt-nowplaying", on);
    return () => window.removeEventListener("zt-nowplaying", on);
  }, []);
  const song = np?.playing && np.track ? np.track : null;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const isPhone = window.matchMedia("(max-width: 760px)").matches;
    setPhone(isPhone);
    if (isPhone) {
      bodies.current = {}; // fresh positions for the new random set
      pickRef.current = pickPhone();
      setPhonePick(pickRef.current);
    }
    let raf = 0;
    let last = performance.now();
    let dragging: string | null = null;

    // ---- the one sticker that's currently bending ----
    type Bend = {
      id: string; how: "lift" | "peel" | "held" | "fly" | "land";
      dir: [number, number]; // the peeled edge faces this way (in the sticker's own directions)
      far: number; // half its length in that direction
      m: number; mv: number; // how much has peeled, and how fast that's changing
      tube: number; lift: number; big: number;
      px: number; py: number; gx: number; gy: number; // the hand: now, and where it grabbed
      slapped: boolean;
    };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let bend: Bend | null = null;
    let peeler: Peeler | null = null;
    const PAD = 90;
    if (sheet.current && !calm) {
      peeler = createPeeler(sheet.current);
      peeler?.size(el.clientWidth + PAD * 2, el.clientHeight + PAD * 2);
    }
    const spin = (x: number, y: number, deg: number): [number, number] => {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
      return [x * c - y * n, x * n + y * c];
    };
    const reach = (b: Body, d: [number, number]) => (Math.abs(d[0]) * b.w + Math.abs(d[1]) * b.h) / 2 + 4;
    const unbend = () => {
      if (!bend) return;
      const node = els.current[bend.id];
      if (node) node.style.opacity = "";
      bend = null;
      peeler?.clear();
    };
    const startBend = async (id: string, dir: [number, number], how: Bend["how"], gx: number, gy: number) => {
      const node = els.current[id], b = bodies.current[id];
      if (!peeler || !node || !b) return null;
      if (bend && bend.id === id) { bend.how = how; bend.gx = bend.px = gx; bend.gy = bend.py = gy; run(); return bend; }
      const pic = await takePicture(id, node);
      if (!pic || !peeler || (how === "lift" && (hovered !== id || dragging)) || (how === "peel" && dragging !== id)) return null;
      unbend();
      peeler.picture(pic);
      sheet.current?.classList.toggle("is-photo", Boolean(node.querySelector("img"))); // photos keep their colours in secret mode
      bend = { id, how, dir, far: reach(b, dir), m: 0, mv: 0, tube: Math.min(b.w, b.h) * 0.16, lift: 0, big: 1, px: gx, py: gy, gx, gy, slapped: false };
      drawBend();
      node.style.opacity = "0"; // the sheet is showing instead
      run();
      return bend;
    };
    const drawBend = () => {
      const b = bend && bodies.current[bend.id];
      if (!bend || !b || !peeler) return;
      peeler.draw({ x: b.x + b.w / 2 + PAD, y: b.y + b.h / 2 + PAD, w: b.w, h: b.h, rot: (b.rot * Math.PI) / 180, scale: bend.big, dir: bend.dir, line: bend.far - bend.m, tube: bend.tube, lift: bend.lift });
    };
    /** one step of the peel. Says whether it still needs drawing. */
    const stepBend = (dt: number) => {
      if (!bend) return false;
      const n = bend, b = bodies.current[n.id], small = Math.min(b.w, b.h);
      let to = 0, tube = small * 0.16, lift = 0, big = 1, stiff = 0.16;
      if (n.how === "lift") to = small * (SQUARE.has(n.id) ? 0.5 : 0.34);
      if (n.how === "peel") {
        const dx = n.px - n.gx, dy = n.py - n.gy, d = Math.hypot(dx, dy);
        if (d > 5 && n.m < n.far * 0.75) { // the edge behind your hand comes up first
          const want = spin(-dx / d, -dy / d, -b.rot), k = Math.min(1, 0.3 * dt);
          const x = n.dir[0] + (want[0] - n.dir[0]) * k, y = n.dir[1] + (want[1] - n.dir[1]) * k, l = Math.hypot(x, y) || 1;
          n.dir = [x / l, y / l];
          n.far = reach(b, n.dir);
        }
        to = Math.max(small * 0.3, (d + Math.PI * n.tube) / 2);
        stiff = 0.34;
        if (n.m > n.far * 1.4) { // the glue gives up
          n.how = "held";
          swoosh();
        }
      }
      if (n.how === "held" || n.how === "fly") {
        const speed = Math.min(1, Math.hypot(b.vx, b.vy) / 26);
        if (speed > 0.06) { // it trails behind whichever way it's going
          const v = Math.hypot(b.vx, b.vy), want = spin(-b.vx / v, -b.vy / v, -b.rot), k = Math.min(1, 0.09 * dt);
          const x = n.dir[0] + (want[0] - n.dir[0]) * k, y = n.dir[1] + (want[1] - n.dir[1]) * k, l = Math.hypot(x, y) || 1;
          n.dir = [x / l, y / l];
          n.far = reach(b, n.dir);
        }
        to = n.far * 2;
        tube = n.far * (3.4 - 2.3 * speed);
        lift = 16;
        big = 1.1;
      }
      if (n.how === "land") { stiff = 0.3; tube = Math.max(small * 0.2, n.tube * 0.9); }
      n.mv = (n.mv + (to - n.m) * stiff * dt) * Math.pow(0.52, dt);
      n.m = Math.max(0, n.m + n.mv * dt);
      n.tube += (tube - n.tube) * Math.min(1, 0.22 * dt);
      n.lift += (lift - n.lift) * Math.min(1, 0.24 * dt);
      n.big += (big - n.big) * Math.min(1, 0.24 * dt);
      if (n.how === "land" && n.m < small * 0.25 && !n.slapped) { n.slapped = true; slap(0.6); }
      drawBend();
      if (n.how === "land" && n.m < 0.7 && n.lift < 0.5 && n.big < 1.004) { unbend(); return false; }
      return n.how !== "lift" || Math.abs(to - n.m) > 0.3 || Math.abs(n.mv) > 0.05;
    };
    let hovered: string | null = null;

    const place = () => {
      const W = el.clientWidth, H = el.clientHeight;
      if (!bend) peeler?.size(W + PAD * 2, H + PAD * 2);
      Object.entries(els.current).forEach(([id, node]) => {
        if (!node) return;
        const def = DEFS.find((d) => d.id === id);
        const b = bodies.current[id];
        const w = node.offsetWidth, h = node.offsetHeight;
        if (!b) {
          const at = def ? (isPhone ? pickRef.current[id] ?? def.atPhone : def.at) : isPhone ? [0.5, 0.02] : [0.225, 0.34];
          bodies.current[id] = { x: at[0] * (W - w), y: at[1] * (H - h), vx: 0, vy: 0, rot: def?.rot ?? -4, vr: 0, w, h };
        } else {
          b.w = w;
          b.h = h;
          b.x = Math.min(Math.max(0, b.x), W - w);
          b.y = Math.min(Math.max(0, b.y), H - h);
        }
        paint(id);
      });
    };
    const paint = (id: string) => {
      const b = bodies.current[id], node = els.current[id];
      if (b && node) node.style.transform = `translate3d(${b.x}px, ${b.y}px, 0) rotate(${b.rot}deg)`;
    };

    let lastHit = 0;
    const home = { x: 0, y: 0 }; // where the sticker was when it was grabbed
    const step = (now: number) => {
      const dt = Math.max(0.05, Math.min(32, now - last) / 16.67);
      last = now;
      const W = el.clientWidth, H = el.clientHeight;
      let moving = false;
      for (const [id, b] of Object.entries(bodies.current)) {
        if (id === dragging) continue;
        if (Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vr) < 0.05) continue;
        moving = true;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
        const f = Math.pow(0.955, dt);
        b.vx *= f;
        b.vy *= f;
        b.vr *= Math.pow(0.93, dt);
        // bounce off the edges of the first screen
        const hit = Math.max(b.x < 0 || b.x > W - b.w ? Math.abs(b.vx) : 0, b.y < 0 || b.y > H - b.h ? Math.abs(b.vy) : 0);
        if (hit > 3 && now - lastHit > 60) { lastHit = now; slap(hit / 32); }
        if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx) * 0.72; b.vr += b.vy * 0.2; }
        if (b.x > W - b.w) { b.x = W - b.w; b.vx = -Math.abs(b.vx) * 0.72; b.vr -= b.vy * 0.2; }
        if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy) * 0.72; b.vr -= b.vx * 0.2; }
        if (b.y > H - b.h) { b.y = H - b.h; b.vy = -Math.abs(b.vy) * 0.72; b.vr += b.vx * 0.2; }
        paint(id);
      }
      // held: the body follows the hand on a short spring, so it swings a little
      if (bend && dragging === bend.id && bend.how === "held") {
        const b = bodies.current[dragging], k = 1 - Math.pow(0.62, dt);
        const nx = Math.min(Math.max(0, home.x + bend.px - bend.gx), W - b.w), ny = Math.min(Math.max(0, home.y + bend.py - bend.gy), H - b.h);
        const ox = b.x, oy = b.y;
        b.x += (nx - b.x) * k;
        b.y += (ny - b.y) * k;
        b.vx = b.vx * 0.5 + ((b.x - ox) / dt) * 0.5;
        b.vy = b.vy * 0.5 + ((b.y - oy) / dt) * 0.5;
        b.rot += (b.x - ox) * 0.07;
        paint(dragging);
      }
      if (bend?.how === "fly") { const b = bodies.current[bend.id]; if (Math.hypot(b.vx, b.vy) < 2.2) { bend.how = "land"; b.vr = 0; } }
      const bending = stepBend(dt);
      raf = moving || dragging || bending ? requestAnimationFrame(step) : 0;
    };
    const run = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    };
    kick.current = run;

    // Grabbing and throwing
    const down = (e: PointerEvent) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>("[data-stk]");
      if (!target) return;
      const id = target.dataset.stk!;
      const b = bodies.current[id];
      if (!b) return;
      e.preventDefault();
      peel();
      if (peeler) { // peel it: the sheet takes over from here
        target.classList.add("is-grabbed");
        target.style.zIndex = String(10 + Date.now() % 1000);
        dragging = id;
        b.vx = b.vy = b.vr = 0;
        home.x = b.x;
        home.y = b.y;
        const x0 = e.clientX, y0 = e.clientY;
        let x1 = x0, y1 = y0, t1 = performance.now();
        const r0 = target.getBoundingClientRect();
        const c = spin(x0 - (r0.left + r0.width / 2), y0 - (r0.top + r0.height / 2), -b.rot), l = Math.hypot(...c) || 1;
        startBend(id, [c[0] / l || 1, c[1] / l], "peel", x0, y0).then((n) => { if (n) { n.px = x1; n.py = y1; } });
        const move = (ev: PointerEvent) => {
          x1 = ev.clientX; y1 = ev.clientY; t1 = performance.now();
          if (bend?.id === id) { bend.px = x1; bend.py = y1; }
        };
        const up = () => {
          target.classList.remove("is-grabbed");
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          window.removeEventListener("blur", up);
          dragging = null;
          if (bend?.id === id) {
            const off = bend.how === "held", fast = Math.hypot(b.vx, b.vy) > 7 && performance.now() - t1 < 80;
            bend.how = off && fast ? "fly" : "land";
            if (off && fast) b.vr = b.vx * 0.2; else b.vx = b.vy = 0;
          }
          run();
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
        window.addEventListener("blur", up);
        run();
        return;
      }
      target.setPointerCapture(e.pointerId);
      target.classList.add("is-grabbed");
      target.style.zIndex = String(10 + Date.now() % 1000);
      dragging = id;
      const r = el.getBoundingClientRect();
      const ox = e.clientX - r.left - b.x, oy = e.clientY - r.top - b.y;
      let px = e.clientX, py = e.clientY, pt = performance.now();
      b.vx = b.vy = 0;
      const move = (ev: PointerEvent) => {
        const W = el.clientWidth, H = el.clientHeight;
        b.x = Math.min(Math.max(0, ev.clientX - r.left - ox), W - b.w);
        b.y = Math.min(Math.max(0, ev.clientY - r.top - oy), H - b.h);
        const t = performance.now(), d = Math.max(1, t - pt) / 16.67;
        b.vx = b.vx * 0.4 + ((ev.clientX - px) / d) * 0.6;
        b.vy = b.vy * 0.4 + ((ev.clientY - py) / d) * 0.6;
        b.rot += (ev.clientX - px) * 0.08;
        px = ev.clientX; py = ev.clientY; pt = t;
        paint(id);
      };
      const up = () => {
        target.classList.remove("is-grabbed");
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerup", up);
        target.removeEventListener("pointercancel", up);
        if (performance.now() - pt > 80) b.vx = b.vy = 0; // let go without moving = just drop it
        b.vr = b.vx * 0.35;
        dragging = null;
        run();
      };
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerup", up);
      target.addEventListener("pointercancel", up);
      run();
    };

    // Secret mode (see EasterEgg.tsx): everything gets flung around
    const blast = () => {
      unbend();
      Object.values(bodies.current).forEach((b) => {
        b.vx = (Math.random() - 0.5) * 70;
        b.vy = (Math.random() - 0.5) * 70;
        b.vr = (Math.random() - 0.5) * 40;
      });
      run();
    };

    // the nearest corner lifts when the mouse is over a sticker
    const over = (e: PointerEvent) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>("[data-stk]"), id = t?.dataset.stk;
      if (!t || !id || e.pointerType !== "mouse" || dragging || hovered === id) return;
      hovered = id;
      const b = bodies.current[id], r = t.getBoundingClientRect();
      if (bend && (bend.how === "fly" || bend.how === "land") && bend.id !== id) return;
      const c = spin(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), -b.rot);
      // square ones lift at the corner, cut-outs along whichever side is nearest
      const side = Math.abs(c[0]) / b.w > Math.abs(c[1]) / b.h;
      const d: [number, number] = SQUARE.has(id)
        ? [Math.sign(c[0] || 1) * 0.74, Math.sign(c[1] || 1) * 0.67]
        : side ? [Math.sign(c[0] || 1), 0] : [0, Math.sign(c[1] || 1)];
      startBend(id, d, "lift", e.clientX, e.clientY);
    };
    const out = (e: PointerEvent) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>("[data-stk]")?.dataset.stk;
      if (!id || hovered !== id) return;
      hovered = null;
      if (bend?.id === id && bend.how === "lift") { bend.how = "land"; bend.slapped = true; run(); }
    };
    // take the pictures while nothing else is going on, so the first grab is instant
    const early = setTimeout(async () => {
      if (peeler) for (const [id, n] of Object.entries(els.current)) if (n) { await takePicture(id, n).catch(() => null); await new Promise((r) => setTimeout(r, 40)); }
    }, 3800);

    place();
    setReady(true);
    const ro = new ResizeObserver(place);
    ro.observe(el);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerover", over);
    el.addEventListener("pointerout", out);
    window.addEventListener("zt-secret", blast);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      clearTimeout(early);
      unbend();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerover", over);
      el.removeEventListener("pointerout", out);
      window.removeEventListener("zt-secret", blast);
    };
  }, []);

  // Position the now-playing sticker when it first appears
  useEffect(() => {
    const el = box.current, node = els.current.song;
    if (!el || !node || !song) return;
    const W = el.clientWidth, H = el.clientHeight;
    const w = node.offsetWidth, h = node.offsetHeight;
    const b = (bodies.current.song ??= { x: 0.03 * (W - w), y: 0.53 * (H - h), vx: 0, vy: 0, rot: -5, vr: 0, w, h });
    b.w = w;
    b.h = h;
    node.style.transform = `translate3d(${b.x}px, ${b.y}px, 0) rotate(${b.rot}deg)`;
  }, [song, phone]);

  const shown = DEFS.filter((d) => !phone || d.id in phonePick);

  return (
    <div ref={box} className={`stickers ${ready ? "is-ready" : ""}`} aria-hidden="true">
      {shown.map((d, i) => (
        <div key={d.id} data-stk={d.id} ref={(n) => { els.current[d.id] = n; }} className="stk" style={{ ["--d" as string]: `${1.7 + i * 0.12}s` }}>
          <div className={`stk-in ${d.cls}`}>{d.node}</div>
        </div>
      ))}
      {song && !phone ? (
        <div data-stk="song" ref={(n) => { els.current.song = n; }} className="stk" style={{ ["--d" as string]: "2.4s" }}>
          <div className="stk-in stk-song">
            <small>{np?.isPlaying ? "Now playing" : "Paused"}</small>
            <b>{song.title}</b>
            <span>{song.artists}</span>
          </div>
        </div>
      ) : null}
      <canvas ref={sheet} className="stk-sheet" />
    </div>
  );
}
