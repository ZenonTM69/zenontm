"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Photo } from "@/lib/site";
import Icon from "./Icons";

// The gallery is a swipeable 3D "reel" (newest first, in the order of the list in lib/site.ts).
// - The clip in the middle plays (muted until you press the sound button); the others tilt away.
// - Swipe, drag with the mouse, use the arrows/keyboard or the thumbnails to move.
// - Click the middle clip to open it full screen with sound and controls.
// - Clips added in the last 3 weeks (the `added` date) get a "NEW" badge.
const NEW_DAYS = 21;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export default function Gallery({ photos }: { photos: Photo[] }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [sound, setSound] = useState(false);
  const [inView, setInView] = useState(false);
  const [now, setNow] = useState<number | null>(null); // set after load, so server and browser agree
  const wrap = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const activeRef = useRef(0);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const n = photos.length;

  useEffect(() => setNow(Date.now()), []);

  // ---- 3D positions: every card gets --d (distance from the middle, in cards) while scrolling
  const layout = useCallback(() => {
    const t = track.current;
    if (!t) return;
    const mid = t.scrollLeft + t.clientWidth / 2;
    let best = 0, bestD = Infinity;
    t.querySelectorAll<HTMLElement>(".reel-card").forEach((c, i) => {
      const step = c.offsetWidth * 0.9 || 1;
      const d = (c.offsetLeft + c.offsetWidth / 2 - mid) / step;
      const cd = clamp(d, -3, 3);
      c.style.setProperty("--d", cd.toFixed(3));
      c.style.setProperty("--ad", Math.abs(cd).toFixed(3));
      c.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
    });
    if (best !== activeRef.current) { activeRef.current = best; setActive(best); }
  }, []);

  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let raf = 0;
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(layout); };
    t.scrollLeft = 0; // always start on the newest (browsers may restore an old scroll position)
    layout();
    t.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(raf); t.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [layout, n]);

  // only play anything while the gallery is on screen
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // play the middle clip, pause the rest, and drive its progress bar
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    const cards = t.querySelectorAll<HTMLElement>(".reel-card");
    cards.forEach((c, i) => {
      const v = c.querySelector("video");
      if (!v) return;
      if (i === active && inView && open === null) {
        v.muted = !sound;
        v.play().catch(() => { v.muted = true; setSound(false); v.play().catch(() => {}); });
      } else if (!v.paused) v.pause();
    });
    const card = cards[active];
    const v = card?.querySelector("video");
    if (!card || !v) return;
    const tick = () => card.style.setProperty("--p", v.duration ? String(v.currentTime / v.duration) : "0");
    v.addEventListener("timeupdate", tick);
    return () => v.removeEventListener("timeupdate", tick);
  }, [active, inView, open, sound]);

  // keep the thumbnail for the middle clip visible in the strip
  useEffect(() => {
    const s = strip.current;
    const th = s?.children[active] as HTMLElement | undefined;
    if (!s || !th) return;
    s.scrollTo({ left: th.offsetLeft - s.clientWidth / 2 + th.offsetWidth / 2, behavior: "smooth" });
  }, [active]);

  const go = useCallback((i: number, smooth = true) => {
    const t = track.current;
    const c = t?.querySelectorAll<HTMLElement>(".reel-card")[(i + n) % n];
    if (!t || !c) return;
    t.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - t.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
  }, [n]);

  // ---- mouse drag (touch screens already swipe natively)
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !track.current) return;
    drag.current = { x: e.clientX, left: track.current.scrollLeft, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, t = track.current;
    if (!d || !t) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) { d.moved = true; t.classList.add("is-dragging"); t.setPointerCapture(e.pointerId); }
    if (d.moved) t.scrollLeft = d.left - dx;
  };
  const onUp = () => {
    const d = drag.current, t = track.current;
    if (!d || !t) return;
    if (d.moved) {
      t.classList.remove("is-dragging");
      go(activeRef.current);
      setTimeout(() => (drag.current = null), 0); // swallow the click that ends a drag
    } else drag.current = null;
  };

  const onCard = (i: number) => {
    if (drag.current?.moved) return;
    if (i === activeRef.current) setOpen(i);
    else go(i);
  };

  // ---- full-screen viewer
  const close = useCallback(() => {
    setOpen((i) => {
      if (i !== null) requestAnimationFrame(() => requestAnimationFrame(() => go(i, false))); // land on the clip you were watching
      return null;
    });
  }, [go]);
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n)), [n]);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [open, close, step]);

  if (n === 0) {
    return (
      <div className="gallery-empty">
        <span className="ge-frame" aria-hidden="true" />
        <p>Nothing up yet.</p>
      </div>
    );
  }

  const isNew = (p: Photo) => now !== null && !!p.added && now - Date.parse(p.added) < NEW_DAYS * 864e5;
  const newCount = photos.filter(isNew).length;
  const kind = (p: Photo) => (p.video ? "clip" : "photo");
  const current = open !== null ? photos[open] : null;
  const glow = photos[active]?.poster ?? (photos[active]?.video ? undefined : photos[active]?.src);

  return (
    <>
      <div className="reel" ref={wrap}>
        {glow && <div className="reel-glow" key={glow} style={{ backgroundImage: `url(${glow})` }} aria-hidden="true" />}

        <div className="reel-top">
          <p className="reel-count">
            <b>{String(active + 1).padStart(2, "0")}</b>
            <span>/ {String(n).padStart(2, "0")}</span>
            <em>Newest first{newCount > 0 ? ` · ${newCount} new` : ""}</em>
          </p>
          <div className="reel-ctrl">
            <button type="button" className={`reel-sound${sound ? " is-on" : ""}`} onClick={() => setSound((s) => !s)} aria-pressed={sound}>
              <Icon name={sound ? "sound" : "muted"} size={16} />
              <span>{sound ? "Sound on" : "Sound off"}</span>
            </button>
            <button type="button" className="reel-arrow" onClick={() => go(active - 1)} aria-label="Previous clip">
              <Icon name="left" size={18} />
            </button>
            <button type="button" className="reel-arrow" onClick={() => go(active + 1)} aria-label="Next clip">
              <Icon name="right" size={18} />
            </button>
          </div>
        </div>

        <div
          className="reel-track"
          ref={track}
          tabIndex={0}
          aria-label="Gallery. Use the left and right arrow keys to move."
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); }
            if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); }
          }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          {photos.map((p, i) => (
            <button
              key={p.src}
              type="button"
              className={`reel-card${i === active ? " is-active" : ""}`}
              onClick={() => onCard(i)}
              aria-label={i === active ? `Open ${kind(p)} ${i + 1} full screen${p.caption ? `: ${p.caption}` : ""}` : `Go to ${kind(p)} ${i + 1}`}
              aria-current={i === active ? "true" : undefined}
              draggable={false}
            >
              <span className="reel-face">
              <span className="reel-bg" style={{ backgroundImage: `url(${p.poster ?? p.src})` }} aria-hidden="true" />
              {p.video ? (
                <video src={p.src} poster={p.poster} muted loop playsInline preload="none" draggable={false} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.src} alt={p.caption ?? ""} loading="lazy" draggable={false} />
              )}
              <span className="reel-shade" aria-hidden="true" />
              <span className="reel-idx">{String(i + 1).padStart(2, "0")}</span>
              {isNew(p) && <span className="reel-new">New</span>}
              <span className="reel-foot">
                {p.caption && <span className="reel-cap">{p.caption}</span>}
                <span className="reel-open">
                  <Icon name="expand" size={14} /> {p.video ? "Watch full screen" : "View full size"}
                </span>
              </span>
              {p.video && <span className="reel-bar" aria-hidden="true"><i /></span>}
              </span>
            </button>
          ))}
        </div>

        <div className="reel-strip" ref={strip}>
          {photos.map((p, i) => (
            <button
              key={p.src}
              type="button"
              className={i === active ? "is-active" : undefined}
              onClick={() => go(i)}
              aria-label={`Go to ${kind(p)} ${i + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.poster ?? p.src} alt="" loading="lazy" />
              {isNew(p) && <i aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>

      {current && open !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={current.caption ?? `${kind(current)} ${open + 1}`} onClick={close}>
          <button className="lb-btn lb-close" onClick={close} aria-label="Close">
            <Icon name="close" />
          </button>
          {n > 1 && (
            <button className="lb-btn lb-prev" onClick={(e) => { e.stopPropagation(); step(-1); }} aria-label="Previous">
              <Icon name="left" />
            </button>
          )}
          <figure className="lb-figure" onClick={(e) => e.stopPropagation()} key={open}>
            {current.video ? (
              <video
                src={current.src}
                poster={current.poster}
                controls
                playsInline
                loop
                ref={(v) => {
                  if (!v || v.dataset.started) return;
                  v.dataset.started = "1";
                  // try with sound; if the browser blocks that, play muted (the speaker icon unmutes)
                  v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
                }}
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current.src} alt={current.caption ?? ""} />
            )}
            <figcaption>
              {current.caption ?? ""}
              <span>
                {open + 1} / {n}
              </span>
            </figcaption>
          </figure>
          {n > 1 && (
            <button className="lb-btn lb-next" onClick={(e) => { e.stopPropagation(); step(1); }} aria-label="Next">
              <Icon name="right" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
