"use client";
import { useEffect, useRef, useState } from "react";
import { navLinks } from "@/lib/site";
import Icon from "./Icons";
import Logo from "./Logo";

// One solid bar across the top. A block of colour sits behind the section you're in and slides
// to whatever you point at; the line along the bottom edge is how far down the page you are.
// On phones the links are a full screen of big words.
// Sections without a link of their own light up the one they belong to ("" = none).
const PART_OF: Record<string, string> = { stats: "#music", "song-of-the-day": "#music", taste: "#top", drink: "" };

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("#home");
  const [over, setOver] = useState<string | null>(null);
  const bar = useRef<HTMLDivElement>(null), links = useRef<HTMLElement>(null), block = useRef<HTMLSpanElement>(null);
  const lit = over ?? active;

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // Highlight the link for the section currently on screen.
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(PART_OF[e.target.id] ?? `#${e.target.id}`)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    document.querySelectorAll("main > section[id]").forEach((el) => io.observe(el));

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    // turned the phone sideways with the menu open: there is no full-screen menu at that size
    const wide = window.matchMedia("(min-width: 761px)");
    const onWide = () => wide.matches && setOpen(false);
    wide.addEventListener("change", onWide);
    return () => {
      wide.removeEventListener("change", onWide);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKey);
      io.disconnect();
    };
  }, []);

  // slide the block behind the lit link
  useEffect(() => {
    const place = () => {
      const a = lit ? links.current?.querySelector<HTMLElement>(`a[href="${lit}"]`) : null, b = block.current;
      if (!b) return;
      b.style.opacity = a ? "1" : "0";
      if (!a) return;
      b.style.width = `${a.offsetWidth}px`;
      b.style.transform = `translateX(${a.offsetLeft}px)`;
    };
    place();
    void document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [lit]);

  // phones: the colour, draw and sound buttons show together with the menu, and the page stays put
  useEffect(() => {
    document.documentElement.toggleAttribute("data-menu", open);
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <header className="nav">
      <div className="nav-inner">
        <a href="#home" className="logo" onClick={() => setOpen(false)} aria-label="ZenonTM home">
          <Logo size={44} className="logo-mark" />
        </a>
        <nav className={`nav-links${open ? " open" : ""}`} aria-label="Main" ref={links} onPointerLeave={() => setOver(null)}>
          <span className="nav-block" ref={block} aria-hidden="true" />
          {navLinks.map((l, i) => (
            <a
              key={l.href}
              href={l.href}
              className={lit === l.href ? "is-lit" : undefined}
              style={{ ["--i" as string]: i }}
              aria-current={active === l.href ? "true" : undefined}
              onPointerEnter={(e) => e.pointerType === "mouse" && setOver(l.href)}
              onClick={() => { setOpen(false); setOver(null); }}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <button className="nav-toggle" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
      <div className="scroll-progress" ref={bar} />
    </header>
  );
}
