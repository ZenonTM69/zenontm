"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { clunk, slide, smash, swoosh, thud, whack } from "@/lib/sfx";
import type { Glass } from "@/lib/glass";

// IN CASE OF EMERGENCY, BREAK GLASS.
// Break the little red box and you get the hammer. Then hit anything on the page: it cracks where you
// hit it, and falls out in chunks if you keep going. The glass itself is in lib/glass.ts.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const LINES = ["Oi.", "Why.", "That was load-bearing.", "I made that.", "Stop it.", "It's not even paid off.", "Mum's going to kill me.", "Rude.", "That took me ages.", "Not the face.", "You'd better have insurance.", "What did I ever do to you?", "Seven years' bad luck.", "Bill Gates put you up to this.", "I can hear you."];
let lastTough = 0;
/** how many hits it takes, roughly: different every time, and never the same twice running */
const toughness = () => { let n = lastTough; while (n === lastTough) n = 3 + Math.floor((Math.random() + Math.random()) * 5.5); return (lastTough = n); };
const wide = () => document.documentElement.clientWidth;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An emergency hammer. The point that hits the glass is at 16, 30 */
function Hammer() {
  return (
    <svg viewBox="0 0 160 200" aria-hidden="true">
      <path d="M70 46h20v52l4 14v72q0 10-14 10t-14-10v-72l4-14z" fill="#d8171f" />
      <path d="M70 46h7v148q-11-1-11-10v-72l4-14z" fill="#f2474d" />
      <path d="M86 46h4v52l4 14v72q0 8-8 10z" fill="#98070e" />
      <path d="M68 122h24M68 134h24M68 146h24M68 158h24M68 170h24" stroke="#98070e" strokeWidth="5" />
      <path d="M16 30 44 16h72l28 14-28 14H44z" fill="#aeb6ba" />
      <path d="M16 30 44 16h72l28 14z" fill="#e9eef0" />
      <path d="M44 16v28M116 16v28" stroke="#6d767b" strokeWidth="3" />
      <path d="M62 10h36v42H62z" fill="#737d82" />
      <path d="M62 10h36v13H62z" fill="#c9d1d4" />
    </svg>
  );
}

// the little pane in the box, already cut up (it's 100 wide, 120 tall)
const PANE = ["0,0 46,0 52,44 30,52 0,30", "46,0 100,0 100,22 52,44", "100,22 100,64 68,60 52,44", "100,64 100,120 80,120 58,74 68,60", "80,120 34,120 44,78 58,74", "34,120 0,120 0,84 30,68 44,78", "0,84 0,30 30,52 30,68", "30,52 52,44 68,60 58,74 44,78 30,68"];

type Stage = "hung" | "aim" | "smash" | "done";

export default function BreakGlass({ drinkUrl }: { drinkUrl: string }) {
  const [stage, setStage] = useState<Stage>("hung");
  const [bill, setBill] = useState({ hits: 0, pieces: 0 });
  const [say, setSay] = useState("");
  const box = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const hammer = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fresh = useRef<HTMLButtonElement>(null);
  const run = useRef({ glass: null as Glass | null, shot: null as Promise<HTMLCanvasElement> | null, hits: 0, busy: false, walls: 0, held: [] as HTMLElement[], touch: false, live: 0, lines: [] as string[] });

  /** the page under the glass can't be used while it's smashed */
  const hold = (on: boolean) => {
    const r = run.current;
    if (on) {
      r.held = (Array.from(document.body.children) as HTMLElement[]).filter((n) => !n.inert && !n.classList.contains("smash-ui"));
      r.held.forEach((n) => (n.inert = true));
    } else { r.held.forEach((n) => (n.inert = false)); r.held = []; }
  };

  const takeHammer = () => {
    if (stage !== "hung") return;
    const r = run.current;
    r.hits = r.walls = 0;
    r.lines = [...LINES].sort(() => Math.random() - 0.5);
    r.live++;
    smash(0.45);
    setSay("");
    if (calm()) { setBill({ hits: 1, pieces: 1 }); setStage("done"); return; }
    setStage("aim");
  };

  const putBack = useCallback(() => {
    clunk();
    run.current.live++;
    run.current.shot = null;
    setStage("hung");
    requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
  }, []);

  // ---- holding the hammer: keep a picture of the page ready, so the first hit lands straight away ----
  useEffect(() => {
    if (stage !== "aim") return;
    const r = run.current;
    let timer = 0;
    import("@/lib/glass");
    const snap = () => { r.shot = import("@/lib/pagepic").then((m) => m.pagePicture(wide(), 1800)); r.shot.catch(() => {}); };
    const later = () => { r.shot = null; clearTimeout(timer); timer = window.setTimeout(snap, 170); };
    timer = window.setTimeout(snap, 750); // once the box has finished breaking
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    layer.current?.focus({ preventScroll: true });
    return () => { clearTimeout(timer); window.removeEventListener("scroll", later); window.removeEventListener("resize", later); };
  }, [stage]);

  // ---- smashed: nothing scrolls, and turning the phone round puts the site back ----
  useEffect(() => {
    if (stage !== "smash" && stage !== "done") return;
    hold(true);
    const el = over.current, width = innerWidth, stop = (e: Event) => e.preventDefault();
    const turned = () => { if (innerWidth !== width) finish(true); };
    const targets = [el, layer.current];
    targets.forEach((n) => ["wheel", "touchmove"].forEach((ev) => n?.addEventListener(ev, stop, { passive: false })));
    window.addEventListener("resize", turned);
    return () => { window.removeEventListener("resize", turned); targets.forEach((n) => ["wheel", "touchmove"].forEach((ev) => n?.removeEventListener(ev, stop))); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage === "smash" || stage === "done"]);
  useEffect(() => { if (stage === "done") fresh.current?.focus({ preventScroll: true }); }, [stage]);
  useEffect(() => () => { run.current.live++; run.current.glass?.destroy(); hold(false); }, []);

  const finish = useCallback(async (fast = false) => {
    const r = run.current, el = over.current;
    if (r.busy && !fast) return;
    r.busy = true;
    r.live++;
    if (el && !fast && !calm()) {
      // a new sheet slides down in front, and a reflection runs across it
      slide();
      const edge = document.createElement("div");
      edge.className = "smash-ui smash-edge";
      document.body.appendChild(edge);
      const H = innerHeight, start = performance.now();
      await new Promise<void>((ok) => {
        const go = (now: number) => {
          const t = Math.min(1, (now - start) / 900), k = 1 - Math.pow(1 - t, 3), y = k * (H + 14);
          el.style.clipPath = `inset(${Math.min(H, y)}px 0 0 0)`;
          edge.style.transform = `translateY(${y - 14}px)`;
          if (t < 1) requestAnimationFrame(go); else ok();
        };
        requestAnimationFrame(go);
      });
      edge.remove();
      thud(0.5);
      const shine = document.createElement("div");
      shine.className = "smash-ui smash-shine";
      document.body.appendChild(shine);
      setTimeout(() => shine.remove(), 900);
    }
    hold(false);
    r.glass?.destroy();
    r.glass = null;
    r.shot = null;
    r.busy = false;
    setStage("hung");
    requestAnimationFrame(() => box.current?.focus({ preventScroll: true }));
  }, []);

  // ---- swinging it ----
  const place = (x: number, y: number) => { const h = hammer.current; if (h) { h.style.left = `${x}px`; h.style.top = `${y}px`; } };
  const strike = async (x: number, y: number) => {
    const r = run.current, h = hammer.current, live = r.live;
    if (r.busy || (stage !== "aim" && stage !== "smash")) return;
    r.busy = true;
    try {
      place(x, y);
      if (h) { h.classList.add("is-seen", "is-down"); }
      swoosh();
      if (!r.glass) {
        const W = wide(), H = innerHeight;
        r.shot ??= import("@/lib/pagepic").then((m) => m.pagePicture(wide(), 1800));
        const [m, shot] = await Promise.all([import("@/lib/glass"), r.shot, wait(80)]);
        if (live !== r.live || !canvas.current) return;
        r.glass = m.createGlass(canvas.current, shot, W, H, toughness(), (pieces) => {
          if (r.live !== live) return;
          setBill({ hits: r.hits, pieces });
          setStage("done");
        });
        over.current?.style.setProperty("--line", `${m.room(W, H).line}px`);
        if (!r.glass) { setBill({ hits: 1, pieces: 1 }); smash(1); setStage("done"); return; } // no 3D here: straight to the bill
        setStage("smash");
      } else await wait(80);
      if (live !== r.live || !r.glass) return;
      const got = r.glass.hit(x, y);
      if (got) {
        r.hits++;
        smash(Math.min(1, 0.45 + r.hits * 0.1));
        setSay(got === "down" ? "Right, get back." : r.lines[(r.hits - 1) % r.lines.length]);
      } else {
        whack();
        r.walls++;
        setSay(r.walls === 1 ? "That's the wall." : r.walls === 2 ? "Still the wall." : "Leave the wall alone.");
      }
      navigator.vibrate?.(28);
      over.current?.animate([{ translate: "0 0" }, { translate: `${rnd(-9, 9)}px 7px` }, { translate: `${rnd(-5, 5)}px -4px` }, { translate: "0 0" }], { duration: 190 });
    } catch {
      if (live === r.live) putBack(); // the picture didn't work: nothing gets broken
    } finally {
      r.busy = false;
      h?.classList.remove("is-down");
      if (r.touch) setTimeout(() => !r.busy && h?.classList.remove("is-seen"), 260);
    }
  };

  // keys: Enter or space hits somewhere, Escape puts it all back
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); if (stage === "aim") putBack(); else finish(); return; }
    if ((e.key === "Enter" || e.key === " ") && e.target === layer.current && !e.repeat) { e.preventDefault(); strike(innerWidth * rnd(0.2, 0.8), innerHeight * rnd(0.2, 0.75)); }
  };

  const open = stage !== "hung";
  return (
    <>
      <button ref={box} className={`em-box${open ? " is-open" : ""}`} onClick={takeHammer} aria-label="In case of emergency, break glass. Takes the hammer out of the box" aria-disabled={open}>
        <span className="em-top">In case of emergency</span>
        <span className="em-in">
          <span className="em-hammer"><Hammer /></span>
          <svg className="em-pane" viewBox="0 0 100 120" preserveAspectRatio="none" aria-hidden="true">
            {PANE.map((p, i) => (
              <polygon key={i} points={p} fill="#bfe9e2" fillOpacity={0.17} style={{ "--dx": `${((i * 37) % 60) - 30}px`, "--r": `${((i * 71) % 160) - 80}deg`, "--d": `${(i % 4) * 25}ms` } as React.CSSProperties} />
            ))}
            <path className="em-gloss" fill="#fff" fillOpacity={0.2} d="M12 120 62 0h16L28 120zM36 120 86 0h5L41 120z" />
          </svg>
        </span>
        <span className="em-bottom">Break glass</span>
      </button>

      {open && createPortal(
        <div className={`smash-ui is-${stage}`} onKeyDown={keys}>
          <div className="smash-over" ref={over} role={stage === "aim" ? undefined : "dialog"} aria-label="You smashed the website" hidden={stage === "aim"}>
            <div className="smash-floor" />
            <div className="smash-note" {...(stage === "done" ? {} : ({ inert: "" } as object))}>
              <h2>You&apos;re paying for that</h2>
              <dl>
                <div><dt>Website, 1, smashed</dt><dd>1 pint</dd></div>
                <div><dt>{bill.hits === 1 ? "Hit" : "Hits"} with a hammer</dt><dd>{bill.hits || "?"}</dd></div>
                <div><dt>{bill.pieces === 1 ? "Bit" : "Bits"} to sweep up</dt><dd>{bill.pieces || "?"}</dd></div>
              </dl>
              <div className="smash-go">
                <button ref={fresh} className="btn" onClick={() => finish()}>Put new glass in</button>
                <a href={drinkUrl} target="_blank" rel="noopener noreferrer">Buy me the pint</a>
              </div>
            </div>
            <canvas ref={canvas} aria-hidden="true" />
          </div>
          {stage !== "done" && (
            <>
              <div
                className="smash-aim" ref={layer} role="button" tabIndex={0} aria-label="Hit the website with the hammer"
                onPointerMove={(e) => { if (e.pointerType === "mouse") { run.current.touch = false; place(e.clientX, e.clientY); hammer.current?.classList.add("is-seen"); } }}
                onPointerLeave={() => hammer.current?.classList.remove("is-seen")}
                onPointerDown={(e) => { run.current.touch = e.pointerType !== "mouse"; if (e.pointerType === "mouse" && e.button === 0) strike(e.clientX, e.clientY); }}
                onClick={(e) => { e.stopPropagation(); if (run.current.touch && e.detail) strike(e.clientX, e.clientY); }}
              />
              <div className="smash-bar" role="status">
                <span>{stage === "aim" ? "Got the hammer. Hit anything." : say || "Keep going."}</span>
                <button onClick={() => (stage === "aim" ? putBack() : finish())}>{stage === "aim" ? "Put it back" : "Fix it"}</button>
              </div>
              <div className="smash-hammer" ref={hammer}><Hammer /></div>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
