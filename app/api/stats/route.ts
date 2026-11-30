import { getListeningStats } from "@/lib/statsfm";
import { getRecentlyPlayed } from "@/lib/spotify";

export const dynamic = "force-dynamic";

// Minutes listened today + all-time totals, from stats.fm (shared by all visitors for 60 s).
// stats.fm syncs about once an hour, so today's newest songs are topped up from Spotify's
// recently-played list (the same cached list the music card already uses: no extra Spotify cost).
export async function GET() {
  try {
    const stats = await getListeningStats(async () =>
      (await getRecentlyPlayed(20)).map((p) => ({ playedAt: p.playedAt, durationMs: p.track.durationMs }))
    );
    return Response.json(
      { state: "ok", ...stats },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" } }
    );
  } catch (err) {
    console.warn("stats.fm:", (err as Error).message);
    return Response.json({ state: "error" }, { headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
