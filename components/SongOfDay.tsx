"use client";
import { useEffect, useRef, useState } from "react";

// Song of the day: the song I've played the most today (from stats.fm), with a 30-second
// preview when there is one, the runners-up, and the song of the day for each of the past 6 days.
// If nothing's been played yet today, it shows yesterday's.

type DaySong = {
  title: string;
  artists: string;
  album: string;
  image: string | null;
  url: string | null;
  preview: string | null;
  plays: number;
  minutes: number;
};
type Res = {
  state: "ok";
  day: string;
  isToday: boolean;
  song: DaySong;
  runnersUp: DaySong[];
  week: { day: string; song: DaySong | null }[];
};

const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

export default function SongOfDay() {
  const [data, setData] = useState<Res | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/song-of-the-day")
        .then((r) => r.json())
        .then((d) => alive && d.state === "ok" && setData(d))
        .catch(() => {});
    load();
    const t = setInterval(() => !document.hidden && load(), 5 * 60_000);
    const hush = () => audio.current?.pause(); // somebody put the record on
    window.addEventListener("zt-needle", hush);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("zt-needle", hush);
      audio.current?.pause();
    };
  }, []);

  const toggle = () => {
    const src = data?.song.preview;
    if (!src) return;
    if (!audio.current || audio.current.dataset.src !== src) {
      audio.current?.pause();
      const a = new Audio(src);
      a.dataset.src = src;
      a.volume = 0.8;
      a.ontimeupdate = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
      a.onended = () => { setPlaying(false); setProgress(0); };
      a.onpause = () => setPlaying(false);
      a.onplay = () => setPlaying(true);
      audio.current = a;
    }
    const a = audio.current;
    if (a.paused) {
      // stop any other sound or video on the page first
      document.querySelectorAll("video, audio").forEach((m) => (m as HTMLMediaElement).pause());
      a.play().catch(() => setPlaying(false));
    } else a.pause();
  };

  if (!data) return null;
  const { song, isToday } = data;
  const when = isToday ? "today" : "yesterday";

  return (
    <div className={`sotd ${playing ? "is-playing" : ""}`}>
      <div className="sotd-art">
        <div className="sotd-disc" aria-hidden="true">
          {song.image && <img src={song.image} alt="" />}
        </div>
        <div className="sotd-cover">
          {song.image ? <img src={song.image} alt={`${song.album} cover`} /> : <span className="sotd-noimg" />}
          <span className="sotd-stamp">#1 {isToday ? "today" : "yesterday"}</span>
        </div>
      </div>

      <div className="sotd-info">
        <span className="sotd-kicker">
          {isToday ? "" : "Yesterday, "}{dayLabel(data.day, { weekday: "long", day: "numeric", month: "long" })}
        </span>
        <h3 className="sotd-title">{song.title}</h3>
        <p className="sotd-artist">{song.artists}</p>

        <div className="sotd-count">
          <b>{song.plays}×</b>
          <span>
            played {times(song.plays)} {when}
            <br />
            {Math.max(1, Math.round(song.minutes))} minutes on repeat
          </span>
        </div>

        <div className="sotd-actions">
          {song.preview && (
            <button type="button" className="sotd-play" onClick={toggle} style={{ ["--p" as string]: progress }}>
              <span className="sotd-ring" aria-hidden="true" />
              <span className="sotd-icon" aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
              {playing ? "Pause preview" : "Play 30s preview"}
            </button>
          )}
          {song.url && (
            <a className="sotd-open" href={song.url} target="_blank" rel="noopener noreferrer">
              Open in Spotify
            </a>
          )}
        </div>

        {data.runnersUp.length > 0 && (
          <div className="sotd-also">
            <span className="sotd-label">Also on repeat {when}</span>
            <ol>
              {data.runnersUp.map((s, i) => (
                <li key={s.title + i}>
                  <a href={s.url ?? undefined} target="_blank" rel="noopener noreferrer">
                    <i>{i + 2}</i>
                    {s.image ? <img src={s.image} alt="" loading="lazy" /> : <span className="sotd-noimg" />}
                    <span><b>{s.title}</b><small>{s.artists}</small></span>
                    <em>{s.plays}×</em>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {data.week.some((w) => w.song) && (
        <div className="sotd-week">
          <span className="sotd-label">Song of the day, past week</span>
          <ul>
            {data.week.map((w) =>
              w.song ? (
                <li key={w.day}>
                  <a href={w.song.url ?? undefined} target="_blank" rel="noopener noreferrer" title={`${w.song.title} — ${w.song.artists}`}>
                    {w.song.image ? <img src={w.song.image} alt="" loading="lazy" /> : <span className="sotd-noimg" />}
                    <span className="sw-day">{dayLabel(w.day, { weekday: "short" })}</span>
                    <span className="sw-tip"><b>{w.song.title}</b><small>{w.song.artists}, {w.song.plays}×</small></span>
                  </a>
                </li>
              ) : (
                <li key={w.day} className="sw-empty">
                  <span className="sotd-noimg" />
                  <span className="sw-day">{dayLabel(w.day, { weekday: "short" })}</span>
                </li>
              )
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
