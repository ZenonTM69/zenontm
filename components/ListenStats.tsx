"use client";
import { useEffect, useRef, useState } from "react";

// Minutes listened today (resets at midnight) + all-time totals, from stats.fm.
// While a song is playing the counter keeps ticking up live between refreshes.

type Stats = {
  state: "ok";
  today: { minutes: number; plays: number };
  allTime: { minutes: number; plays: number; tracks: number; artists: number; albums: number };
};

const n = (x: number) => Math.round(x).toLocaleString("en-GB");

export default function ListenStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [shown, setShown] = useState(0); // the number on screen (rolls up, then ticks live)
  const fetchedAt = useRef(0);
  const playing = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const seen = useRef(false);

  // load now and every minute
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/stats")
        .then((r) => r.json())
        .then((d) => {
          if (!alive || d.state !== "ok") return;
          fetchedAt.current = Date.now();
          setStats(d);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    const onNow = (e: Event) => {
      const d = (e as CustomEvent).detail;
      playing.current = !!(d?.state === "ok" && d.playing && d.isPlaying);
    };
    window.addEventListener("zt-nowplaying", onNow);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("zt-nowplaying", onNow);
    };
  }, []);

  // roll up when it scrolls into view, then tick live
  useEffect(() => {
    if (!stats) return;
    const el = box.current;
    let raf = 0;
    let start = 0;
    const target = () => stats.today.minutes + (playing.current ? (Date.now() - fetchedAt.current) / 60_000 : 0);
    const frame = (now: number) => {
      if (!start) start = now;
      const p = Math.min(1, (now - start) / 1600);
      const ease = 1 - Math.pow(1 - p, 4);
      setShown(seen.current && p < 1 ? target() * ease : target());
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    const go = () => {
      if (seen.current) return setShown((v) => { const t = target(); return t < v && v - t < 60 ? v : t; });
      seen.current = true;
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver((es) => es[0].isIntersecting && go(), { threshold: 0.4 });
    if (el) io.observe(el);
    // the live estimate never jumps backwards when the real number catches up (unless it is a new day)
    const tick = setInterval(() => seen.current && playing.current && setShown((v) => { const t = target(); return t < v && v - t < 60 ? v : t; }), 1000);
    return () => {
      io.disconnect();
      clearInterval(tick);
      cancelAnimationFrame(raf);
    };
  }, [stats]);

  if (!stats) return null;
  const { today, allTime } = stats;
  const hours = allTime.minutes / 60;
  const days = hours / 24;
  const whole = Math.floor(shown);
  const secs = Math.floor((shown - whole) * 60);

  return (
    <div className="lstats" ref={box}>
      <div className="ls-today">
        <span className="ls-label">
          <i className={playing.current ? "ls-dot on" : "ls-dot"} /> Minutes listened today
        </span>
        <div className="ls-big">
          <b>{n(whole)}</b>
          <span className="ls-unit">min</span>
          {playing.current && <span className="ls-live">+{secs}s live</span>}
        </div>
        <span className="ls-sub">
          {today.plays} {today.plays === 1 ? "song" : "songs"} since midnight · ≈ {(shown / 60).toFixed(1)} hours
        </span>
      </div>
      <div className="ls-all">
        <span className="ls-label">All time</span>
        <ul>
          <li><b>{n(hours)}</b><span>hours</span></li>
          <li><b>{n(allTime.plays)}</b><span>plays</span></li>
          <li><b>{n(allTime.tracks)}</b><span>songs</span></li>
          <li><b>{n(allTime.artists)}</b><span>artists</span></li>
        </ul>
        <p className="ls-days">
          That&apos;s <b>{n(days)} days</b> of music, non-stop.
        </p>
      </div>
    </div>
  );
}
