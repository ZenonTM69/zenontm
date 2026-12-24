import { findClip } from "@/lib/clip";
import { getNowPlaying, getRecentlyPlayed } from "@/lib/spotify";

export const dynamic = "force-dynamic";

// The clip for the song on the record player: /api/clip?id=<Spotify track id>
// It only answers for songs I'm playing or have just played, so it can't be used to look up anything else.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "", reply = (clip: unknown, seconds: number) => Response.json({ clip }, { headers: { "Cache-Control": `public, s-maxage=${seconds}` } });
  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return reply(null, 3600);
  try {
    const recent = (await getRecentlyPlayed(20)).map((p) => p.track);
    let track = recent.find((t) => t.id === id);
    if (!track) { const now = await getNowPlaying(); if (now.playing && now.track.id === id) track = now.track; }
    if (!track) return reply(null, 30);
    return reply(await findClip(track), 6 * 3600);
  } catch (err) {
    console.warn("clip:", (err as Error).message);
    return reply(null, 60);
  }
}
