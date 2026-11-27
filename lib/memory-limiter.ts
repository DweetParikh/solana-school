/** Fixed-window counter held in process memory. */
export function createMemoryLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (key: string, now: number) => {
    if (hits.size > 10_000) {
      for (const [id, entry] of hits) if (entry.resetAt <= now) hits.delete(id);
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}
