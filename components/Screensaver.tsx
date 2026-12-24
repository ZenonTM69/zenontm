"use client";
import { useEffect, useRef, useState } from "react";
import { CoreBlock } from "./CoreBlock";
import { pop, swoosh } from "@/lib/sfx";

// DVD screensaver: after a minute with no mouse / keys / scrolling / touching, the screen dims
// and the 3D ZTM block bounces around like the old DVD logo, changing colour on every wall.
// When it finally hits a corner exactly: CORNER!!! Any movement wakes the site back up.
// Typing "dvd" starts it straight away (secret). Never starts during a video or the loading screen.

const IDLE_MS = 60_000;
const SPEED = 190; // px per second, each direction

export default function Screensaver() {
  const [on, setOn] = useState(false);
  const [corners, setCorners] = useState(0);
  const [bounces, setBounces] = useState(0);
  const [party, setParty] = useState(0); // bumps on each corner hit to replay the celebration
  const logo = useRef<HTMLDivElement>(null);
  const onRef = useRef(false);
  onRef.current = on;

  // ---- idle detection ----
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    let typed = "";
    let justStarted = 0;
    const busy = () =>
      document.hidden ||
      !!document.querySelector(".preloader, .lightbox, .bin-over, .smash-ui") ||
      Array.from(document.querySelectorAll("video")).some((v) => !v.paused);
    const arm = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (busy()) return arm();
        justStarted = performance.now();
        setOn(true);
      }, IDLE_MS);
    };
    const wake = (e: Event) => {
      if (e.type === "keydown") {
        const k = (e as KeyboardEvent).key;
        const t = e.target as HTMLElement;
        if (k?.length === 1 && !t.closest("input, textarea, [contenteditable]")) {
          typed = (typed + k.toLowerCase()).slice(-3);
          if (typed === "dvd") {
            typed = "";
            justStarted = performance.now();
            setOn(true);
            return;
          }
        }
      }
      // ignore the tiny wobble right as it starts
      if (onRef.current && performance.now() - justStarted > 600) setOn(false);
      arm();
    };
    const evs = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"];
    evs.forEach((ev) => window.addEventListener(ev, wake, { passive: true, capture: true }));
    arm();
    return () => {
      clearTimeout(timer);
      evs.forEach((ev) => window.removeEventListener(ev, wake, { capture: true }));
    };
  }, []);

  // ---- bouncing ----
  useEffect(() => {
    if (!on) return;
    const el = logo.current;
    if (!el) return;
    swoosh();
    const W = () => window.innerWidth, H = () => window.innerHeight;
    const size = () => el.offsetWidth;
    let x = Math.random() * Math.max(1, W() - size());
    let y = Math.random() * Math.max(1, H() - size());
    let vx = SPEED * (Math.random() < 0.5 ? -1 : 1), vy = SPEED * (Math.random() < 0.5 ? -1 : 1);
    let hue = 0, last = performance.now(), raf = 0, hitX = -1e9, hitY = -1e9;
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      x += vx * dt;
      y += vy * dt;
      const s = size();
      let wall = false;
      if (x <= 0) { x = 0; vx = Math.abs(vx); hitX = now; wall = true; }
      if (x >= W() - s) { x = W() - s; vx = -Math.abs(vx); hitX = now; wall = true; }
      if (y <= 0) { y = 0; vy = Math.abs(vy); hitY = now; wall = true; }
      if (y >= H() - s) { y = H() - s; vy = -Math.abs(vy); hitY = now; wall = true; }
      if (wall) {
        hue = (hue + 70 + Math.random() * 110) % 360; // new colour every bounce, like the DVD logo
        el.style.filter = `hue-rotate(${hue.toFixed(0)}deg)`;
        setBounces((b) => b + 1);
        // both walls within a blink of each other = it hit the corner
        if (Math.abs(hitX - hitY) < 90) {
          hitX = hitY = -1e9;
          setCorners((c) => c + 1);
          setParty((p) => p + 1);
          pop();
        }
      }
      el.style.transform = `translate(${x}px, ${y}px)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  if (!on) return null;
  return (
    <div className="dvd" aria-hidden="true">
      <div className="dvd-logo" ref={logo}>
        <CoreBlock />
      </div>
      <div className="dvd-top">Move to wake me up</div>
      <div className="dvd-stats">
        <span>bounces <b>{bounces}</b></span>
        <span>corners <b>{corners}</b></span>
      </div>
      {party > 0 && (
        <div className="dvd-corner" key={party}>
          CORNER!!!
        </div>
      )}
    </div>
  );
}
