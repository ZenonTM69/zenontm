import { getSong, canRecommend, addRecommendation, errorInfo } from "@/lib/spotify";
import { limited, visitorIp, sameSite } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// Send a song: adds it to the "Recommended by visitors" playlist on your Spotify.
// Spam limits: 5 songs per visitor per hour, 60 per server per hour, only from this site's own page,
// and only real Spotify songs (no free text, so nobody can write anything onto your account).
export async function POST(request: Request) {
  if (!sameSite(request)) return Response.json({ state: "forbidden" }, { status: 403 });
  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" ? body.id : "";

  if (!(await canRecommend())) return Response.json({ state: "closed" }, { status: 503 });

  try {
    const song = await getSong(id);
    if (!song) return Response.json({ state: "not_found" }, { status: 404 });

    const wait = limited("send", visitorIp(request), 5, 3600_000) || limited("send-all", "*", 60, 3600_000);
    if (wait) return Response.json({ state: "slow", retryIn: wait }, { status: 429 });

    const result = await addRecommendation(song.id);
    return Response.json({ state: "ok", result });
  } catch (err) {
    return Response.json(errorInfo(err), { status: 502 });
  }
}
