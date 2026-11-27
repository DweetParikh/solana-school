import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "@/lib/env";
import { createMemoryLimiter } from "@/lib/memory-limiter";

const limits = {
  waitlist: { max: 5, windowSeconds: 600 },
  login: { max: 10, windowSeconds: 600 },
  siwsNonce: { max: 20, windowSeconds: 600 },
  staffCode: { max: 5, windowSeconds: 600 },
  /** Per address, so the form can't be used to flood someone's inbox. */
  waitlistEmail: { max: 3, windowSeconds: 3600 },
  application: { max: 20, windowSeconds: 600 },
  checkIn: { max: 10, windowSeconds: 600 },
  joinLink: { max: 30, windowSeconds: 600 },
  profile: { max: 20, windowSeconds: 600 },
  review: { max: 10, windowSeconds: 600 },
  project: { max: 30, windowSeconds: 600 },
};

const shared =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
    : null;

const limiters = new Map<keyof typeof limits, (key: string) => Promise<boolean>>();

/**
 * Resolves true if the caller is within the limit. Without Upstash credentials the count
 * is kept in memory, which only covers one server instance: set Upstash in production.
 */
export function withinLimit(name: keyof typeof limits, key: string) {
  let limiter = limiters.get(name);
  if (!limiter) {
    const { max, windowSeconds } = limits[name];
    if (shared) {
      const upstash = new Ratelimit({
        redis: shared,
        prefix: `ratelimit:${name}`,
        limiter: Ratelimit.slidingWindow(max, `${windowSeconds} s`),
      });
      limiter = async (id) => (await upstash.limit(id)).success;
    } else {
      const memory = createMemoryLimiter(max, windowSeconds * 1000);
      limiter = async (id) => memory(id, Date.now());
    }
    limiters.set(name, limiter);
  }
  return limiter(key);
}
