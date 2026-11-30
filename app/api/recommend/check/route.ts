import { getSong, getNowPlaying, canRecommend, isRecommended, errorInfo } from "@/lib/spotify";
import { heardSong, cleanTitle } from "@/lib/statsfm";
import { limited, visitorIp } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

// "Has he heard this one?" for a picked song: play count + last time (stats.fm),
// whether it's playing right now, and whether someone already sent it.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const wait = limited("check", visitorIp(request), 40, 5 * 60_000);
  if (wait) return Response.json({ state: "slow", retryIn: wait }, { status: 429 });

  try {
    const song = await getSong(id);
    if (!song) return Response.json({ state: "not_found" }, { status: 404 });

    const [heard, now, open] = await Promise.all([
      heardSong(song).catch(() => null),
      getNowPlaying().catch(() => null),
      canRecommend(),
    ]);
    const playingNow =
      !!now?.playing &&
      now.isPlaying &&
      (now.track.id === song.id ||
        (cleanTitle(now.track.title) === cleanTitle(song.title) && now.track.artists.includes(song.artists[0]?.name ?? "\u0000")));
    const alreadySent = open ? await isRecommended(song.id).catch(() => false) : false;

    return Response.json({ state: "ok", song, heard, playingNow, alreadySent, open });
  } catch (err) {
    return Response.json(errorInfo(err));
  }
}
