"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Photo } from "@/lib/site";
import { createCrt, type Screen } from "@/lib/crt";
import { clunk, crinkle, hiss, slap, soundOn, tapeIn, thump, whack } from "@/lib/sfx";
import Icon from "./Icons";

// The gallery is an old telly with a video player and a pile of tapes (one per clip in lib/site.ts).
// - Click a tape, or drag it into the slot. Turn the channel knob for the next one.
// - Most clips are upright, so the telly rolls onto its side to show them. Wide ones roll it back.
// - Now and then the picture goes. Hit the telly and it comes back.
const NEW_DAYS = 21;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const name = (p: Photo, i: number) => p.caption ?? `Tape ${i + 1}`;

export default function Telly({ photos }: { photos: Photo[] }) {
  const n = photos.length;
  const [cur, setCur] = useState(-1); // the tape in the machine
  const [inside, setInside] = useState(-1); // the label you can see going into the slot
  const [loud, setLoud] = useState(false);
  const [paused, setPaused] = useState(false);
  const [open, setOpen] = useState<number | null>(null); // full screen
  const [note, setNote] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [plain, setPlain] = useState(false); // this browser can't draw the tube: show the video as it is
  const root = useRef<HTMLDivElement>(null), stand = useRef<HTMLDivElement>(null), tv = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), slot = useRef<HTMLDivElement>(null), pile = useRef<HTMLOListElement>(null), ears = useRef<SVGGElement>(null);
  const knob = useRef<HTMLButtonElement>(null);
  const api = useRef<{ hit: (dir: number) => void; words: (text: string, ms?: number) => void; snow: (v: number) => void; show: (p: Photo) => Promise<void>; roll: () => void } | null>(null);
  const curRef = useRef(-1), job = useRef(0), turns = useRef(0), loudRef = useRef(false), openRef = useRef(false), pausedRef = useRef(false), viewing = useRef(false);
  loudRef.current = loud;
  openRef.current = open !== null;
  pausedRef.current = paused;

  useEffect(() => setNow(Date.now()), []);

  // ---- the set itself: rolling over, being hit, and the picture ----
  useEffect(() => {
    const box = tv.current, cv = screen.current, vid = video.current, st = stand.current;
    if (!box || !cv || !vid || !st) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const crt = createCrt(cv);
    if (!crt) setPlain(true);
    const s: Screen = { source: null, size: [9, 16], side: false, snow: 1, fuzz: 0, jump: 0, on: calm ? 1 : 0 };
    let snowTo = 1, turn = 0, turnTo = 0, rolling = 0, from = 0, tilt = 0, tiltV = 0, ear = 0, earV = 0, raf = 0, last = 0, seen = false, played = 0, nextFuzz = 16 + Math.random() * 10, fuzzy = 0, dead = false, wordsOff = 0;
    const osd = document.createElement("canvas");

    const words = (text: string, ms = 2600) => {
      osd.width = s.side ? 480 : 720; osd.height = s.side ? 720 : 480;
      const c = osd.getContext("2d")!;
      c.clearRect(0, 0, osd.width, osd.height);
      c.font = "700 34px ui-monospace, Consolas, Menlo, monospace";
      c.lineWidth = 7; c.lineJoin = "round"; c.strokeStyle = "#0b0b0b"; c.fillStyle = "#fff"; c.textBaseline = "top";
      text.split("\n").forEach((l, i) => { c.strokeText(l, 44, 46 + i * 44); c.fillText(l, 44, 46 + i * 44); });
      crt?.write(osd);
      wordsOff = text ? performance.now() + ms : 0;
    };

    /** put it where it stands: its lowest corner is always on the video player */
    const place = () => {
      const W = st.clientWidth, H = st.clientHeight, up = Math.min(H, W / 0.65), flat = Math.min(W, up), k = Math.sin(turn) ** 2;
      const long = flat + (up - flat) * k, short = long * 0.65, a = turn + tilt, tallNow = Math.abs(long * Math.sin(a)) + Math.abs(short * Math.cos(a));
      box.style.width = `${long}px`;
      box.style.height = `${short}px`;
      box.style.transform = `translate(${(W - long) / 2}px, ${H - tallNow / 2 - short / 2}px) rotate(${a}rad)`;
      ears.current?.style.setProperty("--ear", `${ear.toFixed(2)}deg`);
    };
    const size = () => {
      const q = Math.min(2, window.devicePixelRatio || 1), up = Math.min(st.clientHeight, st.clientWidth / 0.65), w = Math.round(up * 0.732 * q);
      if (cv.width !== w) { cv.width = w; cv.height = Math.round((w * 510) / 732); }
      place();
      draw();
    };
    const draw = () => crt?.draw(s, performance.now() / 1000);

    const roll = () => {
      const to = s.side && crt ? Math.PI / 2 : 0;
      if (to === turnTo) return;
      from = turn; turnTo = to;
      if (calm) { turn = to; place(); return; }
      rolling = 1e-4;
      clunk();
    };

    const frame = (t: number) => {
      raf = 0;
      if (dead || !seen) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.04, (t - last) / 1000);
      last = t;
      s.on = Math.min(1, s.on + dt * 1.7);
      s.snow += (snowTo - s.snow) * Math.min(1, dt * 11);
      s.jump *= Math.pow(0.02, dt);
      if (s.jump < 0.01) s.jump = 0;
      if (rolling) {
        // teeters, tips, then lands with a bounce
        rolling += dt;
        const k = clamp(rolling / 0.72, 0, 1), after = rolling - 0.72, dir = Math.sign(turnTo - from);
        if (k < 1) turn = from + (turnTo - from) * (0.1 * k + 0.9 * Math.pow(k, 3.1));
        else {
          if (after - dt < 0) { thump(); s.jump = 0.8; earV += dir * 420; st.closest(".telly")?.classList.add("is-landing"); setTimeout(() => root.current?.classList.remove("is-landing"), 500); }
          turn = turnTo - dir * 0.075 * Math.abs(Math.sin(after * 11)) * Math.exp(-after * 7);
          if (after > 0.7) { turn = turnTo; rolling = 0; }
        }
      }
      tiltV += (-tilt * 520 - tiltV * 15) * dt; tilt += tiltV * dt;
      earV += (-ear * 260 - earV * 5) * dt; ear = clamp(ear + earV * dt, -34, 34);
      if (rolling || Math.abs(tilt) + Math.abs(tiltV) > 0.0005 || Math.abs(ear) + Math.abs(earV) > 0.05) place();
      // the picture goes now and then, until somebody hits it (or it sorts itself out)
      if (!calm && snowTo < 0.1 && !vid.paused) {
        played += dt;
        if (!fuzzy && played > nextFuzz) { fuzzy = 1e-3; setNote("It does that. Give it a whack."); }
        if (fuzzy) { fuzzy += dt; s.fuzz = Math.min(0.92, fuzzy / 3.4); if (fuzzy > 16) mend(); }
        else s.fuzz = Math.max(0, s.fuzz - dt * 5);
      }
      if (wordsOff && t > wordsOff) words("");
      const noisy = loudRef.current && !openRef.current && soundOn();
      hiss(noisy ? Math.max(s.snow * 0.8, s.fuzz * 0.6, s.jump * 0.5) : 0);
      vid.volume = clamp(1 - s.fuzz * 0.7, 0, 1);
      draw();
    };
    const mend = () => { fuzzy = 0; played = 0; nextFuzz = 22 + Math.random() * 22; setNote(""); };

    api.current = {
      hit: (dir) => {
        whack();
        if (calm) { s.fuzz = 0; return; }
        tiltV += dir * 1.5; earV += dir * 300;
        s.jump = fuzzy ? 0.7 : 0.5;
        if (fuzzy) { mend(); setNote("Good as new."); setTimeout(() => setNote((v) => (v === "Good as new." ? "" : v)), 2200); }
      },
      words, roll,
      snow: (v) => { snowTo = v; if (calm) s.snow = v; if (v) { mend(); s.fuzz = 0; } },
      show: async (p) => {
        const id = job.current;
        vid.pause();
        if (p.video) {
          vid.src = p.src;
          vid.load();
          await new Promise<void>((r) => { const ok = () => { vid.removeEventListener("loadeddata", ok); vid.removeEventListener("error", ok); r(); }; vid.addEventListener("loadeddata", ok); vid.addEventListener("error", ok); });
          if (id !== job.current) return;
          s.source = vid; s.size = [vid.videoWidth || 9, vid.videoHeight || 16];
        } else {
          const img = new Image();
          img.src = p.src;
          await img.decode().catch(() => {});
          if (id !== job.current) return;
          s.source = img; s.size = [img.naturalWidth || 1, img.naturalHeight || 1];
        }
        s.side = s.size[1] > s.size[0];
      },
    };

    const go = () => { if (!raf && seen && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const ro = new ResizeObserver(size);
    ro.observe(st);
    const io = new IntersectionObserver(([e]) => {
      seen = viewing.current = e.isIntersecting;
      if (seen) { go(); if (!openRef.current && !pausedRef.current && curRef.current >= 0) vid.play().catch(() => {}); }
      else { vid.pause(); hiss(0); }
    }, { threshold: 0.12 });
    io.observe(box);
    window.addEventListener("zt-snapshot", draw);
    size();
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); window.removeEventListener("zt-snapshot", draw); hiss(0); vid.pause(); api.current = null; };
  }, []);

  const play = useCallback((sound: boolean) => {
    const v = video.current;
    if (!v || !v.src) return;
    v.muted = !sound;
    if (!viewing.current) return;
    v.play().catch(() => { v.muted = true; setLoud(false); v.play().catch(() => {}); });
  }, []);

  // ---- tapes ----
  const spine = (i: number) => pile.current?.querySelectorAll<HTMLElement>(".tape")[i];
  /** a tape in mid-air, from one place to another */
  const fly = (i: number, a: DOMRect, b: DOMRect, ms: number, ghost?: HTMLElement) => {
    const el = ghost ?? (spine(i)?.cloneNode(true) as HTMLElement | undefined), r = root.current!.getBoundingClientRect();
    if (!el) return Promise.resolve();
    if (!ghost) { el.classList.add("is-flying"); el.setAttribute("aria-hidden", "true"); (el as HTMLButtonElement).tabIndex = -1; el.style.width = `${a.width}px`; el.style.height = `${a.height}px`; root.current!.appendChild(el); }
    const x1 = a.left - r.left, y1 = a.top - r.top, x2 = b.left + b.width / 2 - a.width / 2 - r.left, y2 = b.top + b.height / 2 - a.height / 2 - r.top, k = b.width / a.width;
    const lift = Math.min(90, Math.hypot(x2 - x1, y2 - y1) * 0.18);
    return el.animate([
      { transform: `translate(${x1}px, ${y1}px) rotate(0deg)` },
      { transform: `translate(${(x1 + x2) / 2}px, ${(y1 + y2) / 2 - lift}px) rotate(${x2 < x1 ? -7 : 7}deg) scale(${(1 + k) / 2 + 0.06})`, offset: 0.5 },
      { transform: `translate(${x2}px, ${y2}px) rotate(0deg) scale(${k})` },
    ], { duration: ms, easing: "cubic-bezier(.45,.05,.35,1)", fill: "forwards" }).finished.then(() => el.remove(), () => el.remove());
  };

  const load = useCallback(async (i: number, byHand: boolean, ghost?: HTMLElement) => {
    const a = api.current;
    if (!a || i === curRef.current || !photos[i]) { ghost?.remove(); return; }
    const id = ++job.current, old = curRef.current, calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    curRef.current = i;
    setNote("");
    a.snow(1);
    video.current?.pause();
    const hole = slot.current!.getBoundingClientRect(), mine = ghost?.getBoundingClientRect() ?? spine(i)?.getBoundingClientRect();
    setInside(-1);
    setCur(i); // the pile drops down over the gap
    if (!calm && mine) {
      if (old >= 0) { const back = spine(old)?.getBoundingClientRect(); if (back) void fly(old, new DOMRect(hole.left, hole.top, mine.width, mine.height), new DOMRect(back.left, back.top, mine.width, mine.height), 420); }
      if (byHand) crinkle();
      await fly(i, mine, hole, ghost ? 170 : 460, ghost);
    } else ghost?.remove();
    if (id !== job.current) return;
    setInside(i);
    tapeIn();
    // sound comes on by itself only if you put the tape in yourself and the site's sound is on
    const sound = loudRef.current || (byHand && soundOn());
    if (sound !== loudRef.current) setLoud(sound);
    await Promise.all([a.show(photos[i]), wait(calm ? 0 : 620)]);
    if (id !== job.current) return;
    setPaused(false);
    a.words(`PLAY  ${String(i + 1).padStart(2, "0")}\n${name(photos[i], i)}`, 3400);
    a.snow(0);
    if (!openRef.current) play(sound);
    await wait(calm ? 0 : 420); // long enough to notice it's the wrong way up
    if (id === job.current) a.roll();
  }, [photos, play]);

  // the newest tape goes in by itself when you get here
  useEffect(() => {
    const el = stand.current;
    if (!el || !n) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); if (curRef.current < 0) void load(0, false); } }, { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, [load, n]);

  const channel = (d: number) => {
    if (!n) return;
    clunk();
    turns.current += d;
    knob.current?.style.setProperty("--turn", `${turns.current * 30}deg`);
    void load((Math.max(0, curRef.current) + d + n) % n, true);
  };
  const toggleSound = () => {
    const next = !loud;
    setLoud(next);
    clunk();
    if (video.current) video.current.muted = !next;
    api.current?.words(next ? "VOLUME\n||||||||||||" : "MUTE", 1600);
  };
  const togglePause = () => {
    const v = video.current;
    if (!v || cur < 0) return;
    const stop = !paused;
    setPaused(stop);
    clunk();
    if (stop) v.pause(); else play(loud);
    api.current?.words(stop ? "PAUSE  ||" : "PLAY", stop ? 6e5 : 1600);
  };

  // drag a tape across with the mouse (a finger just taps: the page has to be able to scroll)
  const grab = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget, r = el.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
    let ghost: HTMLElement | null = null, x = 0, y = 0, lx = sx, lean = 0;
    const move = (ev: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        el.setPointerCapture(ev.pointerId);
        ghost = el.cloneNode(true) as HTMLElement;
        ghost.classList.add("is-flying", "is-held");
        ghost.setAttribute("aria-hidden", "true");
        ghost.style.width = `${r.width}px`; ghost.style.height = `${r.height}px`;
        root.current!.appendChild(ghost);
        el.classList.add("is-lifted");
        crinkle();
      }
      const b = root.current!.getBoundingClientRect();
      x = r.left + ev.clientX - sx - b.left; y = r.top + ev.clientY - sy - b.top;
      lean += (clamp((ev.clientX - lx) * 0.9, -16, 16) - lean) * 0.35; lx = ev.clientX;
      ghost.style.transform = `translate(${x}px, ${y}px) rotate(${lean.toFixed(1)}deg)`;
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.classList.remove("is-lifted");
      if (!ghost) return;
      el.dataset.dragged = "1";
      setTimeout(() => delete el.dataset.dragged, 0);
      const m = root.current!.querySelector(".vcr")!.getBoundingClientRect(), t = tv.current!.getBoundingClientRect(), near = (q: DOMRect, k: number) => ev.clientX > q.left - k && ev.clientX < q.right + k && ev.clientY > q.top - k && ev.clientY < q.bottom + k;
      if (ev.type === "pointerup" && i !== curRef.current && (near(m, 70) || near(t, 0))) void load(i, true, ghost);
      else { const g = ghost; void fly(i, g.getBoundingClientRect(), el.getBoundingClientRect(), 260, g).then(() => slap(0.3)); }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // ---- full screen ----
  const close = useCallback(() => setOpen((i) => { if (i !== null && i !== curRef.current) void load(i, false); return null; }), [load]);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);
  useEffect(() => {
    if (open === null) { if (curRef.current >= 0 && !pausedRef.current) play(loudRef.current); return; }
    video.current?.pause();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [open, close, step, play]);

  if (!n) return <p className="gallery-empty">Nothing up yet.</p>;
  const isNew = (p: Photo) => now !== null && !!p.added && now - Date.parse(p.added) < NEW_DAYS * 864e5;
  const label = (p: Photo, i: number) => (
    <span className="tape-label"><i>{String(i + 1).padStart(2, "0")}</i><b>{name(p, i)}</b>{isNew(p) && <em>New</em>}</span>
  );
  const full = open !== null ? photos[open] : null;

  return (
    <>
      <div className={`telly${cur >= 0 && !paused ? " is-playing" : ""}`} ref={root}>
        <div className="telly-main">
          <div className="telly-stand" ref={stand}>
            <div className={`tv${plain ? " is-plain" : ""}`} ref={tv} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); api.current?.hit(e.clientX < r.left + r.width / 2 ? 1 : -1); }}>
              <svg className="tv-case" viewBox="0 0 1000 650" aria-hidden="true">
                <defs>
                  <linearGradient id="tv-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".35" stopColor="#fff" stopOpacity=".05" /><stop offset=".7" stopColor="#000" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".32" /></linearGradient>
                  <linearGradient id="tv-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#050505" /><stop offset=".5" stopColor="#1c1c1b" /><stop offset="1" stopColor="#4b4b48" /></linearGradient>
                  <radialGradient id="tv-k" cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#fbfbf8" /><stop offset=".5" stopColor="#b5b5af" /><stop offset="1" stopColor="#5e5e59" /></radialGradient>
                </defs>
                <g className="tv-ears" ref={ears}>
                  <path d="M470 6 L300 -112" /><path d="M530 6 L720 -98" /><circle cx="300" cy="-112" r="9" /><circle cx="720" cy="-98" r="9" />
                  <path d="M436 6 Q500 -46 564 6Z" className="tv-foot" />
                </g>
                <rect x="0" y="0" width="1000" height="650" rx="34" className="tv-body" />
                <rect x="0" y="0" width="1000" height="650" rx="34" fill="url(#tv-a)" />
                <rect x="9" y="9" width="982" height="632" rx="27" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="4" />
                <rect x="28" y="50" width="764" height="550" rx="58" fill="url(#tv-b)" />
                <rect x="44" y="70" width="732" height="510" rx="46" fill="#000" />
                <rect x="818" y="50" width="150" height="550" rx="14" fill="#161615" />
                <rect x="818" y="50" width="150" height="550" rx="14" fill="url(#tv-a)" opacity=".35" />
                {Array.from({ length: 9 }, (_, i) => <rect key={i} x="842" y={408 + i * 18} width="102" height="8" rx="4" fill="#000" />)}
                {Array.from({ length: 12 }, (_, i) => <path key={i} d="M893 62 V73" stroke="#e9e9e2" strokeWidth="4" transform={`rotate(${i * 30} 893 134)`} />)}
                <circle cx="893" cy="140" r="56" fill="#000" opacity=".5" />
                <circle cx="893" cy="320" r="38" fill="#000" opacity=".5" />
              </svg>
              <div className="tv-screen">
                <video ref={video} playsInline loop muted preload="none" aria-label={cur >= 0 ? name(photos[cur], cur) : undefined} />
                <canvas ref={screen} aria-hidden="true" />
              </div>
              <button type="button" className="tv-knob tv-channel" ref={knob} onClick={(e) => { e.stopPropagation(); channel(1); }} aria-label="Next clip" title="Next clip"><span /></button>
              <button type="button" className={`tv-knob tv-volume${loud ? " is-up" : ""}`} onClick={(e) => { e.stopPropagation(); toggleSound(); }} aria-pressed={loud} aria-label={loud ? "Mute the telly" : "Turn the telly's sound on"} title={loud ? "Mute" : "Sound on"}><span /></button>
            </div>
          </div>
          <div className="vcr">
            <div className="vcr-slot" ref={slot}>
              {inside >= 0 && <div className="tape vcr-tape" key={inside} aria-hidden="true">{label(photos[inside], inside)}</div>}
              <span className="vcr-flap" key={`f${inside}`} data-in={inside >= 0 || undefined} />
            </div>
            <span className="vcr-clock" aria-hidden="true">{cur >= 0 ? <>{String(cur + 1).padStart(2, "0")}<i>/</i>{n}</> : <span className="blink">12:00</span>}</span>
            <div className="vcr-keys">
              <button type="button" onClick={() => channel(-1)} aria-label="Previous clip"><Icon name="prev" size={18} /></button>
              <button type="button" onClick={togglePause} aria-label={paused ? "Play" : "Pause"}><Icon name={paused ? "play" : "pause"} size={18} /></button>
              <button type="button" onClick={() => channel(1)} aria-label="Next clip"><Icon name="next" size={18} /></button>
              <button type="button" className="vcr-sound" onClick={toggleSound} aria-label={loud ? "Mute" : "Sound on"}><Icon name={loud ? "sound" : "muted"} size={18} /></button>
              <button type="button" className="vcr-full" onClick={() => setOpen(Math.max(0, cur))}><Icon name="expand" size={16} /> <span>Full screen</span></button>
            </div>
          </div>
        </div>
        <ol className="tapes" ref={pile} aria-label="Clips">
          {photos.map((p, i) => (
            <li key={p.src} className={i === cur ? "is-out" : undefined} style={{ ["--off" as string]: `${((i * 37) % 13) - 6}px`, ["--rot" as string]: `${(((i * 53) % 9) - 4) * 0.13}deg`, ["--ink-i" as string]: i % 4 }}>
              <button type="button" className={`tape tape-${i % 4}`} onPointerDown={(e) => grab(e, i)} onClick={(e) => { if (!e.currentTarget.dataset.dragged) void load(i, true); }} aria-label={`Play ${name(p, i)}`} aria-current={i === cur ? "true" : undefined} tabIndex={i === cur ? -1 : 0} draggable={false}>
                {label(p, i)}
              </button>
            </li>
          ))}
        </ol>
        <p className="telly-note" role="status">{note}</p>
      </div>

      {full && open !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={name(full, open)} onClick={close}>
          <button className="lb-btn lb-close" onClick={close} aria-label="Close" autoFocus><Icon name="close" /></button>
          {n > 1 && <button className="lb-btn lb-prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous"><Icon name="left" /></button>}
          <figure className="lb-figure" onClick={(e) => e.stopPropagation()} key={open}>
            {full.video ? (
              <video src={full.src} poster={full.poster} controls playsInline loop ref={(v) => {
                if (!v || v.dataset.started) return;
                v.dataset.started = "1";
                // try with sound; if the browser blocks that, play muted (the speaker icon unmutes)
                v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
              }} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={full.src} alt={full.caption ?? ""} />
            )}
            <figcaption>{name(full, open)}<span>{open + 1} / {n}</span></figcaption>
          </figure>
          {n > 1 && <button className="lb-btn lb-next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next"><Icon name="right" /></button>}
        </div>
      )}
    </>
  );
}
