import {
  getFoodPlatformOptions,
  getFoodDeliveryMeta,
  type PlatformFoodOption,
  type FoodDeliveryMeta,
} from "./pricingMock";
import { getCachedFoodPricing, setCachedFoodPricing } from "./foodPricingCache";
import { hasSwiggySession } from "../scraper/swiggyAuth";
import { logger } from "../utils/logger";

let _scrapeInFlight = false;

/**
 * Get food platform options with live Swiggy data when available.
 * Falls back to mock for Swiggy if scraping fails or no session.
 * Always uses mock for Zomato.
 */
export async function getFoodPlatformOptionsWithLive(
  restaurantId: string,
  items: Array<{ name: string; price: number }>,
  timestamp: number,
  historicalAvgMin: number
): Promise<PlatformFoodOption[]> {
  // Always get mock data (includes both platforms)
  const mockOptions = getFoodPlatformOptions(restaurantId, items, timestamp, historicalAvgMin);

  if (!hasSwiggySession()) {
    return mockOptions;
  }

  // Get restaurant name from mock options for the cache key
  const restaurantName = mockOptions.find((o) => o.platform === "swiggy")?.restaurantName ?? restaurantId;

  // Check cache first
  const cached = getCachedFoodPricing(restaurantName);
  if (cached) {
    const zomato = mockOptions.find((o) => o.platform === "zomato");
    const result = [cached];
    if (zomato) result.push(zomato);
    return result.sort((a, b) => a.deliveryEta - b.deliveryEta);
  }

  // Trigger background scrape — don't block trigger loop
  if (!_scrapeInFlight) {
    _scrapeInFlight = true;
    scrapeLiveSwiggy(restaurantName, items.map((i) => i.name)).finally(() => {
      _scrapeInFlight = false;
    });
  }

  return mockOptions;
}

/**
 * Get food delivery metadata with live data when available.
 * Uses cached Swiggy ETA if present, otherwise falls back to mock.
 */
export function getFoodDeliveryMetaWithLive(
  restaurantId: string,
  restaurantName: string,
  timestamp: number,
  historicalAvgMin: number
): FoodDeliveryMeta {
  // Check for cached live ETA
  if (hasSwiggySession()) {
    const cached = getCachedFoodPricing(restaurantName);
    if (cached) {
      const deliveryEta = cached.deliveryEta;
      const delayMinutes = Math.max(0, deliveryEta - historicalAvgMin);
      return {
        deliveryEta,
        baseDeliveryTime: historicalAvgMin,
        delayMinutes,
        isDelayed: delayMinutes >= 12,
      };
    }
  }

  return getFoodDeliveryMeta(restaurantId, timestamp, historicalAvgMin);
}

async function scrapeLiveSwiggy(restaurantName: string, itemNames: string[]): Promise<void> {
  try {
    const { scrapeSwiggyRestaurant } = await import("../scraper/swiggyMenuScraper");
    const liveOption = await scrapeSwiggyRestaurant(restaurantName, itemNames);

    if (liveOption) {
      setCachedFoodPricing(restaurantName, liveOption);
      logger.info("foodPricing", `Live Swiggy data cached: ${restaurantName}`);
    }
  } catch (err) {
    logger.warn("foodPricing", `Live Swiggy scraping failed: ${err}`);
  }
}
