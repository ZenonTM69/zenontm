"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Logo from "./Logo";

// Stickers on the first screen that visitors can grab, throw and bounce off the edges.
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

type Def = { id: string; at: [number, number]; atPhone: [number, number]; rot: number; cls: string; node: ReactNode; phone?: boolean };

const DEFS: Def[] = [
  { id: "logo", at: [0.27, 0.62], atPhone: [0.04, 0.3], rot: -12, cls: "stk-logo", node: <Logo size={64} tile />, phone: true },
  { id: "name", at: [0.97, 0.02], atPhone: [0.98, 0.0], rot: 6, cls: "stk-name", node: <span>ZENON™</span>, phone: true },
  { id: "star", at: [0.04, 0.04], atPhone: [0.0, 0.0], rot: 14, cls: "stk-shape", node: <Star />, phone: true },
  { id: "smile", at: [0.93, 0.36], atPhone: [0.34, 0.35], rot: -10, cls: "stk-shape", node: <Smiley />, phone: true },
  { id: "bolt", at: [0.3, 0.0], atPhone: [0, 0], rot: -6, cls: "stk-shape", node: <Bolt /> },
  { id: "arrow", at: [0.84, 0.74], atPhone: [0, 0], rot: 10, cls: "stk-shape stk-small", node: <Arrow /> },
  { id: "fred", at: [0.0, 0.72], atPhone: [0.29, 0.0], rot: -7, cls: "stk-photo stk-fred", node: <Pic src="/stickers/fred.webp" w={742} h={420} />, phone: true },
  { id: "sam", at: [1.0, 0.72], atPhone: [0, 0], rot: 6, cls: "stk-photo stk-sam", node: <Pic src="/stickers/sam.webp" w={560} h={313} /> },
  { id: "cat", at: [0.13, 0.0], atPhone: [0.62, 0.0], rot: 9, cls: "stk-photo stk-cat", node: <Pic src="/stickers/cat.webp" w={318} h={440} />, phone: true },
  { id: "brain", at: [0.8, 0.0], atPhone: [0, 0], rot: -5, cls: "stk-photo stk-brain", node: <Pic src="/stickers/brain.webp" w={440} h={304} /> },
  // meme pack #2
  { id: "boomcat", at: [0.01, 0.5], atPhone: [0, 0], rot: -4, cls: "stk-photo stk-boomcat", node: <Pic src="/stickers/boomcat.webp" w={584} h={600} /> },
  { id: "rocker", at: [0.64, 0.02], atPhone: [0, 0], rot: 7, cls: "stk-photo stk-rocker", node: <Pic src="/stickers/rocker.webp" w={408} h={600} /> },
  { id: "fedora", at: [0.99, 0.48], atPhone: [0, 0], rot: 5, cls: "stk-photo stk-fedora", node: <Pic src="/stickers/fedora.webp" w={391} h={600} /> },
  { id: "jensen", at: [0.16, 0.6], atPhone: [0, 0], rot: -3, cls: "stk-photo stk-jensen", node: <Pic src="/stickers/jensen.webp" w={600} h={360} /> },
  { id: "crylaugh", at: [0.19, 0.3], atPhone: [0.86, 0.36], rot: 12, cls: "stk-photo stk-crylaugh", node: <Pic src="/stickers/crylaugh.webp" w={582} h={600} />, phone: true },
  { id: "cement", at: [0.66, 0.61], atPhone: [0, 0], rot: 4, cls: "stk-photo stk-cement", node: <Pic src="/stickers/cement.webp" w={600} h={575} /> },
  { id: "ps3", at: [0.54, 0.58], atPhone: [0, 0], rot: -6, cls: "stk-photo stk-ps3", node: <Pic src="/stickers/ps3.webp" w={600} h={352} /> },
  { id: "pulley", at: [0.89, 0.14], atPhone: [0, 0], rot: -8, cls: "stk-photo stk-pulley", node: <Pic src="/stickers/pulley.webp" w={480} h={600} /> },
  { id: "bbq", at: [0.42, 0.57], atPhone: [0, 0], rot: 3, cls: "stk-photo stk-bbq", node: <Pic src="/stickers/bbq.webp" w={505} h={600} /> },
  { id: "monkey", at: [0.47, 0.0], atPhone: [0, 0], rot: -6, cls: "stk-photo stk-monkey", node: <Pic src="/stickers/monkey.webp" w={497} h={550} /> },
];

// ---- Phones: a different random set every visit ----
// Logo + name always show. The other spots are filled at random (preferring stickers that
// weren't shown last visit), "wide" spots get landscape stickers, "small" spots the rest.
// Spots are chosen to stay clear of the title, status line and social buttons.
const PHONE_FIXED: Record<string, [number, number]> = { logo: [0.04, 0.3], name: [0.98, 0] };
const PHONE_SPOTS: { at: [number, number]; wide: boolean }[] = [
  { at: [0, 0], wide: false }, // top row
  { at: [0.3, 0], wide: true },
  { at: [0.64, 0], wide: false },
  { at: [0.34, 0.35], wide: false }, // beside the title
  { at: [0.86, 0.36], wide: false },
  // y = -1: just under the social buttons (worked out on the page, since that line moves
  // when the "now playing" status appears)
  { at: [0.02, -1], wide: true },
  { at: [0.52, -1], wide: false },
  { at: [0.98, -1], wide: true },
];
const WIDE = new Set(["fred", "sam", "jensen", "ps3", "brain"]);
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
    const anchored = new Set<string>(); // phone stickers that sit under the social buttons (until moved)
    const underSocials = () => {
      const nav = document.querySelector("nav[aria-label='My social media']");
      return nav ? nav.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 10 : null;
    };

    const place = () => {
      const W = el.clientWidth, H = el.clientHeight;
      Object.entries(els.current).forEach(([id, node]) => {
        if (!node) return;
        const def = DEFS.find((d) => d.id === id);
        const b = bodies.current[id];
        const w = node.offsetWidth, h = node.offsetHeight;
        if (!b) {
          const at = def ? (isPhone ? pickRef.current[id] ?? def.atPhone : def.at) : isPhone ? [0.5, 0.02] : [0.42, 0.06];
          let y = at[1] * (H - h);
          if (at[1] < 0) {
            anchored.add(id);
            y = underSocials() ?? H - h;
          }
          bodies.current[id] = { x: at[0] * (W - w), y: Math.min(y, H - h), vx: 0, vy: 0, rot: def?.rot ?? -4, vr: 0, w, h };
        } else {
          if (anchored.has(id)) b.y = underSocials() ?? b.y;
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

    const step = (now: number) => {
      const dt = Math.min(32, now - last) / 16.67;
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
        if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx) * 0.72; b.vr += b.vy * 0.2; }
        if (b.x > W - b.w) { b.x = W - b.w; b.vx = -Math.abs(b.vx) * 0.72; b.vr -= b.vy * 0.2; }
        if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy) * 0.72; b.vr -= b.vx * 0.2; }
        if (b.y > H - b.h) { b.y = H - b.h; b.vy = -Math.abs(b.vy) * 0.72; b.vr += b.vx * 0.2; }
        paint(id);
      }
      raf = moving || dragging ? requestAnimationFrame(step) : 0;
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
      anchored.delete(id);
      e.preventDefault();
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
      anchored.clear();
      Object.values(bodies.current).forEach((b) => {
        b.vx = (Math.random() - 0.5) * 70;
        b.vy = (Math.random() - 0.5) * 70;
        b.vr = (Math.random() - 0.5) * 40;
      });
      run();
    };

    place();
    setReady(true);
    const ro = new ResizeObserver(place);
    ro.observe(el);
    el.addEventListener("pointerdown", down);
    window.addEventListener("zt-secret", blast);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("zt-secret", blast);
    };
  }, []);

  // Position the now-playing sticker when it first appears
  useEffect(() => {
    const el = box.current, node = els.current.song;
    if (!el || !node || !song) return;
    const W = el.clientWidth, H = el.clientHeight;
    const w = node.offsetWidth, h = node.offsetHeight;
    const b = (bodies.current.song ??= { x: 0.03 * (W - w), y: 0.42 * (H - h), vx: 0, vy: 0, rot: -5, vr: 0, w, h });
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
            <small>{np?.isPlaying ? "♪ NOW PLAYING" : "❚❚ PAUSED"}</small>
            <b>{song.title}</b>
            <span>{song.artists}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
