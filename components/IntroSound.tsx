"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icons";
import { buildDesk, needleDrop } from "@/lib/sfx";

// The opening sound: a needle drops on a record, which spins up to speed into a warm chord.
// Made live in the browser with the Web Audio API (see lib/sfx.ts), so there is no audio file.
//
// Browsers never let a website play sound before the visitor has tapped, clicked or pressed a key.
// So: we try straight away (works if the browser allows it), otherwise it plays on their first tap.
// The speaker button turns it off/on and the choice is remembered on that device.

const KEY = "zenontm-sound";

function makeContext(): AudioContext | null {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AC ? new AC() : null;
}

// Plays the sound once on a running audio context, then shuts the context down.
function playChime(ctx: AudioContext, record = needleDrop(ctx)) {
  const src = ctx.createBufferSource();
  const vol = ctx.createGain();
  src.buffer = record;
  vol.gain.value = 0.42;
  src.connect(vol).connect(buildDesk(ctx));
  src.start(ctx.currentTime + 0.05);
  setTimeout(() => ctx.close().catch(() => {}), (record.duration + 0.6) * 1000);
}

export default function IntroSound() {
  const [on, setOn] = useState(true);
  const played = useRef(false);

  useEffect(() => {
    let enabled = true;
    try {
      enabled = localStorage.getItem(KEY) !== "off";
    } catch {}
    setOn(enabled);
    if (!enabled) return;
    const ctx = makeContext();
    if (!ctx) return;
    // worked out ahead of time, so the first tap isn't held up
    let record: AudioBuffer | undefined;
    const early = setTimeout(() => { record = needleDrop(ctx); }, 2600);

    const events = ["pointerdown", "keydown", "touchend"] as const;
    const cleanup = () => events.forEach((e) => window.removeEventListener(e, onFirst));
    const go = () => {
      cleanup();
      if (played.current) return; // already played, or the visitor turned sound off first
      played.current = true;
      playChime(ctx, record);
    };
    // Browsers keep audio "asleep" until the visitor interacts. The first tap/click/key wakes it.
    function onFirst(e: Event) {
      if ((e.target as Element | null)?.closest?.(".sound-toggle")) return;
      ctx!.resume().catch(() => {});
    }
    ctx.onstatechange = () => ctx.state === "running" && go();
    if (ctx.state === "running") go();
    else events.forEach((e) => window.addEventListener(e, onFirst));

    return () => {
      clearTimeout(early);
      cleanup();
      ctx.onstatechange = null;
      if (!played.current) ctx.close().catch(() => {});
    };
  }, []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    played.current = true; // the toggle itself shouldn't trigger the first-tap sound
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {}
    if (next) {
      const ctx = makeContext();
      ctx?.resume().then(() => playChime(ctx)).catch(() => {});
    }
  };

  return (
    <button
      className={`sound-toggle${on ? "" : " is-off"}`}
      onClick={toggle}
      aria-label={on ? "Turn sound off" : "Turn sound on"}
      aria-pressed={on}
      title={on ? "Sound on" : "Sound off"}
    >
      <Icon name={on ? "sound" : "muted"} size={18} />
    </button>
  );
}
