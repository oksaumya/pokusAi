import type { BrowserContext } from "playwright";
import { getAuthenticatedContext } from "./browserManager";
import { logger } from "../utils/logger";

export interface ScrapedTrip {
  uberTripId: string;
  timestamp: number;
  pickupAddress: string;
  dropoffAddress: string;
  fare: number;
  currency: string;
  rideType: string;
  durationMin: number;
  distanceKm: number;
  surgeMultiplier: number;
}

/**
 * Scrapes trip history from riders.uber.com.
 * Uber's trips page loads trips as cards with trip details.
 */
export async function scrapeUberTrips(maxTrips = 60): Promise<ScrapedTrip[]> {
  logger.info("uberTripScraper", `Scraping up to ${maxTrips} trips...`);

  const context = await getAuthenticatedContext();
  const page = await context.newPage();

  try {
    await page.goto("https://riders.uber.com/trips", {
      waitUntil: "networkidle",
      timeout: 20_000,
    });

    // Check if we're logged in
    if (page.url().includes("auth.uber.com")) {
      throw new Error("Session expired — please re-authenticate via /api/uber/auth");
    }

    // Wait for trip cards to appear
    await page.waitForSelector('[data-testid="trip-card"], .trip-card, [class*="trip"]', {
      timeout: 10_000,
    }).catch(() => {
      logger.warn("uberTripScraper", "Primary selectors not found, trying fallback...");
    });

    // Scroll to load more trips (infinite scroll)
    let previousHeight = 0;
    let scrollAttempts = 0;
    const MAX_SCROLL_ATTEMPTS = 10;

    while (scrollAttempts < MAX_SCROLL_ATTEMPTS) {
      const currentHeight = await page.evaluate(() => document.body.scrollHeight);
      if (currentHeight === previousHeight) break;
      previousHeight = currentHeight;
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(2000 + Math.random() * 1000);
      scrollAttempts++;
    }

    // Extract trip data — Uber's trip page has individual trip links
    // Each trip card links to /trips/{trip-id}
    const tripLinks = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="/trips/"]'));
      return links
        .map((a) => (a as HTMLAnchorElement).href)
        .filter((href) => /\/trips\/[a-f0-9-]+/i.test(href));
    });

    const uniqueLinks = [...new Set(tripLinks)].slice(0, maxTrips);
    logger.info("uberTripScraper", `Found ${uniqueLinks.length} trip links`);

    const trips: ScrapedTrip[] = [];

    for (const link of uniqueLinks) {
      try {
        const trip = await scrapeSingleTrip(page, link);
        if (trip) trips.push(trip);
        // Random delay to avoid rate-limiting
        await page.waitForTimeout(1500 + Math.random() * 2000);
      } catch (err) {
        logger.warn("uberTripScraper", `Failed to scrape trip: ${link}`, err);
      }
    }

    logger.info("uberTripScraper", `Successfully scraped ${trips.length} trips`);
    return trips;
  } finally {
    await page.close();
  }
}

async function scrapeSingleTrip(
  page: Awaited<ReturnType<BrowserContext["newPage"]>>,
  tripUrl: string
): Promise<ScrapedTrip | null> {
  await page.goto(tripUrl, { waitUntil: "networkidle", timeout: 15_000 });

  // Extract trip ID from URL
  const tripIdMatch = tripUrl.match(/\/trips\/([a-f0-9-]+)/i);
  if (!tripIdMatch) return null;
  const uberTripId = tripIdMatch[1];

  // Extract trip details from the page — the detail page typically shows:
  // - Date and time
  // - Pickup and dropoff addresses
  // - Fare amount
  // - Ride type (UberGo, Auto, etc.)
  // - Trip duration and distance

  const tripData = await page.evaluate(() => {
    const getText = (selectors: string[]): string => {
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el?.textContent?.trim()) return el.textContent.trim();
      }
      return "";
    };

    const getAllText = (): string => document.body.innerText;
    const bodyText = getAllText();

    // Parse fare — look for currency patterns like ₹247.00, $12.34
    const fareMatch = bodyText.match(/[₹$€£][\s]?(\d+(?:[.,]\d{1,2})?)/);
    const fare = fareMatch ? parseFloat(fareMatch[1].replace(",", "")) : 0;

    // Parse date — look for date patterns
    const dateEl = getText([
      '[data-testid="trip-date"]',
      ".trip-date",
      '[class*="date"]',
      "time",
    ]);

    // Parse addresses
    const addressEls = document.querySelectorAll(
      '[data-testid="address"], [class*="address"], [class*="location"]'
    );
    const addresses = Array.from(addressEls).map((el) => el.textContent?.trim() ?? "");

    // Parse ride type
    const rideType = getText([
      '[data-testid="ride-type"]',
      '[class*="vehicle"]',
      '[class*="ride-type"]',
    ]);

    // Parse duration — look for patterns like "23 min", "1 hr 5 min"
    const durationMatch = bodyText.match(
      /(\d+)\s*(?:hr|hour)?\s*(\d+)?\s*min/i
    );
    let durationMin = 0;
    if (durationMatch) {
      const hours = durationMatch[1] && bodyText.includes("hr") ? parseInt(durationMatch[1]) : 0;
      const mins = durationMatch[2] ? parseInt(durationMatch[2]) : parseInt(durationMatch[1]);
      durationMin = hours * 60 + mins;
    }

    // Parse distance — look for patterns like "12.3 km", "7.8 mi"
    const distMatch = bodyText.match(/(\d+(?:\.\d+)?)\s*(?:km|mi)/i);
    let distanceKm = distMatch ? parseFloat(distMatch[1]) : 0;
    if (distMatch && distMatch[0].includes("mi")) {
      distanceKm = distanceKm * 1.609; // convert miles to km
    }

    return {
      fare,
      dateText: dateEl,
      pickup: addresses[0] ?? "",
      dropoff: addresses[1] ?? "",
      rideType: rideType || "UberGo",
      durationMin,
      distanceKm,
      bodyText: bodyText.substring(0, 2000), // for fallback parsing
    };
  });

  // Parse timestamp from date text or fallback from body
  let timestamp = 0;
  if (tripData.dateText) {
    const parsed = Date.parse(tripData.dateText);
    if (!isNaN(parsed)) timestamp = parsed;
  }
  if (timestamp === 0) {
    // Try to parse date from body text
    const datePatterns = [
      /(\w+ \d{1,2},?\s*\d{4})/,
      /(\d{1,2}\/\d{1,2}\/\d{2,4})/,
      /(\d{4}-\d{2}-\d{2})/,
    ];
    for (const pat of datePatterns) {
      const match = tripData.bodyText.match(pat);
      if (match) {
        const parsed = Date.parse(match[1]);
        if (!isNaN(parsed)) {
          timestamp = parsed;
          break;
        }
      }
    }
  }

  if (timestamp === 0) {
    logger.warn("uberTripScraper", `Could not parse date for trip ${uberTripId}`);
    return null;
  }

  return {
    uberTripId,
    timestamp,
    pickupAddress: tripData.pickup,
    dropoffAddress: tripData.dropoff,
    fare: tripData.fare,
    currency: "INR",
    rideType: mapUberRideType(tripData.rideType),
    durationMin: tripData.durationMin || 25,
    distanceKm: tripData.distanceKm || 0,
    surgeMultiplier: 1.0, // Not available from trip detail
  };
}

function mapUberRideType(uberType: string): string {
  const lower = uberType.toLowerCase();
  if (lower.includes("auto")) return "auto";
  if (lower.includes("bike") || lower.includes("moto")) return "bike";
  return "cab";
}
