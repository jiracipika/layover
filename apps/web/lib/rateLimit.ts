/**
 * Per-IP sliding-window rate limiter for API routes. In-memory: each serverless
 * instance keeps its own counters, which bounds abuse per instance rather than
 * globally - fine for slowing down a single caller, not a hard quota.
 */

const buckets = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

/** Records a hit for `key` and returns true when it is over `limit` within `windowMs`. */
export function rateLimited(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  if (buckets.size > MAX_KEYS) buckets.clear();
  buckets.set(key, recent);
  return recent.length > limit;
}
