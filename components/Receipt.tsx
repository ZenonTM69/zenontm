"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPaper, tint, type Paper } from "@/lib/paper";
import { LINE, paintReceipt, receiptHeight, receiptPicture, receiptRows, type ReceiptData } from "@/lib/receipt";
import { buzz, crinkle, snap, tearing } from "@/lib/sfx";

// My listening as a till receipt. It prints itself when you scroll to it, you can rip it off
// (it prints another), and "Save the receipt" gives you a picture of it to share.
// The paper is the same simulated paper as the missing poster (lib/paper.ts).
export default function Receipt({ stats }: { stats: Omit<ReceiptData, "songs" | "songsToday" | "at"> }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const [songs, setSongs] = useState<{ list: ReceiptData["songs"]; today: boolean } | null>(null);
  // what it said when it was printed: it doesn't change under your hands
  const first = useRef(stats);

  useEffect(() => {
    let alive = true;
    fetch("/api/song-of-the-day")
      .then((r) => r.json())
      .then((d) => alive && setSongs(d.state === "ok" ? { list: [d.song, ...d.runnersUp], today: d.isToday } : { list: [], today: true }))
      .catch(() => alive && setSongs({ list: [], today: true }));
    return () => { alive = false; };
  }, []);

  const rows = useMemo(
    () => (songs ? receiptRows({ songs: songs.list, songsToday: songs.today, today: first.current.today, allTime: first.current.allTime, at: new Date() }) : null),
    [songs]
  );
  const tall = rows ? receiptHeight(rows) : 600;

  useEffect(() => {
    const el = host.current, cv = canvas.current;
    if (!el || !cv || !rows) return;
    const plain = () => { // no moving paper: just show the receipt
      const f = flat.current;
      if (!f) return;
      const q = 2;
      f.width = el.clientWidth * q;
      f.height = tall * q;
      const c = f.getContext("2d")!;
      c.scale(q, q);
      paintReceipt(c, el.clientWidth, rows);
      el.classList.add("is-flat");
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return plain();
    let ready = false, held = false, moved = false, x0 = 0, y0 = 0, px = 0, py = 0;
    const p: Paper | null = createPaper(cv, el, [{ handle: "", label: "", icon: null, brand: "#fff", brandInk: "#161512" }], {
      tearing,
      torn: () => { snap(); ready = false; },
      back: () => { ready = true; },
    }, { paint: (c, w) => paintReceipt(c, w, rows), feed: { line: LINE, every: 0.075, tick: buzz } });
    if (!p) return plain();
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setTimeout(p.feed, 350);
    }, { threshold: 0.25 });
    io.observe(el);

    const move = (e: PointerEvent) => {
      if (held) {
        if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) > 5) moved = true;
        if (moved) p.move(e.clientX, e.clientY);
      } else if (e.pointerType === "mouse" && el.contains(e.target as Node)) {
        if (px) p.brush(e.clientX, e.clientY, e.clientX - px, e.clientY - py);
        px = e.clientX; py = e.clientY;
      } else px = 0;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !ready) return;
      e.preventDefault();
      moved = false;
      x0 = e.clientX; y0 = e.clientY;
      if (p.grab(0, x0, y0)) { held = true; crinkle(); document.documentElement.classList.add("is-ripping"); }
    };
    const up = () => {
      if (!held) return;
      held = false;
      px = 0;
      document.documentElement.classList.remove("is-ripping");
      p.drop();
    };
    const click = (e: MouseEvent) => {
      if (moved) { moved = false; return; }
      if (ready) p.pull(0, e.clientX, e.clientY);
    };
    const snapshot = () => p.redraw();
    el.addEventListener("pointerdown", down);
    el.addEventListener("click", click);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("zt-snapshot", snapshot);
    return () => {
      io.disconnect();
      document.documentElement.classList.remove("is-ripping");
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("click", click);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("zt-snapshot", snapshot);
      p.destroy();
    };
  }, [rows, tall]);

  const save = async () => {
    if (!rows) return;
    const ground = getComputedStyle(host.current!.closest("section")!).backgroundColor;
    const blob = await receiptPicture(rows, ground, tint(host.current!));
    if (!blob) return;
    const file = new File([blob], "zenontm-receipt.png", { type: "image/png" });
    // phones get the share sheet, computers get a download
    if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return (
    <div className="receipt">
      <div className="printer" aria-hidden="true"><i /></div>
      <div className="receipt-host" ref={host} style={{ height: tall }}>
        <canvas className="receipt-flat" ref={flat} aria-hidden="true" />
        <canvas className="receipt-paper" ref={canvas} aria-hidden="true" />
        {rows && (
          <ul className="sr-only">
            {rows.map((r, i) => (r.kind === "row" || r.kind === "total" ? <li key={i}>{r.left}: {r.right}</li> : r.kind === "mid" ? <li key={i}>{r.text}</li> : null))}
          </ul>
        )}
      </div>
      <button className="btn receipt-save" onClick={save} disabled={!rows}>Save the receipt</button>
    </div>
  );
}
