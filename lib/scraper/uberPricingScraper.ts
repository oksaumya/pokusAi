import { getAuthenticatedContext } from "./browserManager";
import { LOCATIONS } from "../seed/patterns";
import { logger } from "../utils/logger";
import type { PlatformRideOption } from "../live/pricingMock";

interface UberLivePricing {
  rideType: string;
  displayName: string;
  estimatedPrice: number;
  etaMinutes: number;
  surgeMultiplier: number;
}

/**
 * Scrapes live Uber pricing by navigating to the Uber web app
 * and entering pickup/dropoff locations.
 */
export async function scrapeUberPricing(
  originLabel: string,
  destLabel: string
): Promise<PlatformRideOption[]> {
  const originLoc = Object.values(LOCATIONS).find((l) => l.label === originLabel);
  const destLoc = Object.values(LOCATIONS).find((l) => l.label === destLabel);

  if (!originLoc || !destLoc) {
    const known = Object.values(LOCATIONS).map(l => l.label).join(", ");
    logger.warn(
      "uberPricingScraper",
      `Cannot fetch live pricing: ${!originLoc ? `origin "${originLabel}"` : `destination "${destLabel}"`} ` +
      `is not a known location. Known locations: ${known}. ` +
      `Add this location to LOCATIONS in lib/seed/patterns.ts to enable live pricing.`
    );
    return [];
  }

  const context = await getAuthenticatedContext();
  const page = await context.newPage();

  try {
    // Navigate to Uber's ride request page with pickup/dropoff coordinates
    const url = `https://m.uber.com/go/product-selection?pickup=${originLoc.lat},${originLoc.lng}&dropoff=${destLoc.lat},${destLoc.lng}`;

    await page.goto(url, { waitUntil: "networkidle", timeout: 20_000 });

    // Check for auth redirect
    if (page.url().includes("auth.uber.com")) {
      throw new Error("Session expired");
    }

    // Wait for price estimates to load
    await page.waitForTimeout(3000 + Math.random() * 2000);

    // Extract pricing from the product selection page
    const pricingData = await page.evaluate(() => {
      const results: Array<{
        name: string;
        price: string;
        eta: string;
        surge: boolean;
      }> = [];

      // Uber's product selection shows ride options as cards/rows
      // Look for common selectors used in the Uber web app
      const productSelectors = [
        '[data-testid*="product"]',
        '[class*="product"]',
        '[class*="ride-option"]',
        '[class*="vehicle-option"]',
        '[role="radio"]',
        '[role="option"]',
      ];

      let productEls: Element[] = [];
      for (const sel of productSelectors) {
        const els = document.querySelectorAll(sel);
        if (els.length > 0) {
          productEls = Array.from(els);
          break;
        }
      }

      // If specific selectors didn't work, try to parse from body text
      if (productEls.length === 0) {
        const bodyText = document.body.innerText;
        // Look for patterns like "UberGo\n₹247\n3 min away"
        const ridePattern =
          /(Uber\s?\w+|Premier|Auto|Moto|UberXL)\s*[₹$](\d+(?:[.,]\d+)?)\s*(\d+)\s*min/gi;
        let match;
        while ((match = ridePattern.exec(bodyText)) !== null) {
          results.push({
            name: match[1],
            price: match[2],
            eta: match[3],
            surge: false,
          });
        }
        return results;
      }

      for (const el of productEls) {
        const text = el.textContent ?? "";

        // Extract ride name
        const nameMatch = text.match(
          /(Uber\s?\w+|UberGo|Premier|Auto|Moto|UberXL|Uber\s?Go\s?Sedan)/i
        );
        const name = nameMatch ? nameMatch[1] : "";

        // Extract price
        const priceMatch = text.match(/[₹$€£]\s?(\d+(?:[.,]\d+)?)/);
        const price = priceMatch ? priceMatch[1] : "";

        // Extract ETA
        const etaMatch = text.match(/(\d+)\s*min/i);
        const eta = etaMatch ? etaMatch[1] : "";

        // Check for surge indicator
        const hasSurge =
          text.toLowerCase().includes("surge") ||
          text.toLowerCase().includes("higher fare") ||
          text.includes("⚡");

        if (name && price) {
          results.push({ name, price, eta, surge: hasSurge });
        }
      }

      return results;
    });

    if (pricingData.length === 0) {
      logger.warn(
        "uberPricingScraper",
        `No ride options found for ${originLabel} → ${destLabel}. ` +
        `Neither product selection elements (data-testid*="product", role="radio") ` +
        `nor text patterns (e.g. "UberGo ₹247 3 min") were detected on the page. ` +
        `Uber's web app structure may have changed, or no rides are available for this route.`
      );
      return [];
    }

    const options: PlatformRideOption[] = pricingData.map((p) => ({
      platform: "uber",
      displayName: p.name || "Uber",
      rideType: mapRideType(p.name),
      price: parseFloat(p.price.replace(",", "")) || 0,
      eta: parseInt(p.eta) || 5,
      surgeMultiplier: p.surge ? 1.5 : 1.0, // Approximate — exact multiplier isn't always shown
      dataSource: "live" as const,
    }));

    logger.info(
      "uberPricingScraper",
      `Got ${options.length} Uber options for ${originLabel} → ${destLabel}`
    );

    return options;
  } catch (err) {
    logger.error("uberPricingScraper", `Scraping failed for ${originLabel} → ${destLabel}`, err);
    return [];
  } finally {
    await page.close();
  }
}

function mapRideType(name: string): string {
  const lower = (name ?? "").toLowerCase();
  if (lower.includes("auto")) return "auto";
  if (lower.includes("moto") || lower.includes("bike")) return "bike";
  return "cab";
}
