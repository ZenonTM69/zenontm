"use client";
import { useEffect, useRef, useState } from "react";
import { clunk, cueRecord, cutRecord, loadSong, needle, pressRecord, scratcher, spinRecord, zip, type Song } from "@/lib/sfx";
import { songOnDeck } from "@/lib/site";
import type { Clip } from "@/lib/clip";

// The record player. Left alone it shows what I'm really listening to: the arm is a progress meter
// and the record turns while the song plays. But you can take it over:
// - drag the arm and drop the needle on the record (or press start), and it plays
// - grab the record to scratch it, spin it backwards, or give it a shove
// - 33/45, the pitch slider and start/stop all do what they'd really do
// What you hear is a 30-second clip of the song that's on it (from Apple Music, found by /api/clip), and
// where you drop the needle is where it starts. If there's no clip it plays a beat made for this site.
// Put the arm back, or leave it, and it goes back to showing my music.
// Arm angles: 27.8° = first groove, 48° = last groove (worked out from the drawing below).
const FIRST = 27.8, LAST = 48, TURN = 200; // a record does 200° a second at 33
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export default function Turntable({ cover, playing, live, pct, id }: { id: string | null; cover: string | null; playing: boolean; live: boolean; pct: number }) {
  const deck = useRef<HTMLDivElement>(null), disc = useRef<HTMLDivElement>(null), arm = useRef<SVGGElement>(null), hit = useRef<SVGPathElement>(null);
  const [mine, setMine] = useState(false); // a visitor has taken over
  const [on, setOn] = useState(false);
  const [fast, setFast] = useState(false);
  const [pitch, setPitch] = useState(0); // -1 to 1
  const [note, setNote] = useState("");
  const [used, setUsed] = useState(false);
  const [credit, setCredit] = useState<Clip | null>(null);
  // the clip for the song on the record. The address is looked up when the song changes, the sound only when somebody goes to use it
  const disk = useRef<{ id: string; find: Promise<Clip | null>; sound?: Promise<Song | null> } | null>(null);
  const real = useRef({ playing, live, pct });
  real.current = { playing, live, pct };
  const api = useRef<{ power: () => void; speed: (v: number) => void; wake: () => void } | null>(null);

  useEffect(() => {
    if (!id || !songOnDeck) { disk.current = null; return; }
    disk.current = { id, find: fetch(`/api/clip?id=${id}`).then((r) => r.json()).then((d) => (d.clip as Clip | null) ?? null).catch(() => null) };
  }, [id]);

  useEffect(() => api.current?.wake(), [playing, live, pct]);
  useEffect(() => api.current?.speed((fast ? 1.35 : 1) * (1 + pitch * 0.5)), [fast, pitch]);

  useEffect(() => {
    const el = deck.current, d = disc.current, g = arm.current, h = hit.current;
    if (!el || !d || !g || !h) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = 0, seen = false, dead = false;
    let turn = 0, vel = 0, motor = false, rate = 1; // the platter
    let a = 0, to = 0, lift = 0, down = false, cue = 0, holding = false; // the arm; cue = it's moving itself to this angle
    let taken = false, idle = 0, hand: { at: number; prev: number; v: number } | null = null, old: ReturnType<typeof scratcher> = null, told = 0;
    let song: Song | null = null, cut = "", waiting = false;

    const say = (s: string, ms = 0) => { setNote(s); clearTimeout(told); if (ms) told = window.setTimeout(() => setNote(""), ms); };
    const take = () => { idle = 0; if (taken) return; taken = true; setMine(true); setUsed(true); motor = real.current.playing; setOn(motor); };
    const power = (v: boolean) => { motor = v; setOn(v); };
    const giveBack = () => { taken = down = false; cue = 0; setMine(false); say(""); setCredit(null); spinRecord(0, 0); };
    const sound = () => { const k = disk.current; if (k) k.sound ??= k.find.then((c) => (c ? loadSong(c.src) : null)).catch(() => null); return k; };
    const cueUp = () => song && cueRecord(((clamp(a, FIRST, LAST) - FIRST) / (LAST - FIRST)) * song.seconds);
    const land = () => {
      down = true; lift = 0;
      needle();
      if (!motor) power(true);
      window.dispatchEvent(new Event("zt-needle")); // other music stops
      const k = sound();
      if (k && k.id === cut) { cueUp(); return; }
      const ready = (s: Song | null, c: Clip | null) => {
        song = s; cut = s && k ? k.id : ""; waiting = false;
        cutRecord(s);
        cueUp();
        setCredit(s ? c : null);
        say(s ? "Go on, scratch it." : "No clip of that one, so you get my beat instead.", 6000);
        wake();
      };
      if (!k) return ready(null, null);
      waiting = true;
      void Promise.all([k.sound, k.find]).then(([s, c]) => { if (!dead) ready(s ?? null, c); });
    };

    const frame = (t: number) => {
      raf = 0;
      if (dead || !seen) return;
      const dt = Math.min(0.04, (t - last) / 1000), r = real.current;
      last = t;
      const run = taken ? motor : r.playing && !calm, want = run ? (taken ? rate : 1) : 0;
      // ---- the platter: a motor pulls it up to speed, friction stops it ----
      if (hand) {
        vel += (hand.v - vel) * Math.min(1, dt * 40);
        if (t - hand.at > 45) hand.v *= Math.pow(0.0001, dt); // held still
      } else if (run) vel += (want - vel) * Math.min(1, dt * 3.4);
      else vel = Math.abs(vel) < 0.012 ? 0 : vel - Math.sign(vel) * Math.min(Math.abs(vel), (0.34 + Math.abs(vel) * 0.35) * dt);
      if (!hand) turn = (turn + vel * TURN * dt) % 360;
      d.style.transform = `rotate(${turn.toFixed(2)}deg)`;
      // ---- the arm ----
      if (!holding) {
        if (!taken) to = r.live ? FIRST + (r.pct / 100) * (LAST - FIRST) : 0;
        else if (cue) to = cue;
        else if (down) { if (!waiting) to = clamp(to + ((LAST - FIRST) / (song?.seconds ?? 95)) * (song ? vel : Math.max(0, vel)) * dt, FIRST, LAST); if (to >= LAST) { down = false; to = 0; power(false); clunk(); say(song ? "That's all they let me play." : "That's the end of the record.", 4000); } }
        a += (to - a) * Math.min(1, dt * (down ? 14 : 4.2));
        if (cue && Math.abs(a - cue) < 0.35) { a = to = cue; cue = 0; land(); }
      }
      const up = holding || cue || (!down && taken && a > 1) ? 1 : 0;
      lift += (up - lift) * Math.min(1, dt * 16);
      g.style.transform = `rotate(${(a + (down || (!taken && r.live) ? Math.sin((turn * Math.PI) / 180) * 0.16 * Math.min(1, Math.abs(vel)) : 0)).toFixed(2)}deg)`;
      el.style.setProperty("--lift", lift.toFixed(3));
      // ---- what you hear ----
      if (taken) {
        const ok = spinRecord(vel, down && !holding && !waiting ? (hand ? 1 : 0.8) : 0);
        if (hand && (!down || !ok)) old?.set(vel * 0.7); else old?.set(0);
      } else if (hand) old?.set(vel * 0.7);
      // nobody's touched it for a bit: back to my music
      if (taken && !hand && !holding && !down && !cue && Math.abs(vel) < 0.02 && a < 1) { idle += dt; if (idle > 2.5) giveBack(); }
      else if (taken && !hand && down && !motor && !vel) { idle += dt; if (idle > 9) { down = false; to = 0; clunk(); } }
      else idle = 0;
      if (hand || holding || cue || taken || Math.abs(vel) > 0.01 || run || Math.abs(to - a) > 0.02) raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf && seen && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    api.current = {
      wake,
      speed: (v) => { rate = v; wake(); },
      power: () => {
        clunk();
        const was = taken;
        take();
        if (motor && was) power(false);
        else { power(true); if (!down) cue = FIRST + 0.6; }
        wake();
      },
    };

    // ---- hands on the record ----
    const angleAt = (e: PointerEvent, r: DOMRect) => (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    const spin = (e: PointerEvent) => {
      if (e.button || hand) return;
      e.preventDefault();
      d.setPointerCapture(e.pointerId);
      setUsed(true);
      idle = 0;
      const r = el.querySelector(".deck-record")!.getBoundingClientRect();
      let prev = angleAt(e, r);
      hand = { at: performance.now(), prev, v: 0 };
      old = scratcher();
      d.classList.add("is-scratching");
      const move = (ev: PointerEvent) => {
        if (!hand) return;
        const n = angleAt(ev, r), now = performance.now();
        let by = n - prev;
        if (by > 180) by -= 360;
        if (by < -180) by += 360;
        prev = n;
        turn += by;
        hand.v = hand.v * 0.35 + clamp(by / TURN / (Math.max(4, now - hand.at) / 1000), -7, 7) * 0.65;
        hand.at = now;
        wake();
      };
      const up = () => {
        d.removeEventListener("pointermove", move); d.removeEventListener("pointerup", up); d.removeEventListener("pointercancel", up);
        d.classList.remove("is-scratching");
        if (hand && performance.now() - hand.at > 70) vel = 0; // let go of it standing still
        hand = null;
        old?.stop(); old = null;
        wake();
      };
      d.addEventListener("pointermove", move); d.addEventListener("pointerup", up); d.addEventListener("pointercancel", up);
      wake();
    };

    // ---- hands on the arm ----
    const swing = (e: PointerEvent) => {
      if (e.button || holding) return;
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      take();
      const b = el.getBoundingClientRect(), k = b.width / 560, at = (ev: PointerEvent) => (Math.atan2(478 - (ev.clientX - b.left) / k, (ev.clientY - b.top) / k - 92) * 180) / Math.PI;
      const off = a - at(e), wasDown = down;
      holding = true; down = false; cue = 0;
      if (wasDown) zip();
      el.classList.add("is-arm");
      const move = (ev: PointerEvent) => { a = to = clamp(at(ev) + off, -4, 60); wake(); };
      const up = (ev: PointerEvent) => {
        h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up);
        el.classList.remove("is-arm");
        holding = false;
        if (ev.type === "pointercancel" || a < 21) { to = 0; clunk(); power(false); say(""); } // back on its rest
        else if (a < FIRST - 1) { zip(); to = 0; power(false); say("Missed.", 2500); }
        else if (a > LAST + 1.5) { zip(); cue = 31; say("That's the label, you animal.", 4000); }
        else { to = a; land(); }
        wake();
      };
      h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
      wake();
    };

    const quiet = () => { if (document.hidden && taken) spinRecord(0, 0); };
    el.addEventListener("pointerover", sound);
    el.addEventListener("focusin", sound);
    d.addEventListener("pointerdown", spin);
    h.addEventListener("pointerdown", swing);
    document.addEventListener("visibilitychange", quiet);
    let warm = 0;
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (!seen) { if (taken) spinRecord(0, 0); return; }
      wake();
      // cut the record while nothing else is going on, so there's no hiccup when the needle drops
      if (!warm) warm = "requestIdleCallback" in window ? window.requestIdleCallback(() => pressRecord(), { timeout: 4000 }) : (setTimeout(pressRecord, 800), 1);
    });
    io.observe(el);
    return () => {
      dead = true;
      cancelAnimationFrame(raf); clearTimeout(told); io.disconnect(); old?.stop();
      if (taken) spinRecord(0, 0);
      el.removeEventListener("pointerover", sound); el.removeEventListener("focusin", sound);
      d.removeEventListener("pointerdown", spin); h.removeEventListener("pointerdown", swing); document.removeEventListener("visibilitychange", quiet);
      api.current = null;
    };
  }, []);

  return (
    <div className="deck-wrap">
      <div className={`deck${(mine ? on : playing) ? " is-playing" : ""}`} ref={deck}>
        <svg className="deck-base" viewBox="0 0 560 430" aria-hidden="true">
          <defs>
            <radialGradient id="dk-rim" cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#e9e9e6" /><stop offset=".5" stopColor="#a9a9a4" /><stop offset="1" stopColor="#6d6d69" /></radialGradient>
            <linearGradient id="dk-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /></linearGradient>
          </defs>
          <rect x="4" y="14" width="552" height="412" rx="6" className="dk-side" />
          <rect x="4" y="2" width="552" height="412" rx="6" className="dk-plinth" />
          <rect x="4" y="2" width="552" height="412" rx="6" fill="url(#dk-top)" />
          <circle cx="239" cy="222" r="190" fill="#000" opacity=".22" />
          <circle cx="235" cy="215" r="190" fill="url(#dk-rim)" />
          <circle cx="235" cy="215" r="184" fill="none" stroke="#2b2b29" strokeWidth="5" strokeDasharray="2.6 5.1" />
          <circle cx="235" cy="215" r="178" fill="#1b1b1a" />
          {/* pitch slider: the track, its middle, and the bit you move */}
          <rect x="526" y="196" width="6" height="136" rx="3" className="dk-key" />
          <path d="M513 264 H521 M537 264 H545" stroke="#2b2b29" strokeWidth="2" />
          <rect x="515" y={255 - pitch * 56} width="28" height="18" rx="1" fill="#d9d9d4" stroke="#2b2b29" strokeWidth="2" />
          <path d={`M518 ${264 - pitch * 56} H540`} stroke="#c43b2e" strokeWidth="2.5" />
          {/* arm base */}
          <circle cx="481" cy="97" r="46" fill="#000" opacity=".2" />
          <circle cx="478" cy="92" r="46" fill="url(#dk-rim)" />
          <circle cx="478" cy="92" r="33" fill="#2b2b29" />
        </svg>
        <div className="deck-record">
          <div ref={disc} className="vinyl" style={{ ["--label" as string]: cover ? `center / cover url(${cover})` : "var(--field)" }} />
          <span className="deck-shine" aria-hidden="true" />
          <span className="deck-pin" aria-hidden="true" />
          {!used && <span className="scratch-hint" aria-hidden="true">Scratch me</span>}
        </div>
        <button type="button" className="dk-btn dk-start" onClick={() => api.current?.power()} aria-pressed={mine && on} aria-label={mine && on ? "Stop the record" : "Play a record"}><i /></button>
        <button type="button" className="dk-btn dk-speed" onClick={() => { clunk(); setFast((v) => !v); }} aria-label={fast ? "Speed: 45. Switch to 33" : "Speed: 33. Switch to 45"}><span data-on={!fast || undefined}>33</span><span data-on={fast || undefined}>45</span></button>
        <input className="dk-pitch" type="range" min={-1} max={1} step={0.02} value={pitch} onChange={(e) => { const v = Number(e.target.value); setPitch(Math.abs(v) < 0.07 ? 0 : v); }} aria-label="Pitch" />
        <svg className="deck-arm" viewBox="0 0 560 430" aria-hidden="true">
          <g className="deck-arm-move" ref={arm}>
            <path className="dk-shadow" d="M486 100 L486 300 L482 352" fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="463" y="34" width="30" height="36" rx="6" fill="#4a4a47" />
            <path d="M478 60 L478 300 L474 326" fill="none" stroke="#8d8d88" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M476 60 L476 300 L472 326" fill="none" stroke="#f4f4f0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M484 326 Q500 330 503 342" fill="none" stroke="#cfcfca" strokeWidth="4" strokeLinecap="round" />
            <path d="M464 314 L486 319 L481 346 L466 344 Z" className="dk-head" />
            <circle cx="478" cy="92" r="17" fill="#e9e9e6" stroke="#4a4a47" strokeWidth="4" />
            <path ref={hit} className="deck-arm-hit" d="M478 190 L478 300 L474 340" />
          </g>
        </svg>
      </div>
      <p className="deck-note" role="status">{note}</p>
      {credit && (
        <p className="deck-credit">
          Clip of {credit.title} provided courtesy of iTunes. <a href={credit.url} target="_blank" rel="noopener noreferrer">Hear it all on Apple Music</a>
        </p>
      )}
    </div>
  );
}
