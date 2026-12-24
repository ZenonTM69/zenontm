// Takes a picture of what's on screen right now, by redrawing the page by hand on a canvas:
// backgrounds, pictures, icons and words, each where it really is. Browsers have no built-in way.
// It doesn't have to be perfect: it's about to be crumpled up or smashed.

const STRETCH: [number, string][] = [[62.5, "extra-condensed"], [75, "condensed"], [87.5, "semi-condensed"], [100, "normal"], [112.5, "semi-expanded"], [125, "expanded"]];
const clear = (c: string) => !c || c === "transparent" || /,\s*0\)$|\/\s*0\)$/.test(c);
const inside = (r: DOMRect) => r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && r.width > 0 && r.height > 0;
const within = (ms: number, p: Promise<unknown>) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

/** wide: leave out the scrollbar if the picture has to line up with the page. patience: how long to wait for images */
export async function pagePicture(wide = innerWidth, patience = 900): Promise<HTMLCanvasElement> {
  const W = wide, H = innerHeight, q = Math.min(2, devicePixelRatio || 1, 2600 / Math.max(W, H));
  const secret = document.documentElement.classList.contains("secret");
  const ready = new Map<Element, HTMLImageElement>();

  // pictures and icons have to be fetched first (a fresh copy we're allowed to read back)
  const jobs: Promise<unknown>[] = [];
  document.querySelectorAll<HTMLElement>("img, svg").forEach((el) => {
    if (!inside(el.getBoundingClientRect()) || el.closest(".bin-over, .smash-ui")) return;
    const pic = new Image();
    if (el instanceof HTMLImageElement) {
      if (!el.currentSrc) return;
      pic.crossOrigin = "anonymous";
      pic.src = el.currentSrc;
    } else {
      const copy = el.cloneNode(true) as HTMLElement, from = el.querySelectorAll("*"), to = copy.querySelectorAll<SVGElement>("*");
      const own = getComputedStyle(el);
      copy.style.cssText = `fill:${own.fill};stroke:${own.stroke};color:${own.color}`;
      from.forEach((n, i) => { const s = getComputedStyle(n); to[i].style.fill = s.fill; to[i].style.stroke = s.stroke; });
      copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      copy.setAttribute("width", String(el.clientWidth * 2 || 48));
      copy.setAttribute("height", String(el.clientHeight * 2 || 48));
      pic.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    }
    jobs.push(pic.decode().then(() => ready.set(el, pic)).catch(() => {}));
  });
  await within(patience, Promise.all(jobs));

  const cv = document.createElement("canvas");
  cv.width = Math.round(W * q);
  cv.height = Math.round(H * q);
  const c = cv.getContext("2d")!;
  c.scale(q, q);
  c.fillStyle = getComputedStyle(document.body).backgroundColor;
  c.fillRect(0, 0, W, H);
  window.dispatchEvent(new Event("zt-snapshot")); // moving canvases draw themselves again, so they can be copied

  const words = (node: Text, s: CSSStyleDeclaration, m: DOMMatrix, alpha: number) => {
    const text = node.data, size = parseFloat(s.fontSize), range = document.createRange();
    const wide = parseFloat(s.fontStretch) || 100;
    const near = STRETCH.reduce((a, b) => (Math.abs(b[0] - wide) < Math.abs(a[0] - wide) ? b : a))[1];
    const turned = Math.abs(m.b) > 0.002, grow = Math.hypot(m.a, m.b) || 1;
    if (clear(s.color)) return;
    c.font = `${s.fontStyle} ${s.fontWeight} ${near} ${size}px ${s.fontFamily}`;
    c.fillStyle = s.color;
    c.globalAlpha = alpha;
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    for (const w of text.matchAll(/\S+/g)) {
      range.setStart(node, w.index!);
      range.setEnd(node, w.index! + w[0].length);
      const r = range.getBoundingClientRect();
      if (!inside(r)) continue;
      const word = s.textTransform === "uppercase" ? w[0].toUpperCase() : w[0], t = c.measureText(word);
      c.save();
      c.translate(r.left + r.width / 2, r.top + r.height / 2);
      c.transform(m.a, m.b, m.c, m.d, 0, 0);
      if (!turned && t.width) c.scale(r.width / grow / t.width, 1);
      c.fillText(word, 0, ((t.fontBoundingBoxAscent || size * 0.9) - (t.fontBoundingBoxDescent || size * 0.2)) / 2);
      c.restore();
    }
  };

  const walk = (el: Element, up: DOMMatrix, alpha: number) => {
    if (el.matches(".bin-over, .smash-ui, .smart-cursor, .sr-only, script, style, noscript, .stk-sheet, .burst-layer")) return;
    const s = getComputedStyle(el);
    if (s.display === "none") return;
    alpha *= parseFloat(s.opacity);
    if (alpha < 0.02) return;
    const r = el.getBoundingClientRect(), box = el as HTMLElement, clips = s.overflowX !== "visible" || s.overflowY !== "visible";
    if (s.display !== "contents" && !inside(r) && (clips || (r.width && r.height && el.tagName === "SECTION"))) return;
    let m = up;
    if (s.transform !== "none" || s.rotate !== "none" || s.scale !== "none") {
      m = DOMMatrix.fromMatrix(up);
      if (s.rotate !== "none") m.rotateSelf(parseFloat(s.rotate) || 0);
      if (s.scale !== "none") { const [a, b] = s.scale.split(" ").map(Number); m.scaleSelf(a, b ?? a); }
      if (s.transform !== "none") { const t = new DOMMatrix(s.transform); t.e = t.f = 0; m.multiplySelf(t); }
      m.e = m.f = 0;
    }
    const svg = el instanceof SVGElement;
    const w = svg ? el.clientWidth || r.width : box.offsetWidth, h = svg ? el.clientHeight || r.height : box.offsetHeight;
    const shown = s.visibility !== "hidden";
    c.save();
    c.globalAlpha = alpha;
    // from here on, 0,0 is the middle of this element, turned the way it's turned
    const place = () => { c.translate(r.left + r.width / 2, r.top + r.height / 2); c.transform(m.a, m.b, m.c, m.d, 0, 0); };
    if (shown && inside(r) && w && h) {
      c.save();
      place();
      const round = s.borderTopLeftRadius.endsWith("%") ? Math.min(w, h) / 2 : Math.min(parseFloat(s.borderTopLeftRadius) || 0, w / 2, h / 2);
      const shape = () => { c.beginPath(); if (round) c.arc(0, 0, Math.min(w, h) / 2, 0, 7); else c.rect(-w / 2, -h / 2, w, h); };
      if (el.classList.contains("rays")) {
        const probe = document.createElement("i");
        probe.style.color = "var(--field-2)";
        el.appendChild(probe);
        c.fillStyle = getComputedStyle(probe).color;
        probe.remove();
        const far = Math.hypot(w, h);
        for (let k = 0; k < 24; k++) {
          const a = ((k * 15 - 90) * Math.PI) / 180;
          c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * far, Math.sin(a) * far); c.lineTo(Math.cos(a + 0.1309) * far, Math.sin(a + 0.1309) * far); c.fill();
        }
      } else if (!clear(s.backgroundColor)) { c.fillStyle = s.backgroundColor; shape(); c.fill(); }
      else if (el.matches(".vinyl, .sotd-disc")) { c.fillStyle = "#141414"; shape(); c.fill(); }
      const solid = s.backgroundImage.startsWith("linear-gradient") && s.backgroundImage.match(/rgb\([^)]*\)/g);
      if (solid) { c.fillStyle = solid[solid.length >> 1]; shape(); c.fill(); }
      const edge = parseFloat(s.borderTopWidth) || 0;
      if (edge && s.borderTopStyle !== "none" && !clear(s.borderTopColor)) {
        c.strokeStyle = s.borderTopColor; c.lineWidth = edge;
        if (parseFloat(s.borderLeftWidth)) c.strokeRect(-w / 2 + edge / 2, -h / 2 + edge / 2, w - edge, h - edge);
        else { c.fillStyle = s.borderTopColor; c.fillRect(-w / 2, -h / 2, w, edge); }
      }
      const pic: CanvasImageSource | undefined = ready.get(el) ?? (el instanceof HTMLCanvasElement ? (el.width > 1 ? el : undefined) : el instanceof HTMLVideoElement && el.readyState > 1 ? el : undefined);
      if (pic) {
        const pw = pic instanceof HTMLImageElement ? pic.naturalWidth || w : pic instanceof HTMLVideoElement ? pic.videoWidth : w;
        const ph = pic instanceof HTMLImageElement ? pic.naturalHeight || h : pic instanceof HTMLVideoElement ? pic.videoHeight : h;
        const fit = s.objectFit === "cover" ? Math.max(w / pw, h / ph) : s.objectFit === "contain" ? Math.min(w / pw, h / ph) : 0;
        if (secret && (el.classList.contains("ht-gl") || (pic instanceof HTMLImageElement && !svg))) c.filter = "invert(1)";
        shape(); c.clip();
        try { if (fit) c.drawImage(pic, (-pw * fit) / 2, (-ph * fit) / 2, pw * fit, ph * fit); else c.drawImage(pic, -w / 2, -h / 2, w, h); } catch { /* leave it out */ }
      }
      c.restore();
    }
    if (!svg) {
      if (clips && w && h && inside(r)) { place(); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); c.setTransform(q, 0, 0, q, 0, 0); }
      const kids: [number, ChildNode][] = [];
      el.childNodes.forEach((n) => {
        if (n.nodeType === 3) { if (shown && n.textContent!.trim()) kids.push([0, n]); }
        else if (n.nodeType === 1) { const k = getComputedStyle(n as Element); kids.push([parseInt(k.zIndex) || (k.position === "static" ? 0 : 0.5), n as ChildNode]); }
      });
      kids.sort((a, b) => a[0] - b[0]);
      for (const [, n] of kids) if (n.nodeType === 3) words(n as Text, s, m, alpha); else walk(n as Element, m, alpha);
    }
    c.restore();
  };
  walk(document.body, new DOMMatrix(), 1);
  return cv;
}
