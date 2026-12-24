"use client";
import { useEffect, useState } from "react";

// A huge band that scrolls the song I'm playing right now across the screen, karaoke style:
// the letters fill in with colour from left to right as the song plays (real song position).
// Only shows while Spotify says something is playing. Uses the data LiveStatus already loads.

type Track = { title: string; artists: string; durationMs: number };
type Now = { state?: string; playing?: boolean; isPlaying?: boolean; progressMs?: number; track?: Track };

export default function KaraokeStrip() {
  const [now, setNow] = useState<Now | null>(null);
  const [ms, setMs] = useState(0);

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Now>).detail;
      setNow(d);
      setMs(d?.progressMs ?? 0);
    };
    window.addEventListener("zt-nowplaying", on);
    return () => window.removeEventListener("zt-nowplaying", on);
  }, []);

  // move the fill along smoothly between Spotify checks
  const playing = Boolean(now?.playing && now.isPlaying);
  const dur = now?.track?.durationMs ?? 0;
  useEffect(() => {
    if (!playing || !dur) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const t = performance.now();
      setMs((m) => Math.min(dur, m + (t - last)));
      last = t;
    }, 200);
    return () => clearInterval(id);
  }, [playing, dur, now]);

  if (!now || now.state !== "ok" || !now.playing || !now.track) return null;

  const pct = dur ? Math.min(100, (ms / dur) * 100) : 0;
  const line = `${now.track.title} — ${now.track.artists}`;
  // the text repeated enough to fill a wide screen, twice over so the loop is seamless
  const run = Array.from({ length: 4 }, (_, i) => (
    <span key={i}>
      {now.track!.title} <em>{now.track!.artists}</em>
    </span>
  ));
  const fmt = (v: number) => `${Math.floor(v / 60000)}:${String(Math.floor((v % 60000) / 1000)).padStart(2, "0")}`;

  return (
    <div className={`karaoke${playing ? "" : " is-paused"}`} role="status" aria-label={`Now playing: ${line}`}>
      <div className="kk-row" aria-hidden="true">
        <div className="kk-track kk-base">{run}{run}</div>
      </div>
      {/* the same text in solid colour, revealed up to how far into the song we are */}
      <div className="kk-row kk-fill" aria-hidden="true" style={{ clipPath: `inset(0 ${(100 - pct).toFixed(2)}% 0 0)` }}>
        <div className="kk-track">{run}{run}</div>
      </div>
      <div className="kk-meta" aria-hidden="true">
        <span>{playing ? "Fills up as the song plays" : "Paused"}</span>
        <span>{fmt(ms)} / {fmt(dur)}</span>
      </div>
      <div className="kk-bar" aria-hidden="true" style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}
