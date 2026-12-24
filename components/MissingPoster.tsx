"use client";
import { useEffect, useRef, useState } from "react";
import type { Social } from "@/lib/site";
import Icon, { iconShape } from "./Icons";
import { copyText } from "./useCopy";
import { createPaper, type Paper } from "@/lib/paper";
import { crinkle, settle, snap, tearing } from "@/lib/sfx";

// The socials: a "Have you seen this man?" poster with tear-off strips.
// - Grab a strip and pull: it rips along the dotted line as far as you pull it. Let go halfway and
//   it hangs there half torn. Pull it right off and the profile opens when you drop it.
// - Click, tap or Enter does the ripping for you. Discord copies the username instead.
// - "Last seen" is live: it shows the song that's playing, or the last one played.
// - A fresh strip slides back in a few seconds later, so every link always comes back.

type Track = { title: string; artists: string };
type Seen = { track: Track; live: boolean } | null;

export default function MissingPoster({ socials, photo, status }: { socials: Social[]; photo: string; status?: string }) {
  const [seen, setSeen] = useState<Seen>(null);
  const row = useRef<HTMLUListElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paper = useRef<Paper>(null);
  const [copied, setCopied] = useState(-1);

  const copy = (i: number) => {
    void copyText(socials[i].handle).then((ok) => {
      if (!ok) return;
      setCopied(i);
      setTimeout(() => setCopied(-1), 2000);
    });
  };

  // Live song from LiveStatus (no extra Spotify requests)
  useEffect(() => {
    const now = (e: Event) => {
      const d = (e as CustomEvent<{ playing?: boolean; track?: Track }>).detail;
      if (d?.playing && d.track) setSeen({ track: d.track, live: true });
      else setSeen((s) => (s ? { ...s, live: false } : s));
    };
    const last = (e: Event) => {
      const t = (e as CustomEvent<Track>).detail;
      if (t) setSeen({ track: t, live: false });
    };
    window.addEventListener("zt-nowplaying", now);
    window.addEventListener("zt-lastplayed", last);
    return () => {
      window.removeEventListener("zt-nowplaying", now);
      window.removeEventListener("zt-lastplayed", last);
    };
  }, []);

  // The strips are real simulated paper (lib/paper.ts), drawn on a canvas over these links.
  // Without WebGL, or with "reduce motion" on, they stay plain strips that open straight away.
  useEffect(() => {
    const el = row.current, cv = canvas.current;
    if (!el || !cv || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const slots = Array.from(el.children) as HTMLElement[];
    const infos = socials.map((s, i) => {
      const css = getComputedStyle(slots[i]);
      return {
        handle: s.handle,
        label: s.name + (s.live && s.followers ? `, ${s.followers} followers` : ""),
        icon: iconShape(s.icon),
        brand: css.getPropertyValue("--brand-solid") || "#161512",
        brandInk: css.getPropertyValue("--brand-hover") || "#fff",
      };
    });
    const busy = new Set<number>();
    let held = -1, moved = false, x0 = 0, y0 = 0, px = 0, py = 0;
    const visit = (i: number, wait: number) => {
      const s = socials[i];
      if (s.copy) copy(i); else setTimeout(() => openLink(s.url), wait);
    };
    const p = createPaper(cv, el, infos, {
      tearing,
      torn: (i) => {
        snap();
        busy.add(i);
        if (held !== i) visit(i, 380); // pulled by hand? then it opens when you let go of it
      },
      back: (i) => { busy.delete(i); settle(); },
    });
    if (!p) return;
    paper.current = p;
    el.classList.add("is-paper");
    const snapshot = () => p.redraw();
    window.addEventListener("zt-snapshot", snapshot);

    const at = (t: EventTarget | null) => slots.findIndex((n) => n.contains(t as Node));
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (held >= 0) {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) > 5) moved = true;
        if (moved) p.move(e.clientX, e.clientY);
      } else if (el.contains(e.target as Node)) {
        if (px) p.brush(e.clientX, e.clientY, e.clientX - px, e.clientY - py);
        px = e.clientX; py = e.clientY;
      } else px = 0;
    };
    const down = (e: PointerEvent) => {
      const i = at(e.target);
      if (e.pointerType !== "mouse" || e.button !== 0 || i < 0 || busy.has(i)) return;
      moved = false;
      x0 = e.clientX; y0 = e.clientY;
      if (p.grab(i, x0, y0)) { held = i; crinkle(); document.documentElement.classList.add("is-ripping"); }
    };
    const up = () => {
      if (held < 0) return;
      const i = held;
      held = -1;
      document.documentElement.classList.remove("is-ripping");
      if (p.drop()) visit(i, 120);
      px = 0;
    };
    const click = (e: MouseEvent) => {
      const i = at(e.target);
      if (i < 0 || e.ctrlKey || e.metaKey || e.shiftKey) return; // let the browser open it its own way
      e.preventDefault();
      if (moved && e.detail) { moved = false; return; }
      if (busy.has(i)) return;
      busy.add(i);
      const keyboard = !e.detail;
      if (!(keyboard ? p.pull(i) : p.pull(i, e.clientX, e.clientY))) busy.delete(i);
    };
    const over = (e: Event) => { const i = at(e.target); if (i >= 0) p.hover(i, true); };
    const out = (e: Event) => { const i = at(e.target); if (i >= 0) p.hover(i, false); };
    el.addEventListener("pointerdown", down);
    el.addEventListener("click", click);
    el.addEventListener("pointerover", over);
    el.addEventListener("pointerout", out);
    el.addEventListener("focusin", over);
    el.addEventListener("focusout", out);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.classList.remove("is-paper");
      document.documentElement.classList.remove("is-ripping");
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("click", click);
      el.removeEventListener("pointerover", over);
      el.removeEventListener("pointerout", out);
      el.removeEventListener("focusin", over);
      el.removeEventListener("focusout", out);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("zt-snapshot", snapshot);
      p.destroy();
      paper.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socials]);

  return (
    <div className="mp">
      <i className="mp-staple" /><i className="mp-staple" />
      <h2 className="mp-title">Have you seen <span>this man?</span></h2>
      <div className="mp-body">
        <div className="mp-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="ZenonTM" loading="lazy" />
        </div>
        <dl className="mp-facts">
          <div><dt>Name</dt><dd>ZenonTM</dd></div>
          <div>
            <dt>Last seen</dt>
            <dd>{seen ? <>{seen.live ? "Right now, playing" : "Playing"} {seen.track.title} by {seen.track.artists}</> : "On the internet"}</dd>
          </div>
          {status && <div><dt>Possibly</dt><dd>{status}</dd></div>}
          <div><dt>If found</dt><dd>Rip off a strip and say hi</dd></div>
        </dl>
      </div>
      <ul className="mp-strips" ref={row}>
        {socials.map((s, i) => (
          <li key={s.name} className={`mp-slot brand-${s.icon}`}>
            <span className="mp-copied" aria-live="polite">{copied === i ? "Copied" : ""}</span>
            <a
              className="mp-strip"
              href={s.copy ? "#connect" : s.url}
              target={s.copy ? undefined : "_blank"}
              rel="noopener noreferrer"
              draggable={false}
              aria-label={s.copy ? `Copy my ${s.name} username, ${s.handle}` : `${s.name}: ${s.handle} (opens in a new tab)`}
              onClick={(e) => { if (!paper.current && s.copy) { e.preventDefault(); copy(i); } }}
            >
              <span className="mp-text">
                <b>{s.handle}</b>
                <small>{s.name}{s.live && s.followers ? `, ${s.followers} followers` : ""}</small>
              </span>
              <Icon name={s.icon} size={30} />
            </a>
          </li>
        ))}
        <li className="mp-sheet" role="presentation"><canvas ref={canvas} aria-hidden="true" /></li>
      </ul>
    </div>
  );
}

function openLink(url: string) {
  const w = window.open(url, "_blank");
  if (w) w.opener = null;
  else window.location.href = url; // popup blocked: open here instead
}
