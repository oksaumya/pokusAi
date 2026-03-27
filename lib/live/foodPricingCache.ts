import { logger } from "../utils/logger";
import type { PlatformFoodOption } from "./pricingMock";

interface CacheEntry {
  option: PlatformFoodOption;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const _cache = new Map<string, CacheEntry>();

function getCacheKey(restaurantName: string): string {
  return `swiggy-food|${restaurantName}`;
}

export function getCachedFoodPricing(
  restaurantName: string
): PlatformFoodOption | null {
  const key = getCacheKey(restaurantName);
  const entry = _cache.get(key);

  if (entry && entry.expiresAt > Date.now()) {
    logger.debug("foodPricingCache", `Cache hit: ${restaurantName}`);
    return { ...entry.option, dataSource: "cached" as const };
  }

  return null;
}

export function setCachedFoodPricing(
  restaurantName: string,
  option: PlatformFoodOption
): void {
  const key = getCacheKey(restaurantName);
  _cache.set(key, {
    option,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  logger.debug("foodPricingCache", `Cached: ${restaurantName}`);
}
