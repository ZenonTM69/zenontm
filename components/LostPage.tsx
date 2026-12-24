"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createSheet } from "@/lib/sheet";
import { tint } from "@/lib/paper";
import { crinkle, scrunch, thud } from "@/lib/sfx";

// The page you get when a link goes nowhere: an empty room with a ball of paper on the floor.
// Pull it open to read it (or click it, or press Enter). Change what it says in write() below.
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const CREASED = 0.11; // it never goes completely flat again

function write(w: number, h: number, q: number, paper: string) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, k = w / 500;
  c.width = Math.round(w * q); c.height = Math.round(h * q);
  g.scale(q, q);
  g.fillStyle = paper; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#a9c7e4"; g.lineWidth = 1.2;
  for (let y = 92 * k; y < h; y += 31 * k) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = "#e58d8d"; g.beginPath(); g.moveTo(58 * k, 0); g.lineTo(58 * k, h); g.stroke();
  const put = (t: string, x: number, y: number, size: number, ink = "#1c1f3a", tilt = 0, room = 486 - x) => { g.save(); g.translate(x * k, y * k); g.rotate(tilt); g.fillStyle = ink; g.font = `${size > 40 ? 900 : 750} ${size * k}px "Archivo Variable", Arial, sans-serif`; g.fillText(t, 0, 0, room * k); g.restore(); };
  const line = (ink: string, wide: number, ...p: number[]) => { g.strokeStyle = ink; g.lineWidth = wide * k; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k); g.stroke(); };
  const RED = "#c22318", BLUE = "#1c1f3a";
  put("YOU WEREN'T", 74, 84, 54, RED, -0.02);
  put("SUPPOSED TO", 74, 142, 54, RED, 0.01);
  put("FIND THIS", 74, 200, 54, RED, -0.015);
  line(RED, 5, 74, 214, 180, 208, 330, 216); line(RED, 4, 90, 224, 250, 220);
  const jobs: [string, boolean][] = [["make a website", true], ["put a pint on it", true], ["smash the pint", true], ["find bill gates", false], ["get a real job", false], ["hide this page", false]];
  jobs.forEach(([t, done], i) => {
    const y = 272 + i * 41;
    line(BLUE, 3.5, 80, y - 20, 102, y - 21, 103, y + 1, 81, y + 2, 80, y - 20);
    if (done) line(RED, 5, 82, y - 12, 91, y - 2, 112, y - 32);
    put(t, 122, y, 29, BLUE, (i % 3 - 1) * 0.008);
  });
  put("(error 404)", 352, 272, 20, "#7b7d92", 0.12);
  // the way out: a door you can press
  line(BLUE, 5, 92, 534, 432, 528, 436, 604, 94, 608, 92, 534); line(BLUE, 3, 97, 540, 427, 535);
  put("TAKE ME HOME", 112, 585, 37, BLUE, -0.015, 304);
  put("and tell no one.", 236, 648, 27, RED, -0.03);
  return c;
}

export default function LostPage() {
  const room = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), grip = useRef<HTMLButtonElement>(null), home = useRef<HTMLAnchorElement>(null);
  const toggle = useRef<() => void>(() => {});
  const [open, setOpen] = useState(false);
  const [plain, setPlain] = useState<string | null>(null); // no WebGL: the note, already flat

  useEffect(() => {
    const el = room.current, cv = canvas.current, b = grip.current, a = home.current;
    if (!el || !cv || !b || !a) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dead = false, stop = () => {};

    const build = () => {
      stop();
      const W = window.innerWidth, H = window.innerHeight, q = Math.min(2, devicePixelRatio || 1);
      const w = Math.round(Math.min(W * 0.9, 520, (H * 0.86) / 1.36)), h = Math.round(w * 1.36), R = Math.round(clamp(Math.min(W, H) * 0.12, 58, 104));
      cv.width = W * q; cv.height = H * q;
      const pic = write(w, h, q * 1.25, tint(el)), sheet = createSheet(cv, pic, W, H, w, h, R);
      if (!sheet) { setPlain(pic.toDataURL()); return; }
      const floor = { x: W * (W > 760 ? 0.56 : 0.5), y: H - Math.max(R * 1.25, H * 0.13) }, mid = { x: W / 2, y: H * 0.485 };
      const lean = [0.5, -0.75, 0.9]; // how it happened to land
      let s = 1, v = 0, to = 1, raf = 0, last = 0, t0 = performance.now(), noisy = 1, hand: { x: number; y: number; s: number } | null = null, wide = false, moved = 0, dropped = calm;

      const paint = (now: number) => {
        const e = clamp((1 - s) / (1 - CREASED), 0, 1), k = 1 - Math.pow(1 - e, 2), t = (now - t0) / 1000;
        // it drops in from wherever it was thrown, bounces, and lies there
        const fall = dropped ? 0 : t < 0.55 ? 1 - (t / 0.55) ** 2 : Math.max(0, Math.sin(Math.min(1, (t - 0.55) / 0.42) * Math.PI)) * 0.13;
        if (!dropped && t > 0.97) dropped = true;
        const x = floor.x + (mid.x - floor.x) * k + (dropped ? 0 : (1 - Math.min(1, t / 0.97)) * W * 0.3), y = floor.y - R + (mid.y - floor.y + R) * k - fall * H;
        const spin = dropped ? 0 : (1 - Math.min(1, t / 0.97)) * -6;
        sheet.shape(s);
        sheet.face(lean[0] * (1 - k), lean[1] * (1 - k), lean[2] * (1 - k) + spin + 0.02 * k);
        sheet.draw(x, y, 1, s);
        const size = R * 2.3 + (w - R * 2.3) * k, high = R * 2.3 + (h - R * 2.3) * k;
        b.style.width = `${size}px`; b.style.height = `${high}px`;
        b.style.transform = `translate(${x - size / 2}px, ${y - high / 2}px)`;
        el.style.setProperty("--bx", `${x}px`);
        el.style.setProperty("--by", `${floor.y}px`);
        el.style.setProperty("--open", k.toFixed(3));
        el.style.setProperty("--up", (fall * 3 + k * 1.5).toFixed(3));
        el.style.setProperty("--ball", `${R}px`);
        // the real link sits exactly over the one on the paper
        const f = (w / 500) * 0.945;
        a.style.transform = `translate(${mid.x + (92 - 250) * f}px, ${mid.y + (530 - 340) * f}px) rotate(1deg)`;
        a.style.width = `${344 * f}px`; a.style.height = `${80 * f}px`;
      };
      const frame = (now: number) => {
        raf = 0;
        const dt = Math.min(0.032, (now - last) / 1000), was = dropped, before = now - t0;
        last = now;
        if (!hand) { v += ((to - s) * 130 - v * 15) * dt; s = clamp(s + v * dt, 0.04, 1.02); }
        else s += (to - s) * Math.min(1, dt * 18);
        if (Math.abs(s - noisy) > 0.13) { noisy = s; if (s < 0.75 || v > 0) crinkle(); else scrunch(); }
        if (!was && before > 550 && before - dt * 1000 <= 550) thud(0.5);
        paint(now);
        if (hand || !dropped || Math.abs(to - s) + Math.abs(v) > 0.0015) raf = requestAnimationFrame(frame);
      };
      const go = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
      const set = (o: boolean) => { wide = o; to = o ? CREASED : 1; setOpen(o); if (calm) { s = to; noisy = s; crinkle(); paint(performance.now()); } else { if (!o) scrunch(); go(); } };
      toggle.current = () => set(!wide);

      const down = (e: PointerEvent) => {
        if (e.button || wide || calm) return;
        b.setPointerCapture(e.pointerId);
        hand = { x: e.clientX, y: e.clientY, s };
        moved = 0; v = 0;
        crinkle();
        go();
      };
      const move = (e: PointerEvent) => {
        if (!hand) return;
        const d = Math.hypot(e.clientX - hand.x, e.clientY - hand.y);
        moved = Math.max(moved, d);
        to = clamp(hand.s - (d / Math.min(330, W * 0.62)) * (1 - CREASED), CREASED, 1);
        go();
      };
      const up = () => { if (!hand) return; hand = null; if (moved > 6) set(s < 0.62); go(); }; // not far enough and it springs shut
      const click = (e: MouseEvent) => { if (moved > 6 && e.detail) { moved = 0; return; } moved = 0; if (!wide) set(true); };
      const key = (e: KeyboardEvent) => { if (e.key === "Escape" && wide) set(false); };
      b.addEventListener("pointerdown", down); b.addEventListener("pointermove", move); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("click", click);
      window.addEventListener("keydown", key);
      setOpen(false);
      paint(performance.now());
      go();
      stop = () => {
        cancelAnimationFrame(raf); raf = -1;
        b.removeEventListener("pointerdown", down); b.removeEventListener("pointermove", move); b.removeEventListener("pointerup", up); b.removeEventListener("pointercancel", up); b.removeEventListener("click", click);
        window.removeEventListener("keydown", key);
      };
    };

    let wait = 0, size = window.innerWidth;
    const resize = () => { if (Math.abs(window.innerWidth - size) < 2) return; size = window.innerWidth; clearTimeout(wait); wait = window.setTimeout(() => !dead && build(), 200); };
    window.addEventListener("resize", resize);
    // the font has to be here before the note is written
    void Promise.race([document.fonts?.load('900 40px "Archivo Variable"'), new Promise((r) => setTimeout(r, 1500))]).finally(() => { if (!dead) build(); });
    return () => { dead = true; clearTimeout(wait); window.removeEventListener("resize", resize); stop(); };
  }, []);

  return (
    <main className={`lost${open || plain ? " is-open" : ""}`} ref={room}>
      <h1 className="sr-only">Page not found. You weren&apos;t supposed to find this.</h1>
      <div className="lost-floor" aria-hidden="true" />
      <p className="lost-big" aria-hidden="true">404</p>
      <div className="lost-text">
        <p>There&apos;s nothing here. Just some rubbish on the floor.</p>
        <Link href="/" className="btn">Take me home</Link>
      </div>
      <span className="lost-shadow" aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      <button type="button" className="lost-ball" ref={grip} aria-expanded={open} aria-label={open ? "The note: things to do. Make a website, done. Put a pint on it, done. Smash the pint, done. Find Bill Gates, get a real job and hide this page, not done." : "A screwed-up ball of paper. Pull it open"} />
      <p className="lost-hint" aria-hidden="true">pull it open</p>
      {plain && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="lost-plain" src={plain} alt="A crumpled note: you weren't supposed to find this." />
      )}
      <Link href="/" className="lost-home" ref={home} tabIndex={open ? 0 : -1} aria-hidden={!open} aria-label="Take me home" />
      <button type="button" className="lost-again" onClick={() => toggle.current()} tabIndex={open ? 0 : -1} aria-hidden={!open}>Screw it back up</button>
    </main>
  );
}
