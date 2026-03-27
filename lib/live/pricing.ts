import { getRidePlatformOptions, type PlatformRideOption } from "./pricingMock";
import { getCachedPricing, setCachedPricing } from "./pricingCache";
import { hasStorageState } from "../scraper/browserManager";
import { logger } from "../utils/logger";

// Track if a scrape is already in-flight to avoid parallel requests
let _scrapeInFlight = false;

/**
 * Get ride platform options with live Uber data when available.
 * Falls back to mock data for Uber if scraping fails or no session.
 * Always uses mock for Ola and Rapido.
 */
export async function getRidePlatformOptionsWithLive(
  origin: string,
  dest: string,
  hour: number,
  timestamp: number
): Promise<PlatformRideOption[]> {
  // Always get mock data (includes all 3 platforms)
  const mockOptions = getRidePlatformOptions(origin, dest, hour, timestamp);

  // If no Uber session, return all-mock immediately
  if (!hasStorageState()) {
    return mockOptions;
  }

  // Check cache first
  const cached = getCachedPricing(origin, dest);
  if (cached && cached.length > 0) {
    // Replace mock Uber entries with cached live data
    const nonUber = mockOptions.filter((o) => o.platform !== "uber");
    return [...cached, ...nonUber].sort((a, b) => a.price - b.price);
  }

  // Try live scraping in background — don't block the trigger loop
  if (!_scrapeInFlight) {
    _scrapeInFlight = true;
    scrapeLiveUberPricing(origin, dest).finally(() => {
      _scrapeInFlight = false;
    });
  }

  // Return mock data for this tick; live data will be available next tick
  return mockOptions;
}

async function scrapeLiveUberPricing(origin: string, dest: string): Promise<void> {
  try {
    // Dynamic import to avoid loading Playwright at startup unless needed
    const { scrapeUberPricing } = await import("../scraper/uberPricingScraper");
    const liveOptions = await scrapeUberPricing(origin, dest);

    if (liveOptions.length > 0) {
      setCachedPricing(origin, dest, liveOptions);
      logger.info("pricing", `Live Uber pricing cached: ${origin} → ${dest} (${liveOptions.length} options)`);
    }
  } catch (err) {
    logger.warn("pricing", `Live Uber pricing failed, using mock: ${err}`);
  }
}
