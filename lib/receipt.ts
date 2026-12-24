// The listening receipt: what's on it, and how it's drawn. The same drawing is used for the paper
// on the page and for the picture people save.

export type ReceiptData = {
  songs: { title: string; plays: number; minutes: number }[];
  songsToday: boolean; // false = nothing played yet today, so these are yesterday's
  today: { minutes: number; plays: number };
  allTime: { minutes: number; plays: number; tracks: number; artists: number };
  at: Date;
};
type Row =
  | { kind: "logo" | "rule" | "gap" | "bars" }
  | { kind: "mid"; text: string; bold?: boolean }
  | { kind: "row"; left: string; right: string; bold?: boolean }
  | { kind: "total"; left: string; right: string };

export const LINE = 20;
const TALL: Record<Row["kind"], number> = { logo: 54, rule: 16, gap: 10, bars: 66, mid: LINE, row: LINE, total: 40 };
const n = (x: number) => Math.round(x).toLocaleString("en-GB");
const clock = (min: number) => `${Math.floor(min)}:${String(Math.floor((min % 1) * 60)).padStart(2, "0")}`;

export function receiptRows(d: ReceiptData): Row[] {
  const date = d.at.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  const time = d.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return [
    { kind: "gap" },
    { kind: "logo" },
    { kind: "mid", text: "zenontm.meme" },
    { kind: "mid", text: "You were served by: a playlist" },
    { kind: "gap" },
    { kind: "row", left: date, right: time },
    { kind: "rule" },
    { kind: "mid", text: d.songsToday ? "TODAY'S SHOPPING" : "YESTERDAY'S SHOPPING", bold: true },
    ...d.songs.slice(0, 5).map((s): Row => ({ kind: "row", left: `${s.plays} x ${s.title}`, right: clock(s.minutes) })),
    { kind: "rule" },
    { kind: "row", left: "Songs today", right: n(d.today.plays) },
    { kind: "row", left: "Minutes today", right: n(Math.floor(d.today.minutes)) },
    { kind: "rule" },
    { kind: "mid", text: "THE FULL TAB", bold: true },
    { kind: "row", left: "Plays", right: n(d.allTime.plays) },
    { kind: "row", left: "Different songs", right: n(d.allTime.tracks) },
    { kind: "row", left: "Artists", right: n(d.allTime.artists) },
    { kind: "row", left: "Hours", right: n(d.allTime.minutes / 60) },
    { kind: "row", left: "Of those, productive", right: "0" },
    { kind: "rule" },
    { kind: "total", left: "TOTAL", right: `${n(d.allTime.minutes / 1440)} DAYS` },
    { kind: "row", left: "Paid with", right: "my youth" },
    { kind: "rule" },
    { kind: "mid", text: "No refunds on bad taste" },
    { kind: "gap" },
    { kind: "bars" },
    { kind: "mid", text: "Counted by stats.fm" },
    { kind: "gap" },
  ];
}
export const receiptHeight = (rows: Row[]) => rows.reduce((h, r) => h + TALL[r.kind], 0) + 14;

const MONO = `ui-monospace, "Cascadia Mono", Consolas, Menlo, "DejaVu Sans Mono", monospace`;

export function paintReceipt(c: CanvasRenderingContext2D, w: number, rows: Row[]) {
  const pad = 22, wide = w - pad * 2;
  let y = 14;
  c.fillStyle = "#161512";
  c.textBaseline = "middle";
  const fit = (text: string, room: number) => {
    if (c.measureText(text).width <= room) return text;
    while (text.length > 1 && c.measureText(`${text}..`).width > room) text = text.slice(0, -1);
    return `${text.trimEnd()}..`;
  };
  for (const r of rows) {
    const h = TALL[r.kind], mid = y + h / 2;
    c.textAlign = "left";
    if (r.kind === "logo") {
      c.textAlign = "center";
      c.font = `900 expanded 46px "Archivo Variable", Arial, sans-serif`;
      c.fillText("ZENONTM", w / 2, mid, wide);
    } else if (r.kind === "rule") {
      for (let x = pad; x < w - pad; x += 8) c.fillRect(x, mid - 0.75, 5, 1.5);
    } else if (r.kind === "bars") {
      // a made-up barcode that spells out nothing
      let x = pad + 14, k = 7;
      while (x < w - pad - 16) { k = (k * 16807) % 2147483647; const b = 1 + (k % 3), gap = 1 + ((k >> 4) % 4); c.fillRect(x, y + 4, b, h - 14); x += b + gap; }
    } else if (r.kind === "mid") {
      c.textAlign = "center";
      c.font = `${r.bold ? 700 : 500} 14px ${MONO}`;
      c.fillText(r.text, w / 2, mid, wide);
    } else if (r.kind === "total") {
      c.font = `700 25px ${MONO}`;
      c.fillText(r.left, pad, mid);
      c.textAlign = "right";
      c.fillText(r.right, w - pad, mid);
    } else if (r.kind === "row") {
      c.font = `${r.bold ? 700 : 500} 14px ${MONO}`;
      const right = c.measureText(r.right).width;
      c.fillText(fit(r.left, wide - right - 14), pad, mid);
      c.textAlign = "right";
      c.fillText(r.right, w - pad, mid);
    }
    y += h;
  }
}

/** The saved picture: the receipt on a coloured background, torn along the top. */
export function receiptPicture(rows: Row[], ground: string, sheet: string): Promise<Blob | null> {
  const w = 330, h = receiptHeight(rows), pad = 60, q = 3;
  const cv = document.createElement("canvas");
  cv.width = (w + pad * 2) * q;
  cv.height = (h + pad * 2) * q;
  const c = cv.getContext("2d")!;
  c.scale(q, q);
  c.fillStyle = ground;
  c.fillRect(0, 0, w + pad * 2, h + pad * 2);
  c.translate(pad + w / 2, pad + h / 2);
  c.rotate(-0.022);
  c.translate(-w / 2, -h / 2);
  c.beginPath();
  c.moveTo(0, 4);
  for (let x = 0; x <= w; x += 3) c.lineTo(x, 2 + Math.random() * 2.6 + 2.4 * Math.sin(x / 17));
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.shadowColor = "rgba(0,0,0,.35)";
  c.shadowBlur = 34;
  c.shadowOffsetY = 26;
  c.fillStyle = sheet;
  c.fill();
  c.shadowColor = "transparent";
  paintReceipt(c, w, rows);
  return new Promise((done) => cv.toBlob(done, "image/png"));
}
