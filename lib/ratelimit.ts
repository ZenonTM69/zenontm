// Simple spam protection: "at most N times per window" per visitor (by IP address).
// Kept in memory, so it's per server copy, which is plenty for a personal site.

const hits = new Map<string, number[]>();

/** Returns 0 if allowed (and counts it), else how many seconds until they may try again. */
export function limited(bucket: string, key: string, max: number, windowMs: number): number {
  const id = `${bucket}:${key}`;
  const now = Date.now();
  const list = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    hits.set(id, list);
    return Math.ceil((list[0] + windowMs - now) / 1000);
  }
  list.push(now);
  hits.set(id, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value as string);
  return 0;
}

export function visitorIp(request: Request) {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    "unknown"
  );
}

/** Blocks requests coming from other websites (only this site's own page may send). */
export function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
