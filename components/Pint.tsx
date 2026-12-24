"use client";
import { useEffect, useRef, useState } from "react";
import { createPint } from "@/lib/pint";
import { drip, glassDown, pourSound, slide, slosh, smash, tinkle } from "@/lib/sfx";

// The pint in "Buy me a drink" (the liquid itself is in lib/pint.ts).
// - It's poured from the tap when you scroll to it. Hold the tap handle to pour more (or far too much).
// - Pick it up and move it: the beer sloshes. Pull it right over to one side and it pours out.
// - On a phone, tap it once, then tilt the phone.
// - Spill the lot and you get told off, then it's poured again.
// - Let go of it up in the air and it smashes, and somebody slides you a new one along the bar.
const TOLD_OFF = ["You spilt it. That's another one you owe me.", "Again? Seriously?", "Right, you're barred.", "Fine. One more."];
const BROKE = ["That's coming out of your tab.", "That was my favourite glass.", "You're paying for that.", "We're running out of glasses.", "Plastic cup for you next time."];

type Motion = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

export default function Pint() {
  const spot = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const bits = useRef<HTMLCanvasElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const section = spot.current?.closest<HTMLElement>("section");
    const cv = canvas.current, h = hit.current, tapEl = handle.current;
    if (!section || !spot.current || !cv || !h || !tapEl || !bits.current || !hand.current) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const touch = window.matchMedia("(pointer: coarse)").matches;
    setNote(calm ? "" : touch ? "Tap it, then tilt your phone" : "Pick it up, or pull the tap");
    let spills = 0, breaks = 0;
    const p = createPint(cv, section, spot.current, h, bits.current, hand.current, {
      empty: () => setNote(TOLD_OFF[spills++ % TOLD_OFF.length]),
      pour: pourSound,
      down: glassDown,
      drip,
      slosh,
      smash: (hard) => {
        smash(hard);
        setNote("");
        section.classList.remove("is-jolted");
        void section.offsetWidth;
        section.classList.add("is-jolted");
      },
      bit: tinkle,
      slide: () => { slide(); setNote(BROKE[breaks++ % BROKE.length]); },
      tap: (open) => section.classList.toggle("is-pouring", open),
    });
    if (!p) return;
    if (calm) return () => p.destroy(); // it fills up and sits there

    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      p.grab(e.clientX, e.clientY);
      section.classList.add("is-holding");
    };
    const move = (e: PointerEvent) => p.move(e.clientX, e.clientY);
    const up = (e: Event) => { p.drop(e.type !== "pointerup"); p.pull(false); section.classList.remove("is-holding"); };
    let pulls = 0;
    const pull = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      p.pull(true);
      section.classList.add("is-holding");
      if (++pulls === 1) setNote("Say when.");
    };

    // Phones: the beer stays level with the real world. iPhones ask permission first, on a tap.
    let on = false;
    const lean = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || window.innerWidth > window.innerHeight) return;
      p.lean((Math.abs(e.beta ?? 0) > 100 ? 0 : e.gamma) * (Math.PI / 180));
    };
    const tap = async () => {
      if (!touch) return;
      p.nudge();
      if (on || !("DeviceOrientationEvent" in window)) return;
      const ask = (DeviceOrientationEvent as Motion).requestPermission;
      const ok = ask ? await ask().catch(() => "denied") : "granted";
      if (ok !== "granted") return setNote("");
      on = true;
      window.addEventListener("deviceorientation", lean);
      setNote("Now tilt your phone. Carefully.");
    };
    h.addEventListener("pointerdown", down);
    tapEl.addEventListener("pointerdown", pull);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", up);
    h.addEventListener("click", tap);
    return () => {
      h.removeEventListener("pointerdown", down);
      tapEl.removeEventListener("pointerdown", pull);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", up);
      h.removeEventListener("click", tap);
      window.removeEventListener("deviceorientation", lean);
      section.classList.remove("is-holding");
      p.destroy();
    };
  }, []);

  return (
    <div className="pint-wrap" aria-hidden="true">
      <div className="pint-spot" ref={spot}>
        <div className="pint-hit" ref={hit} />
        <div className="tap">
          <i className="tap-pipe" />
          <svg className="tap-body" viewBox="0 0 120 190">
            <defs>
              <linearGradient id="tap-v" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8d959d" /><stop offset=".18" stopColor="#fff" /><stop offset=".42" stopColor="#c3cad1" /><stop offset=".62" stopColor="#59626b" /><stop offset=".85" stopColor="#b6bec6" /><stop offset="1" stopColor="#6b747d" /></linearGradient>
              <linearGradient id="tap-h"><stop offset="0" stopColor="#707982" /><stop offset=".22" stopColor="#fff" /><stop offset=".5" stopColor="#b9c1c9" /><stop offset=".74" stopColor="#525b64" /><stop offset="1" stopColor="#a9b1b9" /></linearGradient>
            </defs>
            <g className="tap-lever">
              <path d="M73 92 L75 66 H81 L83 92Z" fill="url(#tap-h)" />
              <path className="tap-grip" d="M67 68 L62 6 Q78 -4 94 6 L89 68Z" />
              <text className="tap-name" transform="translate(83.5 61) rotate(-90)" textLength="48">ZENON</text>
            </g>
            <path d="M0 96 H34 V122 H0Z" fill="url(#tap-v)" /><path d="M22 88 H36 V130 H22Z" fill="url(#tap-v)" />
            <path d="M36 95 H70 V123 H36Z" fill="url(#tap-v)" /><path d="M62 86 H94 V132 Q94 138 90 140 H66 Q62 138 62 132Z" fill="url(#tap-h)" />
            <path d="M68 140 H88 L86 182 H70Z" fill="url(#tap-h)" /><path d="M67 178 H89 V188 H67Z" fill="url(#tap-h)" />
          </svg>
          <div className="tap-hit" ref={handle} />
        </div>
        <div className="pint-bar" />
        <div className="pint-hand" ref={hand}>
          <svg viewBox="0 0 230 120">
            <path d="M-3000 34 H92 V96 H-3000Z" className="ph-sleeve" />
            <path d="M88 25 H112 V105 H88Z" className="ph-glove" />
            <path d="M110 38 C122 26 142 22 160 25 C168 26 171 33 167 39 L160 45 L214 46 C231 47 231 68 214 69 L170 70 C178 73 178 85 169 87 C175 91 172 102 162 102 C148 104 124 104 110 94Z" className="ph-glove" />
            <path d="M170 70 C160 68 152 69 146 72 M169 87 C160 84 152 85 147 88 M126 50 L141 49 M125 61 L140 61 M126 72 L139 73" className="ph-line" />
          </svg>
        </div>
      </div>
      <p className="pint-note">{note}</p>
      <canvas className="pint-canvas" ref={canvas} />
      <canvas className="pint-canvas pint-bits" ref={bits} />
    </div>
  );
}
