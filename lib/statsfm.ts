// ============================================================
//  stats.fm connection (SERVER ONLY).
//  Reads your PUBLIC stats.fm profile: no keys or login needed.
//  stats.fm has your whole Spotify history (imported), so this is where
//  "all-time" numbers and "has he heard this song?" come from.
//  If you ever make the profile private, these parts just hide.
// ============================================================

const API = "https://api.stats.fm/api/v1";
export const STATSFM_USER = process.env.STATSFM_USER || "zenontm";
const TZ = process.env.STATSFM_TIMEZONE || "Europe/Gibraltar"; // "today" starts at midnight here

async function get<T>(path: string): Promise<T> {
  const res = await fetch(API + path, {
    headers: { "User-Agent": "zenontm-website" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`stats.fm ${path.split("?")[0]} HTTP ${res.status}`);
  return (await res.json()) as T;
}

// Same idea as in spotify.ts: remember answers for a while, and fall back to the last good one.
const memo = new Map<string, { at: number; value: unknown }>();
async function remember<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.value as T;
  try {
    const value = await load();
    memo.set(key, { at: Date.now(), value });
    if (memo.size > 800) memo.delete(memo.keys().next().value as string);
    return value;
  } catch (err) {
    if (hit) return hit.value as T;
    throw err;
  }
}

type RawStats = { items: { durationMs: number; count: number; cardinality?: { tracks: number; artists: number; albums: number } } };

/** Midnight today in your timezone, as a timestamp (ms). */
function midnight(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  // how far "now" in that timezone is past its own midnight
  const sinceMidnight = ((n("hour") * 60 + n("minute")) * 60 + n("second")) * 1000;
  return now.getTime() - now.getMilliseconds() - sinceMidnight;
}

export type ListeningStats = {
  today: { minutes: number; plays: number; since: string };
  allTime: { minutes: number; plays: number; tracks: number; artists: number; albums: number };
};

/** Time of the newest play stats.fm knows about (it syncs with Spotify roughly every hour). */
export async function latestSynced(): Promise<number> {
  const r = await get<{ items: { endTime: string }[] }>(`/users/${STATSFM_USER}/streams/recent?limit=1`);
  return r.items[0] ? new Date(r.items[0].endTime).getTime() : 0;
}

/** recent = Spotify's own recently-played list, used to count plays stats.fm hasn't synced yet. */
export async function getListeningStats(
  recent?: () => Promise<{ playedAt: string; durationMs: number }[]>
): Promise<ListeningStats> {
  return remember("stats", 60_000, async () => {
    const start = midnight();
    const [today, life, synced, fresh] = await Promise.all([
      get<RawStats>(`/users/${STATSFM_USER}/streams/stats?after=${start}`),
      remember("life", 30 * 60_000, () => get<RawStats>(`/users/${STATSFM_USER}/streams/stats?range=lifetime`)),
      latestSynced().catch(() => Date.now()),
      recent ? recent().catch(() => []) : Promise.resolve([]),
    ]);
    // songs finished today that stats.fm hasn't picked up yet
    const gap = fresh.filter((p) => {
      const t = new Date(p.playedAt).getTime();
      return t > start && t > synced + 5_000;
    });
    const gapMs = gap.reduce((sum, p) => sum + p.durationMs, 0);
    return {
      today: { minutes: (today.items.durationMs + gapMs) / 60_000, plays: today.items.count + gap.length, since: new Date(start).toISOString() },
      allTime: {
        minutes: life.items.durationMs / 60_000,
        plays: life.items.count,
        tracks: life.items.cardinality?.tracks ?? 0,
        artists: life.items.cardinality?.artists ?? 0,
        albums: life.items.cardinality?.albums ?? 0,
      },
    };
  });
}

// ---------- "has he heard this song?" ----------

/** Song titles differ between versions ("Silver Springs - 2004 Remaster", "Mr. Blue Sky"),
 *  so compare a cleaned-up title: lowercase, no remaster/feat/version notes, no punctuation. */
export function cleanTitle(s: string) {
  return s
    .toLowerCase()
    .replace(/\s+-\s+.*$/, "") // " - 2004 Remaster", " - Live", " - Radio Edit"
    .replace(/[([](?:[^)\]]*(?:remaster|feat\.?|ft\.|with |version|edit|mono|stereo|live|deluxe|mix)[^)\]]*)[)\]]/g, "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}
const cleanName = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");

type RawArtist = { id: number; name: string; externalIds?: { spotify?: string[] } };
type RawTopTrack = { streams: number; playedMs: number; track: { id: number; name: string; externalIds?: { spotify?: string[] } } };

/** Find the stats.fm artist id for a Spotify artist (by Spotify id, else exact name). */
async function statsArtistId(spotifyId: string, name: string): Promise<number | null> {
  return remember(`artist:${spotifyId}`, 24 * 3600_000, async () => {
    const res = await get<{ items: { artists?: RawArtist[] } }>(
      `/search/elastic?query=${encodeURIComponent(name)}&type=artist&limit=10`
    );
    const list = res.items.artists ?? [];
    const exact = list.find((a) => a.externalIds?.spotify?.includes(spotifyId));
    if (exact) return exact.id;
    return list.find((a) => cleanName(a.name) === cleanName(name))?.id ?? null;
  });
}

/** Every song by this artist you've ever played, with play counts (lifetime). */
async function playedByArtist(artistId: number): Promise<RawTopTrack[]> {
  return remember(`artist-tracks:${artistId}`, 10 * 60_000, async () => {
    const res = await get<{ items: RawTopTrack[] }>(
      `/users/${STATSFM_USER}/top/artists/${artistId}/tracks?range=lifetime&limit=1000`
    );
    return res.items ?? [];
  });
}

export type Heard = {
  plays: number; // all versions together
  minutes: number;
  lastPlayed: string | null; // ISO time
};

/** How many times you've played a song (any version of it), and when last. */
export async function heardSong(song: { id: string; title: string; artists: { id: string; name: string }[] }): Promise<Heard> {
  return remember(`heard:${song.id}`, 5 * 60_000, async () => {
    const want = cleanTitle(song.title);
    const matches = new Map<number, RawTopTrack>();
    // look under the first two artists (covers features and duets)
    for (const a of song.artists.slice(0, 2)) {
      const artistId = await statsArtistId(a.id, a.name).catch(() => null);
      if (artistId == null) continue;
      for (const t of await playedByArtist(artistId)) {
        if (t.track.externalIds?.spotify?.includes(song.id) || cleanTitle(t.track.name) === want) matches.set(t.track.id, t);
      }
    }
    if (!matches.size) return { plays: 0, minutes: 0, lastPlayed: null };
    let plays = 0, ms = 0;
    for (const t of Array.from(matches.values())) { plays += t.streams; ms += t.playedMs; }
    // last time played: check the most-played versions (max 3 lookups)
    const top = Array.from(matches.values()).sort((a, b) => b.streams - a.streams).slice(0, 3);
    const lasts = await Promise.all(
      top.map((t) =>
        get<{ items: { endTime: string }[] }>(`/users/${STATSFM_USER}/streams/tracks/${t.track.id}?limit=1`)
          .then((r) => r.items[0]?.endTime ?? null)
          .catch(() => null)
      )
    );
    const lastPlayed = lasts.filter(Boolean).sort().pop() ?? null;
    return { plays, minutes: ms / 60_000, lastPlayed };
  });
}

// ---------- song of the day ----------

type RawDayTrack = {
  streams: number;
  playedMs: number;
  track: {
    id: number;
    name: string;
    durationMs: number;
    artists: { name: string }[];
    albums: { name: string; image: string | null }[];
    externalIds?: { spotify?: string[] };
    spotifyPreview?: string | null;
    appleMusicPreview?: string | null;
  };
};

export type DaySong = {
  title: string;
  artists: string;
  album: string;
  image: string | null;
  url: string | null; // opens in Spotify
  preview: string | null; // 30-second clip
  plays: number;
  minutes: number;
};
export type SongOfDay = {
  day: string; // YYYY-MM-DD (your timezone)
  isToday: boolean; // false = nothing played yet today, showing yesterday's
  song: DaySong;
  runnersUp: DaySong[];
  week: { day: string; song: DaySong | null }[]; // the 6 days before, newest first
};

const dayName = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ms + 12 * 3600_000));

function toDaySong(t: RawDayTrack): DaySong {
  const sp = t.track.externalIds?.spotify?.[0];
  return {
    title: t.track.name,
    artists: t.track.artists.map((a) => a.name).join(", "),
    album: t.track.albums[0]?.name ?? "",
    image: t.track.albums[0]?.image ?? null,
    url: sp ? `https://open.spotify.com/track/${sp}` : null,
    preview: t.track.spotifyPreview || t.track.appleMusicPreview || null,
    plays: t.streams,
    minutes: t.playedMs / 60_000,
  };
}

/** One day's songs, most plays first (ties: most minutes). */
async function daySongs(start: number, end: number): Promise<RawDayTrack[]> {
  const res = await get<{ items: RawDayTrack[] }>(
    `/users/${STATSFM_USER}/top/tracks?after=${start}&before=${end}&limit=50`
  );
  return (res.items ?? []).sort((a, b) => b.streams - a.streams || b.playedMs - a.playedMs);
}

/** A finished day never changes, so it's remembered for 12 hours. */
function pastDay(start: number, end: number) {
  return remember(`day:${start}`, 12 * 3600_000, () => daySongs(start, end));
}

/** fresh = Spotify's recently-played list, to count today's plays stats.fm hasn't synced yet. */
export async function getSongOfDay(
  fresh?: () => Promise<{ playedAt: string; id: string; title: string; artists: string; album: string; image: string | null; url: string | null; durationMs: number }[]>
): Promise<SongOfDay | null> {
  return remember("sotd", 2 * 60_000, async () => {
    const now = Date.now();
    const today = midnight();
    const starts = [today];
    for (let i = 0; i < 7; i++) starts.push(midnight(new Date(starts[starts.length - 1] - 1)));

    const [list, synced, recent, ...past] = await Promise.all([
      daySongs(today, now),
      latestSynced().catch(() => now),
      fresh ? fresh().catch(() => []) : Promise.resolve([]),
      ...starts.slice(1).map((s, i) => pastDay(s, starts[i]).catch(() => [] as RawDayTrack[])),
    ]);

    // today's songs, plus plays stats.fm hasn't picked up yet
    const songs = list.map(toDaySong);
    for (const p of recent) {
      const t = new Date(p.playedAt).getTime();
      if (t <= today || t <= synced + 5_000) continue;
      const hit = songs.find((s) => s.url?.endsWith(p.id) || (cleanTitle(s.title) === cleanTitle(p.title) && s.artists === p.artists));
      if (hit) {
        hit.plays += 1;
        hit.minutes += p.durationMs / 60_000;
      } else {
        songs.push({ title: p.title, artists: p.artists, album: p.album, image: p.image, url: p.url, preview: null, plays: 1, minutes: p.durationMs / 60_000 });
      }
    }
    songs.sort((a, b) => b.plays - a.plays || b.minutes - a.minutes);

    const week = past.slice(0, 6).map((l, i) => ({ day: dayName(starts[i + 1]), song: l[0] ? toDaySong(l[0]) : null }));
    if (songs.length) {
      return { day: dayName(today), isToday: true, song: songs[0], runnersUp: songs.slice(1, 4), week };
    }
    // nothing played yet today: show yesterday's
    const y = past[0].map(toDaySong);
    if (!y.length) return null;
    const older = past.slice(1, 7).map((l, i) => ({ day: dayName(starts[i + 2]), song: l[0] ? toDaySong(l[0]) : null }));
    return { day: dayName(starts[1]), isToday: false, song: y[0], runnersUp: y.slice(1, 4), week: older };
  });
}
