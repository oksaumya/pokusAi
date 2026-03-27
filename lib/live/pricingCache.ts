import { logger } from "../utils/logger";
import type { PlatformRideOption } from "./pricingMock";

interface CacheEntry {
  options: PlatformRideOption[];
  expiresAt: number;
}

const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes — surge changes frequently
const _cache = new Map<string, CacheEntry>();

function getCacheKey(origin: string, dest: string): string {
  return `uber-pricing|${origin}|${dest}`;
}

export function getCachedPricing(
  origin: string,
  dest: string
): PlatformRideOption[] | null {
  const key = getCacheKey(origin, dest);
  const entry = _cache.get(key);

  if (entry && entry.expiresAt > Date.now()) {
    logger.debug("pricingCache", `Cache hit: ${origin} → ${dest}`);
    return entry.options.map((o) => ({ ...o, dataSource: "cached" as const }));
  }

  return null;
}

export function setCachedPricing(
  origin: string,
  dest: string,
  options: PlatformRideOption[]
): void {
  const key = getCacheKey(origin, dest);
  _cache.set(key, {
    options,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  logger.debug("pricingCache", `Cached ${options.length} options: ${origin} → ${dest}`);
}
