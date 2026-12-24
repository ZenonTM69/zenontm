"use client";
import { useCallback, useEffect, useState } from "react";
import type { SpotifyTrack } from "@/lib/spotify";
import Icon from "./Icons";
import Turntable from "./Turntable";

// Live "Now playing" + "Recently played", using REAL data from your Spotify
// (through this site's own /api/spotify/... routes, so no secrets reach the browser).
// When Spotify isn't connected it says so – it never shows made-up songs.

type NowPlayingRes = {
  state: "ok" | "not_connected" | "reconnect" | "busy" | "error";
  playing?: boolean;
  isPlaying?: boolean;
  progressMs?: number;
  track?: SpotifyTrack;
  retryAt?: string;
};
type RecentItem = { track: SpotifyTrack; playedAt: string };
type RecentRes = { state: NowPlayingRes["state"]; items: RecentItem[]; retryAt?: string };

// "around 22:55" in the visitor's own time
export function backAround(retryAt?: string) {
  if (!retryAt) return "";
  const d = new Date(retryAt);
  if (isNaN(d.getTime()) || d.getTime() < Date.now()) return "";
  return ` It'll be back around ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

export function Cover({ src, size, alt, className = "" }: { src: string | null; size: number; alt: string; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={size} height={size} className={`art art-img ${className}`} style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <div className={`art art-empty ${className}`} style={{ width: size, height: size }} aria-label={alt} role="img">
      <Icon name="spotify" size={Math.round(size * 0.35)} />
    </div>
  );
}

export function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className={`eq ${playing ? "eq-on" : ""}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

export function Offline({ state, retryAt }: { state: NowPlayingRes["state"]; retryAt?: string }) {
  return (
    <div className="offline">
      <span className="offline-icon">
        <Icon name="spotify" size={30} />
      </span>
      <div>
        <h3>{state === "not_connected" ? "Spotify isn't connected yet" : "Live Spotify data is unavailable right now"}</h3>
        <p>
          {state === "not_connected"
            ? "Real listening activity will appear here once it's set up."
            : state === "busy"
            ? "Spotify has asked the site to wait a bit before checking again." + (backAround(retryAt) || " It'll be back on its own.")
            : "Please check back a little later."}
        </p>
      </div>
    </div>
  );
}

export default function SpotifyCard() {
  const [now, setNow] = useState<NowPlayingRes | null>(null);
  const [recent, setRecent] = useState<RecentRes | null>(null);
  const [progress, setProgress] = useState(0);

  // "Now playing" comes from LiveStatus (it already checks every 30 s), so this card
  // doesn't ask Spotify a second time.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<NowPlayingRes>).detail;
      setNow(d);
      setProgress(d.progressMs ?? 0);
    };
    window.addEventListener("zt-nowplaying", on);
    return () => window.removeEventListener("zt-nowplaying", on);
  }, []);
  // one extra check when a song ends (the server answers from its 10 s memory if it can)
  const loadNow = useCallback(async () => {
    try {
      const d = (await (await fetch("/api/spotify/now-playing")).json()) as NowPlayingRes;
      window.dispatchEvent(new CustomEvent("zt-nowplaying", { detail: d }));
    } catch {}
  }, []);

  const loadRecent = useCallback(async () => {
    try {
      setRecent((await (await fetch("/api/spotify/recent")).json()) as RecentRes);
    } catch {
      setRecent({ state: "error", items: [] });
    }
  }, []);

  // Recent list every 2 min, only while the tab is visible.
  useEffect(() => {
    loadRecent();
    const b = setInterval(() => !document.hidden && loadRecent(), 120_000);
    return () => clearInterval(b);
  }, [loadRecent]);

  // Move the progress bar smoothly between checks.
  const duration = now?.track?.durationMs ?? 0;
  const ticking = Boolean(now?.playing && now.isPlaying);
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setProgress((p) => Math.min(duration, p + 1000)), 1000);
    return () => clearInterval(id);
  }, [ticking, duration]);
  // song probably ended: ask what's next, then every 5 s until it changes
  const ended = ticking && duration > 0 && progress >= duration;
  useEffect(() => {
    if (!ended) return;
    void loadNow();
    const id = setInterval(loadNow, 5000);
    return () => clearInterval(id);
  }, [ended, loadNow]);

  if (!now) return <div className="player"><div className="skeleton deck-skel" /><div className="skeleton info-skel" /></div>;
  if (now.state !== "ok") return <Offline state={now.state} retryAt={now.retryAt} />;

  const track = now.playing ? now.track! : recent?.items[0]?.track;
  const isLive = Boolean(now.playing);
  const pct = duration ? Math.min(100, (progress / duration) * 100) : 0;
  const cover = track?.image ?? track?.thumb ?? null;

  return (
    <>
      <article className="player">
        <Turntable id={track?.id ?? null} cover={cover} playing={ticking} live={isLive} pct={pct} />
        {track ? (
          <div className="player-info" key={track.id}>
            <div className="player-now">
              <Cover src={cover} size={116} alt={`${track.album} cover`} className="player-sleeve" />
              <p>
                {isLive ? (now.isPlaying ? "Playing right now" : "Paused") : recent?.items[0] ? `Last played ${timeAgo(recent.items[0].playedAt)}` : "Not listening right now"}
                <span>{track.album}</span>
              </p>
            </div>
            <h3 className="player-title">{track.title}</h3>
            <p className="player-artist">{track.artists}</p>
            {isLive && (
              <div className="player-time">
                <div className="progress" role="progressbar" aria-label="Song progress" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="times">
                  <span>{fmt(progress)}</span>
                  <span>{fmt(duration)}</span>
                </div>
              </div>
            )}
            {track.url && (
              <a className="btn" href={track.url} target="_blank" rel="noopener noreferrer">
                <Icon name="spotify" size={20} /> Open in Spotify
              </a>
            )}
          </div>
        ) : (
          <p className="player-empty">{recent && recent.state !== "ok" ? "Nothing playing right now." : "Nothing played recently."}</p>
        )}
      </article>

      <div className="recent">
        <h3 className="sub">Fresh off the player</h3>
        {!recent ? (
          <div className="shelf">{Array.from({ length: 8 }, (_, i) => <span key={i} className="skeleton shelf-skel" />)}</div>
        ) : recent.state !== "ok" ? (
          <p className="note">
            {recent.state === "busy"
              ? "Spotify has paused this list for a while." + (backAround(recent.retryAt) || " It'll be back on its own.")
              : "Recent plays can't be loaded right now."}
          </p>
        ) : recent.items.length === 0 ? (
          <p className="note">No recent plays to show.</p>
        ) : (
          <ul className="shelf">
            {recent.items.slice(0, 14).map(({ track: t, playedAt }) => (
              <li key={playedAt}>
                <a href={t.url ?? undefined} target="_blank" rel="noopener noreferrer">
                  <span className="shelf-sleeve"><Cover src={t.image ?? t.thumb} size={168} alt={`${t.album} cover`} /></span>
                  <strong>{t.title}</strong>
                  <span>{t.artists}</span>
                  <small>{timeAgo(playedAt)}</small>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
