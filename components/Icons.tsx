// Small inline icons so no extra icon library is needed.
// Small shifts so each logo sits exactly in the middle of its round badge.
const nudge: Record<string, string> = { tiktok: "translate(-0.9 1.1)", discord: "translate(0.25 0.2)" };
const filled: Record<string, string> = {
  instagram:
    "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7zm5 3.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 0 1 12 7.5zm0 2A2.5 2.5 0 1 0 14.5 12 2.5 2.5 0 0 0 12 9.5zM17.5 6a1 1 0 1 1-1 1 1 1 0 0 1 1-1z",
  tiktok:
    "M16.5 2h-3v12.2a2.7 2.7 0 1 1-2.7-2.7c.3 0 .6 0 .9.1V8.5a5.7 5.7 0 1 0 4.8 5.6V8.3a7.3 7.3 0 0 0 4.2 1.3V6.6A4.3 4.3 0 0 1 16.5 2z",
  snapchat:
    "M12 3.6C15 3.6 17 5.8 17 8.7C17 9.3 17 9.9 17 10.5C17.5 10.8 18.2 10.7 18.7 10.5C19.4 10.3 19.9 11.2 19.2 11.7C18.7 12 18 12.1 17.7 12.5C18.3 14 19.6 15.2 21 15.6C21.5 15.8 21.5 16.4 21 16.7C20.4 17.1 19.5 17.3 18.9 17.4C18.8 17.9 18.7 18.4 18.4 18.6C17.9 18.9 17 18.6 16.1 18.8C14.9 19 14.3 20.4 12 20.4C9.7 20.4 9.1 19 7.9 18.8C7 18.6 6.1 18.9 5.6 18.6C5.3 18.4 5.2 17.9 5.1 17.4C4.5 17.3 3.6 17.1 3 16.7C2.5 16.4 2.5 15.8 3 15.6C4.4 15.2 5.7 14 6.3 12.5C6 12.1 5.3 12 4.8 11.7C4.1 11.2 4.6 10.3 5.3 10.5C5.8 10.7 6.5 10.8 7 10.5C7 9.9 7 9.3 7 8.7C7 5.8 9 3.6 12 3.6z",
  youtube:
    "M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z",
  discord:
    "M19.3 5.3A17 17 0 0 0 15 4l-.5 1a15.8 15.8 0 0 0-5 0L9 4a17 17 0 0 0-4.3 1.3C2 9.3 1.3 13.2 1.7 17c1.8 1.3 3.5 2.1 5.2 2.6l1.1-1.8c-.6-.2-1.2-.5-1.7-.9l.4-.3c3.3 1.5 6.8 1.5 10.1 0l.4.3c-.5.4-1.1.7-1.7.9l1.1 1.8c1.7-.5 3.4-1.3 5.2-2.6.5-4.4-.8-8.3-3.1-11.7zM8.7 14.7c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z",
  x: "M3.5 3h4.9l4.2 5.9L17.7 3h2.6l-6.5 7.4L21 21h-4.9l-4.6-6.4L5.9 21H3.3l7-8z M6.9 4.6l9.9 14.8h1.5L8.4 4.6z",
  spotify:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.6.6 0 0 1-.9.2c-2.4-1.5-5.4-1.8-9-1a.6.6 0 1 1-.3-1.2c3.9-.9 7.3-.5 10 1.1.3.2.4.6.2.9zm1.2-2.7a.8.8 0 0 1-1.1.3c-2.7-1.7-6.9-2.2-10.1-1.2a.8.8 0 0 1-.5-1.5c3.7-1.1 8.3-.6 11.4 1.3.4.2.5.7.3 1.1zm.1-2.8C14.7 9 9.4 8.8 6.3 9.7a1 1 0 0 1-.6-1.9c3.6-1 9.5-.9 13.2 1.3a1 1 0 0 1-1 1.8z",
  revolut: "M6 3h7.5a5.5 5.5 0 0 1 2.3 10.5L19.6 21h-3.8l-3.4-7H9.6v7H6zm3.6 3.2v4.6h3.7a2.3 2.3 0 0 0 0-4.6z",
  play: "M8 5.1v13.8a1 1 0 0 0 1.5.9l10.6-6.9a1 1 0 0 0 0-1.7L9.5 4.2A1 1 0 0 0 8 5.1z",
  pause: "M7 5h3.5v14H7zm6.5 0H17v14h-3.5z",
  next: "M6 5.5v13l9-6.5zM16.5 5H19v14h-2.5z",
  prev: "M18 5.5v13l-9-6.5zM5 5h2.5v14H5z",
};

const stroked: Record<string, string> = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  out: "M7 17L17 7M9 7h8v8",
  up: "M12 19V5M6 11l6-6 6 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  copy: "M9 9h10v10H9zM5 15V5h10",
  check: "M5 12.5l4.5 4.5L19 7.5",
  pin: "M12 21s-7-7.6-7-12a7 7 0 0 1 14 0c0 4.4-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  glass: "M6 3h12l-1.6 16.2A2 2 0 0 1 14.4 21H9.6a2 2 0 0 1-2-1.8zM6.7 9.5h10.6",
  pencil: "M4 20l4.5-1L19 8.5 15.5 5 5 15.5zM13.5 7l3.5 3.5",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11",
  muted: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM16 9.5l5 5M21 9.5l-5 5",
};

/** The raw shape of a filled icon (24×24 box), for drawing it in other ways – e.g. the 3D socials. */
export function iconShape(name: string): { d: string; transform?: string } | null {
  return filled[name] ? { d: filled[name], transform: nudge[name] } : null;
}

export default function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const f = filled[name];
  const s = stroked[name];
  if (!f && !s) return null;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={f ? "currentColor" : "none"}
      stroke={s ? "currentColor" : "none"}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={f ?? s} transform={nudge[name]} />
    </svg>
  );
}
