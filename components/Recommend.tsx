"use client";
import { useEffect, useRef, useState } from "react";
import { pop } from "@/lib/sfx";

// "Recommend me a song": visitors search Spotify (or paste a Spotify link), pick a song,
// and instantly see if I've heard it (play count + last time, from my full stats.fm history),
// or if I'm listening to it RIGHT NOW. Sending adds it to my "Recommended by visitors" playlist.

type Song = {
  id: string;
  title: string;
  artists: { id: string; name: string }[];
  album: string;
  image: string | null;
  thumb: string | null;
  url: string | null;
};
type Check = {
  state: "ok";
  song: Song;
  heard: { plays: number; minutes: number; lastPlayed: string | null } | null;
  playingNow: boolean;
  alreadySent: boolean;
  open: boolean;
};

const names = (s: Song) => s.artists.map((a) => a.name).join(", ");

function ago(iso: string) {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) {
    const h = Math.floor((Date.now() - d.getTime()) / 3_600_000);
    return h < 1 ? "less than an hour ago" : h === 1 ? "an hour ago" : `${h} hours ago`;
  }
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return `back in ${d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`;
}
const mins = (m: number) => (m >= 120 ? `${Math.round(m / 60).toLocaleString("en-GB")} hours` : `${Math.max(1, Math.round(m))} minutes`);

function verdict(c: Check) {
  const plays = c.heard?.plays ?? 0;
  const last = c.heard?.lastPlayed ? ago(c.heard.lastPlayed) : null;
  if (c.playingNow) return { tone: "live", big: "On it right now", line: "I'm literally listening to this as we speak. Great minds." };
  if (!c.heard) return { tone: "unknown", big: "Can't check", line: "My listening history isn't answering right now. You can still send it." };
  if (plays === 0) return { tone: "new", big: "Never heard it", line: "I've never played this one. Send it!" };
  if (plays === 1) return { tone: "once", big: "Heard it once", line: `Just the one play, ${last}. Maybe it deserves another go?` };
  if (plays < 10) return { tone: "few", big: `Heard it ${plays} times`, line: `Last played ${last}. Not in my heavy rotation yet, push it.` };
  if (plays < 100) return { tone: "lots", big: `${plays} plays`, line: `I already know this one. Last played ${last}, ${mins(c.heard.minutes)} in total.` };
  return { tone: "obsessed", big: `${plays.toLocaleString("en-GB")} plays`, line: `Certified banger. That's ${mins(c.heard.minutes)} of this song alone. Last played ${last}.` };
}

export default function Recommend() {
  const [q, setQ] = useState("");
  const [songs, setSongs] = useState<Song[]>([]);
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<Song | null>(null);
  const [check, setCheck] = useState<Check | null>(null);
  const [checking, setChecking] = useState(false);
  const [sent, setSent] = useState<"" | "sending" | "added" | "already" | "error" | "slow" | "closed">("");
  const reqId = useRef(0);

  // search as you type (waits until you stop typing)
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setSongs([]);
      setNote("");
      return;
    }
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await fetch(`/api/recommend/search?q=${encodeURIComponent(term)}`);
        const d = await r.json();
        if (id !== reqId.current) return;
        if (d.state === "ok") {
          setSongs(d.songs.slice(0, 6));
          setNote(d.songs.length ? "" : "Nothing found. Try the artist's name too.");
        } else if (d.state === "slow") setNote("Easy there, too many searches. Try again in a minute.");
        else setNote("Spotify search is taking a breather. Try again in a bit.");
      } catch {
        if (id === reqId.current) setNote("Couldn't search right now.");
      } finally {
        if (id === reqId.current) setSearching(false);
      }
    }, 550);
    return () => clearTimeout(t);
  }, [q]);

  const pick = async (s: Song) => {
    setPicked(s);
    setCheck(null);
    setSent("");
    setChecking(true);
    try {
      const d = await (await fetch(`/api/recommend/check?id=${s.id}`)).json();
      if (d.state === "ok") setCheck(d);
    } catch {}
    setChecking(false);
  };

  const send = async () => {
    if (!picked) return;
    setSent("sending");
    try {
      const r = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: picked.id }),
      });
      const d = await r.json();
      if (d.state === "ok") {
        setSent(d.result);
        if (d.result === "added") pop();
      } else setSent(d.state === "slow" ? "slow" : d.state === "closed" ? "closed" : "error");
    } catch {
      setSent("error");
    }
  };

  const reset = () => {
    setPicked(null);
    setCheck(null);
    setSent("");
    setQ("");
  };

  const v = check ? verdict(check) : null;
  const plays = check?.heard?.plays ?? 0;
  const label = check?.playingNow ? "Send it anyway" : plays > 0 ? "Recommend it again" : "Send it to me";

  return (
    <div className="rec glass">
      {!picked && (
        <div className="rec-search">
          <label className="rec-field">
            <svg className="rec-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.6" />
              <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search a song or paste a link"
              aria-label="Search for a song to recommend"
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
            />
            {searching && <span className="rec-spin" aria-hidden="true" />}
          </label>
          {note && <p className="rec-note">{note}</p>}
          {songs.length > 0 && (
            <ul className="rec-results">
              {songs.map((s, i) => (
                <li key={s.id} style={{ ["--i" as string]: i }}>
                  <button type="button" onClick={() => pick(s)}>
                    {s.thumb ? <img src={s.thumb} alt="" loading="lazy" /> : <span className="rec-noimg" />}
                    <span className="rec-txt">
                      <b>{s.title}</b>
                      <small>{names(s)}</small>
                    </span>
                    <span className="rec-go" aria-hidden="true">→</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!songs.length && !note && (
            <p className="rec-hint">Pick a song and I&apos;ll check my entire listening history to see if I&apos;ve heard it.</p>
          )}
        </div>
      )}

      {picked && (
        <div className={`rec-pick ${v ? "tone-" + v.tone : ""}`}>
          <div className="rec-cover">
            {picked.image ? <img src={picked.image} alt={`${picked.album} cover`} /> : <span className="rec-noimg" />}
            {check?.playingNow && <span className="rec-eq" aria-hidden="true"><i /><i /><i /><i /></span>}
          </div>
          <div className="rec-info">
            <span className="rec-kicker">{checking ? "Checking my history…" : "The verdict"}</span>
            <h3>{picked.title}</h3>
            <p className="rec-artist">{names(picked)}</p>

            {checking && <div className="rec-scan" aria-hidden="true"><i /></div>}
            {v && (
              <div className="rec-verdict" aria-live="polite">
                <strong>{v.big}</strong>
                <p>{v.line}</p>
              </div>
            )}

            {check && (
              <div className="rec-actions">
                {sent === "added" ? (
                  <p className="rec-done">Sent! It&apos;s at the top of my &quot;Recommended by visitors&quot; playlist. 💌</p>
                ) : sent === "already" || check.alreadySent ? (
                  <p className="rec-done">Someone already sent this one, it&apos;s on my list ✓</p>
                ) : !check.open || sent === "closed" ? (
                  <p className="rec-note">Sending opens very soon. Check back!</p>
                ) : (
                  <button type="button" className="rec-send" onClick={send} disabled={sent === "sending"}>
                    {sent === "sending" ? "Sending…" : label}
                  </button>
                )}
                {sent === "slow" && <p className="rec-note">You&apos;ve sent a lot already. Give it an hour.</p>}
                {sent === "error" && <p className="rec-note">That didn&apos;t go through. Try again in a minute.</p>}
                <button type="button" className="rec-back" onClick={reset}>
                  {sent === "added" ? "Send another" : "← Pick another"}
                </button>
              </div>
            )}
            {!checking && !check && (
              <div className="rec-actions">
                <p className="rec-note">Couldn&apos;t load that song.</p>
                <button type="button" className="rec-back" onClick={reset}>← Pick another</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
