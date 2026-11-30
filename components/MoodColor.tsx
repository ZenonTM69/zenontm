"use client";
import { useEffect } from "react";

// Mood colour: while a song is playing, the site's accent colour (normally lime) slowly
// fades to the main colour of that song's album cover. When nothing plays, it fades back.
// If a visitor picked their own colour with the colour tool, their choice always wins.
// Draws nothing itself – it only sets the --mood colour that --acid follows (see globals.css).

const DEFAULT = "#c8ff2e";

function userPicked() {
  try {
    const s = localStorage.getItem("zt-accent");
    return !!s && s.toLowerCase() !== DEFAULT;
  } catch {
    return false;
  }
}

// The cover's most "colourful" colour, made bright enough that black text on it stays readable.
function coverColour(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const N = 40;
        const c = document.createElement("canvas");
        c.width = c.height = N;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, N, N);
        const d = g.getImageData(0, 0, N, N).data;
        const bins = new Array(24).fill(0).map(() => ({ w: 0, h: 0, s: 0 }));
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i] / 255, gr = d[i + 1] / 255, b = d[i + 2] / 255;
          const max = Math.max(r, gr, b), min = Math.min(r, gr, b), l = (max + min) / 2;
          const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
          if (s < 0.3 || l < 0.12 || l > 0.92) continue; // skip greys, near-black and near-white
          let h = 0;
          if (max === r) h = ((gr - b) / (max - min)) % 6;
          else if (max === gr) h = (b - r) / (max - min) + 2;
          else h = (r - gr) / (max - min) + 4;
          h = (h * 60 + 360) % 360;
          const bin = bins[Math.floor(h / 15)];
          const w = s * s; // vivid pixels count more
          bin.w += w; bin.h += h * w; bin.s += s * w;
        }
        const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
        if (best.w < 2) return resolve(null); // a black-and-white cover: keep lime
        const h = best.h / best.w;
        const s = Math.max(78, Math.min(100, (best.s / best.w) * 100));
        resolve(`hsl(${h.toFixed(0)} ${s.toFixed(0)}% 62%)`);
      } catch {
        resolve(null); // the image couldn't be read (blocked) – keep lime
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function MoodColor() {
  useEffect(() => {
    const root = document.documentElement;
    let current = "";
    const clear = () => { current = ""; root.style.removeProperty("--mood"); };
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ playing?: boolean; track?: { image?: string | null; thumb?: string | null } }>).detail;
      const url = d?.playing && d.track ? d.track.thumb || d.track.image : null;
      if (!url || userPicked()) return clear();
      if (url === current) return;
      current = url;
      coverColour(url).then((col) => {
        if (current !== url) return; // the song changed again meanwhile
        if (col) root.style.setProperty("--mood", col);
        else root.style.removeProperty("--mood");
      });
    };
    window.addEventListener("zt-nowplaying", on);
    window.addEventListener("zt-accent", clear); // visitor picked their own colour
    return () => {
      window.removeEventListener("zt-nowplaying", on);
      window.removeEventListener("zt-accent", clear);
    };
  }, []);
  return null;
}
