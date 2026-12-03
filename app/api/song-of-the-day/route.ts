import { getSongOfDay } from "@/lib/statsfm";
import { getRecentlyPlayed } from "@/lib/spotify";

export const dynamic = "force-dynamic";

// The song I've played the most today (from stats.fm, topped up with Spotify's recently-played
// list for songs stats.fm hasn't synced yet). Shared by all visitors for 2 minutes.
export async function GET() {
  try {
    const sotd = await getSongOfDay(async () =>
      (await getRecentlyPlayed(20)).map((p) => ({
        playedAt: p.playedAt,
        id: p.track.id,
        title: p.track.title,
        artists: p.track.artists,
        album: p.track.album,
        image: p.track.image,
        url: p.track.url,
        durationMs: p.track.durationMs,
      }))
    );
    return Response.json(
      sotd ? { state: "ok", ...sotd } : { state: "empty" },
      { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" } }
    );
  } catch (err) {
    console.warn("song of the day:", (err as Error).message);
    return Response.json({ state: "error" }, { headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
