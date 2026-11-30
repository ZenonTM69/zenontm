import { searchSongs, getSong, errorInfo } from "@/lib/spotify";
import { limited, visitorIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// Song search for the "Recommend me a song" box. Also accepts a pasted Spotify song link.
// Searches use the same Spotify allowance as the rest of the site, so they're limited:
// 25 per visitor per 5 minutes, 400 per server per 10 minutes, and repeats come from memory.
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length < 2) return Response.json({ state: "ok", songs: [] });

  const link = q.match(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/);
  const wait = limited("search", visitorIp(request), 25, 5 * 60_000) || limited("search-all", "*", 400, 10 * 60_000);
  if (wait) return Response.json({ state: "slow", retryIn: wait }, { status: 429 });

  try {
    if (link) {
      const song = await getSong(link[1]);
      return Response.json({ state: "ok", songs: song ? [song] : [] });
    }
    return Response.json({ state: "ok", songs: await searchSongs(q) });
  } catch (err) {
    return Response.json(errorInfo(err));
  }
}
