import { cleanTitle } from "./statsfm";
import type { SpotifyTrack } from "./spotify";

// Finds the 30-second clip of a song for the record player.
// It comes from Apple's public song search, not Spotify: Spotify's rules don't allow its audio to be
// played with. Apple asks for a credit and a link next to the clip, and for it not to be saved.
export type Clip = { title: string; src: string; url: string };
type Row = { trackName?: string; artistName?: string; trackTimeMillis?: number; previewUrl?: string; trackViewUrl?: string };

const ODD = /\b(live|karaoke|remix|tribute|cover|instrumental|acoustic|demo|workout|originally)\b/i;
const known = new Map<string, Clip | null>();

export async function findClip(t: SpotifyTrack): Promise<Clip | null> {
  if (known.has(t.id)) return known.get(t.id)!;
  const singer = t.artists.split(", ")[0], plain = t.title.replace(/\s+-\s+.*$/, "").replace(/\s*[([].*$/, "") || t.title;
  const q = new URLSearchParams({ term: `${singer} ${plain}`, entity: "song", limit: "30", country: "GB" });
  const res = await fetch(`https://itunes.apple.com/search?${q}`, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`clip search ${res.status}`);
  const rows = ((await res.json()) as { results?: Row[] }).results ?? [], name = cleanTitle(t.title), who = cleanTitle(singer);
  let best: Row | null = null, top = 0;
  for (const r of rows) {
    if (!r.previewUrl?.startsWith("https://") || !r.trackViewUrl || !r.trackName || !r.artistName || cleanTitle(r.trackName) !== name) continue;
    const by = cleanTitle(r.artistName);
    if (!who || !(by.includes(who) || who.includes(by))) continue;
    // the right recording is the one that's the same length, and not a live or karaoke version
    const off = Math.abs((r.trackTimeMillis ?? 0) - t.durationMs) / 1000;
    const score = 100 - Math.min(60, off * 2) - (ODD.test(r.trackName) && !ODD.test(t.title) ? 35 : 0);
    if (score > top) { top = score; best = r; }
  }
  const clip = best ? { title: best.trackName!, src: best.previewUrl!, url: best.trackViewUrl! } : null;
  if (known.size > 300) known.clear();
  known.set(t.id, clip);
  return clip;
}
