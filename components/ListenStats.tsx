"use client";
import { useEffect, useRef, useState } from "react";
import Receipt from "./Receipt";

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
    const t = setInterval(() => !document.hidden && load(), 60_000);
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

  if (!stats) return <div className="lstats" ref={box} aria-hidden="true" />;
  const { today, allTime } = stats;
  const days = allTime.minutes / 1440;
  const whole = Math.floor(shown);
  const secs = Math.floor((shown - whole) * 60);

  return (
    <div className="lstats" ref={box}>
      <div className="ls-today">
        <h2>
          <b>{n(whole)}</b> {whole === 1 ? "minute" : "minutes"} of music today
        </h2>
        <p>
          {playing.current ? <><i className="ls-dot" /> Still going, {secs} seconds into the next one. </> : null}
          {today.plays} {today.plays === 1 ? "song" : "songs"} since midnight.
        </p>
      </div>
      <Days days={days} />
      <Receipt stats={stats} />
    </div>
  );
}

// One square = one full day (24 hours) of music. The last square is part-filled: that's the day
// being worked on now.
function Days({ days }: { days: number }) {
  const full = Math.floor(days);
  const COLS = 31, S = 20, G = 5;
  const rows = Math.ceil((full + 1) / COLS);
  const at = (i: number) => ({ x: (i % COLS) * (S + G), y: Math.floor(i / COLS) * (S + G) });
  const last = at(full);
  return (
    <figure className="days">
      <svg viewBox={`0 0 ${COLS * (S + G) - G} ${rows * (S + G) - G}`} role="img" aria-label={`${full} squares, one for each full day of music`}>
        {Array.from({ length: full }, (_, i) => (
          <rect key={i} {...at(i)} width={S} height={S} style={{ animationDelay: `${(i % COLS) * 14 + Math.floor(i / COLS) * 26}ms` }} />
        ))}
        <rect x={last.x + 1} y={last.y + 1} width={S - 2} height={S - 2} className="days-next" />
        <rect x={last.x} y={last.y} width={S * (days - full)} height={S} />
      </svg>
      <figcaption>
        One square is 24 hours of music without stopping. I&apos;m on <b>{n(full)} days</b>.
      </figcaption>
    </figure>
  );
}
