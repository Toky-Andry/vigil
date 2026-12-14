// Chaque durée conserve ses compteurs par ordre de dernière requête acceptée.
const windows = new Map<number, Map<string, number[]>>();

const MAX_BUCKETS = 10000;

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  let buckets = windows.get(windowMs);
  if (!buckets) {
    buckets = new Map();
    windows.set(windowMs, buckets);
  }
  let nextExpiryMs = 0;
  for (const [id, timestamps] of buckets) {
    nextExpiryMs = timestamps[timestamps.length - 1] - cutoff;
    if (nextExpiryMs > 0) break;
    buckets.delete(id);
  }
  const existing = buckets.get(key);
  if (!existing && buckets.size >= MAX_BUCKETS) {
    return { allowed: false, retryAfter: Math.ceil(nextExpiryMs / 1000) };
  }
  const recent = existing?.filter((timestamp) => timestamp > cutoff) ?? [];

  if (recent.length >= limit) {
    const oldest = recent[0];
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, recent);
    return { allowed: false, retryAfter };
  }

  recent.push(now);
  buckets.delete(key);
  buckets.set(key, recent);

  return { allowed: true, retryAfter: 0 };
}

export function resetRateLimits(): void {
  windows.clear();
}
