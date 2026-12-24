// Bins the whole website. The page is screwed up into a ball, you throw it at a bin, and a fresh
// page unrolls. binSite() resolves to true when it went in (or false if they changed their mind).
import { pagePicture } from "./pagepic";
import { createSheet } from "./sheet";
import { clang, crinkle, scrunch, swoosh, thud } from "./sfx";

type V2 = { x: number; y: number };
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

const MISSES = ["Missed.", "It's a big bin.", "Try using your other hand.", "The bin is over there.", "You got the floor."];
const INS = ["Get in.", "Straight in the bin.", "Good riddance.", "Best thing to happen to it."];

let busy = false;

export async function binSite(onBinned: () => void): Promise<boolean> {
  if (busy) return false;
  busy = true;
  const W = innerWidth, H = innerHeight;
  let shot: HTMLCanvasElement;
  try { shot = await pagePicture(); } catch { busy = false; return false; }

  const over = document.createElement("div");
  over.className = "bin-over";
  over.setAttribute("role", "dialog");
  over.setAttribute("aria-label", "This website is being thrown in the bin");
  over.innerHTML = `<div class="bin-floor"></div><p class="bin-say" role="status"></p><canvas></canvas><svg class="bin-wire" aria-hidden="true"></svg><div class="bin-ball" role="button" tabindex="0" aria-label="The website, screwed up into a ball. Drag to throw it, or press Enter"></div><button class="btn bin-skip">Put it back</button>`;
  const cv = over.querySelector("canvas")!, wire = over.querySelector("svg")!, say = over.querySelector("p")!, grip = over.querySelector<HTMLElement>(".bin-ball")!, skip = over.querySelector("button")!;
  const R = Math.round(Math.max(46, Math.min(96, Math.min(W, H) * 0.115)));
  const sheet = createSheet(cv, shot, W, H, W, H, R);
  if (!sheet) { busy = false; onBinned(); return true; }
  const { shape, roll } = sheet;

  // ---- the ball, the bin and the floor ----
  const floor = H - Math.max(70, H * 0.13);
  const b = { x: W / 2, y: H / 2, vx: 0, vy: 0, spin: 0 };
  let amount = 0, squash = 1;
  const top = R * 1.72, low = R * 1.34, tall = R * 3.3;
  let away = W; // the bin slides in once the page is a ball
  let binX = W > 700 ? W * 0.76 : W - top - 14, binLean = 0, binV = 0;
  const wires = () => {
    const lines: string[] = [], at = (k: number, h: number) => { const w = low + (top - low) * h; return [k * w, -h * tall]; };
    for (let i = 0; i <= 12; i++) { const k = Math.cos((i / 12) * Math.PI), [x1, y1] = at(k, 0), [x2, y2] = at(k, 1); lines.push(`M${x1} ${y1 + Math.sin((i / 12) * Math.PI) * 9}L${x2} ${y2 + Math.sin((i / 12) * Math.PI) * 13}`); }
    for (const h of [0.18, 0.36, 0.54, 0.72, 0.88]) { const w = low + (top - low) * h; lines.push(`M${-w} ${-h * tall}Q0 ${-h * tall + 24} ${w} ${-h * tall}`); }
    wire.setAttribute("viewBox", `0 0 ${W} ${H}`);
    wire.innerHTML = `<g><ellipse cx="0" cy="4" rx="${low * 1.15}" ry="12" opacity=".2" stroke="none" fill="currentColor"/><path d="${lines.join("")}" stroke-width="2.5"/><ellipse cx="0" cy="${-tall}" rx="${top}" ry="13" stroke-width="7"/><ellipse cx="0" cy="0" rx="${low}" ry="9" stroke-width="5"/></g>`;
  };
  wires();
  const stand = () => wire.firstElementChild!.setAttribute("transform", `translate(${binX + away} ${floor + 16}) rotate(${binLean})`);

  let mode: "crumple" | "free" | "held" | "in" | "out" = "crumple", misses = 0, thrown = false, rest = 0, inAt = 0, raf = 0, last = 0, t0 = 0, squeezed = 0, lastHit = 0, moving = false;
  let hand: V2 = { x: 0, y: 0 }, trail: (V2 & { t: number })[] = [];
  const talk = (t: string) => { say.textContent = t; say.style.animation = "none"; void say.offsetWidth; say.style.animation = ""; };

  /** bounce off the line from a to b */
  const hit = (a: V2, c: V2, thick: number) => {
    const dx = c.x - a.x, dy = c.y - a.y, k = Math.max(0, Math.min(1, ((b.x - a.x) * dx + (b.y - a.y) * dy) / (dx * dx + dy * dy)));
    const nx = b.x - (a.x + dx * k), ny = b.y - (a.y + dy * k), d = Math.hypot(nx, ny) || 1, gap = d - R * 0.94 - thick;
    if (gap >= 0) return;
    b.x -= (nx / d) * gap;
    b.y -= (ny / d) * gap;
    const v = (b.vx * nx + b.vy * ny) / d;
    if (v >= 0) return;
    b.vx -= (1.42 * v * nx) / d;
    b.vy -= (1.42 * v * ny) / d;
    binV += b.vx > 0 ? -v * 0.02 : v * 0.02;
    if (v < -90 && performance.now() - lastHit > 90) { lastHit = performance.now(); clang(-v / 1400); }
  };
  const fly = (dt: number) => {
    const G = 2700;
    b.vy += G * dt;
    b.vx *= 1 - 0.12 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * 0.5; thud(0.3); }
    if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) * 0.5; thud(0.3); }
    const base = floor + 16, l1 = { x: binX - top, y: base - tall }, l2 = { x: binX - low, y: base }, r1 = { x: binX + top, y: base - tall }, r2 = { x: binX + low, y: base };
    const within = Math.abs(b.x - binX) < top && b.y > base - tall;
    // after four misses the bin comes and gets it
    moving = misses >= 4 && thrown && !within && b.vy > -200;
    if (moving) binX += (Math.max(top + 6, Math.min(W - top - 6, b.x)) - binX) * Math.min(1, dt * 14);
    else { hit(l1, l2, 3); hit(r1, r2, 3); }
    const ground = floor + (within ? 4 : 8) - R * 0.92;
    if (b.y > ground) {
      if (b.vy > 160) thud(b.vy / 1900);
      b.y = ground;
      b.vy = b.vy > 160 ? -b.vy * 0.36 : 0;
      b.vx *= 1 - 5 * dt;
      if (Math.abs(b.vx) < 9) b.vx = 0;
    }
    b.spin = b.vx / R;
    return within;
  };

  return new Promise<boolean>((done) => {
    const finish = (binned: boolean) => {
      if (mode === "out") return;
      mode = "out";
      window.removeEventListener("keydown", keys, true);
      if (binned) {
        onBinned(); // the new page is ready underneath, under this one
        window.scrollTo({ top: 0, behavior: "instant" });
        over.classList.toggle("is-flipped");
      }
      skip.remove();
      const tube = document.createElement("div");
      tube.className = "bin-roll";
      document.body.appendChild(tube);
      crinkle();
      swoosh();
      const start = performance.now();
      const open = (now: number) => {
        const t = Math.min(1, (now - start) / 1050), k = t * t * (3 - 2 * t), y = k * (H + 80), thick = 74 - 52 * k;
        over.style.clipPath = `inset(${Math.min(H, y)}px 0 0 0)`;
        tube.style.transform = `translateY(${y - thick}px)`;
        tube.style.height = `${thick}px`;
        if (t < 1) return requestAnimationFrame(open);
        cancelAnimationFrame(raf);
        over.remove();
        tube.remove();
        held.forEach((n) => (n.inert = false));
        sheet.destroy();
        busy = false;
        done(binned);
      };
      requestAnimationFrame(open);
    };
    const keys = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") finish(false);
      else if ((e.key === "Enter" || e.key === " ") && e.target !== skip && mode === "free") { // no mouse: a decent throw
        e.preventDefault();
        launch(aim(0.72));
      } else if (/^(Arrow|Page|Home|End)| /.test(e.key) && e.target !== skip) e.preventDefault();
    };
    /** the throw that lands in the middle of the bin, t seconds from now */
    const aim = (t: number) => ({ x: (binX - b.x) / t, y: (floor + 16 - tall - b.y) / t - 1350 * t });
    const launch = (v: V2) => {
      mode = "free";
      thrown = true;
      rest = 0;
      b.vx = v.x;
      b.vy = v.y;
      swoosh();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.032, (now - (last || now)) / 1000);
      last = now;
      if (mode === "crumple") {
        // three squeezes, each one tighter, with a tiny spring back
        const t = (now - (t0 ||= now)) / 1000, at = [0.1, 0.62, 1.1], goal = [0.38, 0.72, 1];
        let s = 0;
        at.forEach((a, i) => { if (t > a) { const from = i ? goal[i - 1] : 0, k = Math.min(1, (t - a) / 0.36); s = from + (goal[i] - from) * ease(k) - Math.sin(k * 3.14) * 0.012; if (squeezed === i) { squeezed++; scrunch(); } } });
        amount = Math.max(0, s);
        shape(amount);
        roll(0.25 * dt * amount, -0.3 * dt * amount, 0.7 * dt * amount);
        if (t > 1.15) away = W * Math.pow(1 - Math.min(1, (t - 1.15) / 0.45), 3);
        if (t > 1.6) {
          away = 0; mode = "free"; b.vy = -260; b.vx = W > 700 ? -170 : -60; talk("Now bin it."); grip.focus({ preventScroll: true }); }
      } else if (mode === "held") {
        const k = 1 - Math.pow(0.00001, dt), ox = b.x, oy = b.y;
        b.x += (hand.x - b.x) * k;
        b.y += (Math.min(floor - R * 0.8, hand.y) - b.y) * k;
        roll((oy - b.y) / R / 2, (b.x - ox) / R / 2, (b.x - ox) / R / 3);
      } else {
        let within = false;
        for (let i = 0; i < 8; i++) within = fly(dt / 8) || within;
        roll(0, b.spin * dt * 0.35, b.spin * dt);
        const slow = Math.hypot(b.vx, b.vy) < 60;
        if (mode === "free" && within && b.y > floor + 16 - tall + R * 0.5) { mode = "in"; inAt = now; grip.blur(); }
        if (mode === "in") {
          squash += (0.92 - squash) * Math.min(1, dt * 6);
          if (inAt && now - inAt > 500) { inAt = 0; talk(moving || misses >= 4 ? "Fine. I'll do it myself." : misses ? pick(INS) : "First go. Show off."); setTimeout(() => finish(true), 1250); }
        } else if (mode === "free" && thrown && slow && b.y > floor - R * 1.4) {
          rest += dt;
          if (rest > 0.12) { thrown = false; misses++; talk(misses === 4 ? "Right. The bin will help you." : pick(MISSES.filter((m) => m !== say.textContent))); }
        } else rest = 0;
      }
      binV += -binLean * 90 * dt;
      binV *= Math.pow(0.02, dt);
      binLean = Math.max(-7, Math.min(7, binLean + binV * dt * 6));
      stand();
      grip.style.transform = `translate(${b.x - R * 1.35}px, ${b.y - R * 1.35}px)`;
      over.style.setProperty("--sx", `${b.x}px`);
      over.style.setProperty("--sh", String(amount < 0.9 ? 0 : Math.max(0.15, 1 - (floor - b.y) / H)));
      sheet.draw(b.x, b.y, squash, amount);
      raf = requestAnimationFrame(frame);
    };

    grip.style.width = grip.style.height = `${R * 2.7}px`;
    grip.addEventListener("pointerdown", (e) => {
      if (mode !== "free") return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      mode = "held";
      hand = { x: e.clientX, y: e.clientY };
      trail = [{ ...hand, t: performance.now() }];
      crinkle();
    });
    grip.addEventListener("pointermove", (e) => {
      if (mode !== "held") return;
      hand = { x: e.clientX, y: e.clientY };
      trail.push({ ...hand, t: performance.now() });
      if (trail.length > 24) trail.shift();
    });
    const let_go = () => {
      if (mode !== "held") return;
      const now = performance.now(), used = trail.filter((p) => now - p.t < 110), a = used[0], z = used[used.length - 1];
      const t = used.length > 1 ? Math.max(0.016, (z.t - a.t) / 1000) : 1, v = used.length > 1 ? { x: (z.x - a.x) / t, y: (z.y - a.y) / t } : { x: 0, y: 0 };
      const speed = Math.hypot(v.x, v.y), most = 2600;
      if (speed > most) { v.x *= most / speed; v.y *= most / speed; }
      if (speed < 120) { mode = "free"; b.vx = b.vy = 0; thrown = Math.abs(b.x - binX) < top; return; }
      // a throw that was nearly right gets a little help
      const rim = floor + 16 - tall, drop = v.y * v.y - 2 * 2700 * (b.y - rim);
      if (v.y < 0 && drop > 0) { const air = (-v.y + Math.sqrt(drop)) / 2700, need = (binX - b.x) / air; if (Math.abs(need - v.x) < Math.abs(need) * 0.4) v.x += (need - v.x) * 0.65; }
      launch(v);
    };
    grip.addEventListener("pointerup", let_go);
    grip.addEventListener("pointercancel", let_go);
    skip.addEventListener("click", () => finish(false));
    for (const ev of ["wheel", "touchmove"]) over.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    window.addEventListener("keydown", keys, true);

    const held = (Array.from(document.body.children) as HTMLElement[]).filter((n) => !n.inert);
    document.body.appendChild(over);
    held.forEach((n) => (n.inert = true));
    shape(0);
    raf = requestAnimationFrame(frame);
  });
}
