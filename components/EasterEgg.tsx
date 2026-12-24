"use client";
import { useEffect, useRef, useState } from "react";
import { rewind } from "@/lib/sfx";

// SECRET MODE
// Type "zenon" on a keyboard (or tap the giant ZENONTM at the bottom 5 times on a phone):
// or press "Bin this site" in the footer. The page gets screwed up into a ball, you throw it in
// a bin, and a new one unrolls with inverted colours. Do it again to go back.
// (People who asked their device for less movement just get the new colours.)

const WORD = "zenon";

export default function EasterEgg() {
  const [on, setOn] = useState(false);
  const [toast, setToast] = useState(0);
  const typed = useRef("");
  const taps = useRef<number[]>([]);
  const onRef = useRef(false);

  useEffect(() => {
    const flip = () => {
      onRef.current = !onRef.current;
      document.documentElement.classList.toggle("secret", onRef.current);
      setOn(onRef.current);
      setToast(Date.now());
      window.dispatchEvent(new Event("zt-secret"));
    };
    const toggle = () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { flip(); rewind(); return; }
      // only fetched when somebody actually bins the site
      import("@/lib/binsite").then((m) => m.binSite(flip)).catch(flip);
    };
    const key = (e: KeyboardEvent) => {
      if (!e.key || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]")) return;
      typed.current = (typed.current + e.key.toLowerCase()).slice(-WORD.length);
      if (typed.current === WORD) {
        typed.current = "";
        toggle();
      }
    };
    const tap = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-secret-tap]")) return;
      const now = Date.now();
      taps.current = [...taps.current.filter((x) => now - x < 2000), now];
      if (taps.current.length >= 5) {
        taps.current = [];
        toggle();
      }
    };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", tap);
    window.addEventListener("zt-bin", toggle);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", tap);
      window.removeEventListener("zt-bin", toggle);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(0), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  return toast ? (
    <div className="secret-toast" role="status" key={toast}>
      {on ? "New website. Bin this one to get the old one back" : "Fished the old one out of the bin"}
    </div>
  ) : null;
}
